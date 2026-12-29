(function (NSB) {
  'use strict';

  var RIVAL_NAMES = [
    'Tiago Mendes', 'Rui Costa Jr.', 'Diogo Martins', 'João Ferreira',
    'Bruno Tavares', 'Miguel Duarte', 'André Rocha', 'Gonçalo Pires',
    'Fábio Lopes', 'Nuno Almeida', 'Pedro Azevedo', 'Vasco Ribeiro'
  ];

  var CUP_STAGE_NAMES = ['Quartos-de-Final', 'Meias-Finais', 'FINAL DA TAÇA'];

  function isWorldSave(state) {
    if (!state) return false;
    if (NSB.core && typeof NSB.core.isWorldSave === 'function') return NSB.core.isWorldSave(state);
    return Boolean(state.version >= 3 || (state.player && typeof state.player.divisionId === 'string'));
  }

  function isEuroComp(comp) {
    return comp === 'euroleague' || comp === 'eurocup' || comp === 'fiba_bcl' || comp === 'fiba_europe_cup';
  }

  function isSummerFibaComp(comp) {
    return comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
  }

  function isFibaWindowComp(comp) {
    return comp === 'fiba_windows' || comp === 'intl';
  }

  function getFixtureStageKey(fixture) {
    return fixture && fixture.stageKey ? String(fixture.stageKey).toLowerCase() : '';
  }

  function getFixtureStageName(fixture) {
    return fixture && fixture.stageName ? String(fixture.stageName).toLowerCase() : '';
  }

  function isFixtureFinal(fixture) {
    if (!fixture) return false;
    if (fixture.isFinal) return true;
    var sk = getFixtureStageKey(fixture);
    if (sk === 'final' || sk === 'f') return true;
    var sn = getFixtureStageName(fixture);
    return sn === 'final' || sn === 'final da taça' || sn === 'final four final';
  }

  function isFixtureSemiOrFinal(fixture) {
    if (!fixture) return false;
    if (isFixtureFinal(fixture)) return true;
    var sk = getFixtureStageKey(fixture);
    if (sk === 'sf' || sk === 'semi' || sk === 'semifinal' || sk === 'final_four' || sk === 'f4') return true;
    var sn = getFixtureStageName(fixture);
    return sn.indexOf('meia') !== -1 || sn.indexOf('semi') !== -1 || sn.indexOf('final four') !== -1;
  }

  function isFixtureKnockout(fixture) {
    if (!fixture) return false;
    if (fixture.isElimination || fixture.isFinal) return true;
    var sk = getFixtureStageKey(fixture);
    if (sk && sk !== 'group' && sk !== 'groups' && sk !== 'league' && sk !== 'regular' && sk !== 'league_phase' && sk !== 'round2') return true;
    var sn = getFixtureStageName(fixture);
    return sn.indexOf('playoff') !== -1 || sn.indexOf('eliminat') !== -1 ||
      sn.indexOf('quartos') !== -1 || sn.indexOf('meia') !== -1 || sn.indexOf('semi') !== -1 ||
      sn.indexOf('oitav') !== -1 || sn.indexOf('r16') !== -1 || sn.indexOf('round of') !== -1 ||
      sn.indexOf('final') !== -1 || sn.indexOf('medalha') !== -1 || sn.indexOf('bronze') !== -1;
  }

  function makeWorldEuropeSimFn(state) {
    var cache = {};
    var playerCompTeams = null;
    var eur = state && state.season && state.season.europe;
    var pCompId = eur && eur.playerCompId;
    if (pCompId && eur[pCompId] && Array.isArray(eur[pCompId].groups)) {
      playerCompTeams = {};
      for (var gi = 0; gi < eur[pCompId].groups.length; gi++) {
        var tids = eur[pCompId].groups[gi] && eur[pCompId].groups[gi].teamIds;
        if (Array.isArray(tids)) {
          for (var ti = 0; ti < tids.length; ti++) playerCompTeams[String(tids[ti])] = true;
        }
      }
    }
    return function (homeId, awayId) {
      var hTeam = getTeamCached(state, homeId, cache);
      var aTeam = getTeamCached(state, awayId, cache);
      var isImportant = String(homeId).indexOf('nt-') === 0 ||
        (playerCompTeams && (playerCompTeams[String(homeId)] || playerCompTeams[String(awayId)]));
      var sim = isImportant ? simulateAiMatch(hTeam, aTeam) : simulateBackgroundAiMatch(hTeam, aTeam);
      return {
        homeScore: sim.homeScore,
        awayScore: sim.awayScore,
        wentToOvertime: sim.wentToOvertime,
        quarterScores: sim.quarterScores || null
      };
    };
  }

  function resolveWorldSpecialPlayedDay(state, fixture) {
    if (fixture && typeof fixture.day === 'number' && isFinite(fixture.day)) return fixture.day;
    if (NSB.systems && NSB.systems.calendar) {
      var cal = null;
      if (typeof NSB.systems.calendar.ensureCalendar === 'function') cal = NSB.systems.calendar.ensureCalendar(state);
      if (cal && typeof cal.specialMatchDay === 'number' && isFinite(cal.specialMatchDay)) return cal.specialMatchDay;
      if (cal && typeof cal.currentDay === 'number' && isFinite(cal.currentDay)) return cal.currentDay;
    }
    if (state && state.season && typeof state.season.currentDay === 'number' && isFinite(state.season.currentDay)) {
      return state.season.currentDay;
    }
    return 1;
  }

  function skipFibaWindowMatch(state, fibaMatch) {
    if (!state || !state.season || !state.season.intl || !fibaMatch) return false;
    var windows = state.season.intl.windows;
    if (!Array.isArray(windows) || !windows.length) return false;
    var win = null;
    var i;
    if (typeof fibaMatch.windowIndex === 'number' && fibaMatch.windowIndex >= 0 && fibaMatch.windowIndex < windows.length) {
      win = windows[fibaMatch.windowIndex];
    }
    if (!win && fibaMatch.windowId) {
      for (i = 0; i < windows.length; i++) {
        if (windows[i] && String(windows[i].id) === String(fibaMatch.windowId)) { win = windows[i]; break; }
      }
    }
    if (!win) return false;
    win.overlapOffered = true;
    var matches = win.matches || [];
    var match = null;
    if (typeof fibaMatch.matchIndex === 'number' && fibaMatch.matchIndex >= 0 && fibaMatch.matchIndex < matches.length) {
      match = matches[fibaMatch.matchIndex];
    }
    if (!match && fibaMatch.matchId) {
      for (i = 0; i < matches.length; i++) {
        if (matches[i] && String(matches[i].id) === String(fibaMatch.matchId)) { match = matches[i]; break; }
      }
    }
    if (!match) return false;
    if (!match.played) {
      match.played = true;
      match.skipped = true;
      match.homeScore = 0;
      match.awayScore = 0;
      win.playedCount = (win.playedCount || 0) + 1;
      if (win.playedCount >= matches.length) win.finished = true;
    }
    return true;
  }

  function markFibaOverlapOffered(state, fibaMatch) {
    if (!state || !state.season || !state.season.intl || !fibaMatch) return;
    var windows = state.season.intl.windows;
    if (!Array.isArray(windows)) return;
    for (var i = 0; i < windows.length; i++) {
      if (!windows[i]) continue;
      if ((fibaMatch.windowId && String(windows[i].id) === String(fibaMatch.windowId)) ||
          (typeof fibaMatch.windowIndex === 'number' && i === fibaMatch.windowIndex)) {
        windows[i].overlapOffered = true;
        return;
      }
    }
  }

  function shiftFibaMatchDay(state, fibaMatch, delta) {
    if (!state || !state.season || !state.season.intl || !fibaMatch) return;
    var windows = state.season.intl.windows;
    if (!Array.isArray(windows)) return;
    var win = null;
    var i;
    if (typeof fibaMatch.windowIndex === 'number' && windows[fibaMatch.windowIndex]) win = windows[fibaMatch.windowIndex];
    if (!win && fibaMatch.windowId) {
      for (i = 0; i < windows.length; i++) {
        if (windows[i] && String(windows[i].id) === String(fibaMatch.windowId)) { win = windows[i]; break; }
      }
    }
    if (!win) return;
    var matches = win.matches || [];
    var match = null;
    if (typeof fibaMatch.matchIndex === 'number' && matches[fibaMatch.matchIndex]) match = matches[fibaMatch.matchIndex];
    if (!match && fibaMatch.matchId) {
      for (i = 0; i < matches.length; i++) {
        if (matches[i] && String(matches[i].id) === String(fibaMatch.matchId)) { match = matches[i]; break; }
      }
    }
    var oldDay = null;
    if (match) {
      oldDay = typeof match.day === 'number' ? match.day : fibaMatch.day;
      match.day = (typeof oldDay === 'number' ? oldDay : 1) + delta;
      fibaMatch.day = match.day;
    }
    if (win && Array.isArray(win.days) && typeof oldDay === 'number') {
      for (i = 0; i < win.days.length; i++) {
        if (win.days[i] === oldDay) { win.days[i] = oldDay + delta; break; }
      }
    }
  }

  function compContainsTeamId(obj, tid, depth) {
    if (!obj || depth > 5) return false;
    if (typeof obj === 'string') return obj === tid;
    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) {
        if (compContainsTeamId(obj[i], tid, depth + 1)) return true;
      }
      return false;
    }
    if (typeof obj !== 'object') return false;
    var keys = Object.keys(obj);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (key === 'label' || key === 'shortLabel' || key === 'compName' || key === 'name' || key === 'stageName' || key === 'title') continue;
      if (compContainsTeamId(obj[key], tid, depth + 1)) return true;
    }
    return false;
  }

  function findEuropeanCompForTeam(state, teamId) {
    if (!state || !state.season || !state.season.europe || teamId === null || typeof teamId === 'undefined') return null;
    var tid = String(teamId);
    var compIds = ['euroleague', 'eurocup', 'fiba_bcl', 'fiba_europe_cup'];
    for (var c = 0; c < compIds.length; c++) {
      var comp = state.season.europe[compIds[c]];
      if (comp && compContainsTeamId(comp, tid, 0)) return compIds[c];
    }
    return null;
  }

  function clearOverlapPendingEvent(state) {
    if (!state || !state.pendingEvent) return;
    var pe = state.pendingEvent;
    if (pe._euroOverlapDilemma || (pe.event && pe.event.id === 'euro-fiba-overlap')) {
      state.pendingEvent = null;
    }
  }

  function applyEuroOverlapDilemmaChoice(state, meta, choiceIndex) {
    if (!state || !state.season || !meta) return;
    var idx = typeof choiceIndex === 'number' ? choiceIndex : 0;
    if (idx === 0) {
      if (meta.fibaMatch) {
        queueWorldSpecialMatch(state, meta.fibaMatch.competition || 'fiba_windows', meta.fibaMatch, {
          day: meta.fibaMatch.day,
          phase: state.season.phase
        });
      }
    } else if (idx === 1) {
      skipFibaWindowMatch(state, meta.fibaMatch);
      if (meta.euroMatch) {
        queueWorldSpecialMatch(state, meta.euroMatch.competition || 'euroleague', meta.euroMatch, {
          day: meta.euroMatch.day,
          phase: state.season.phase
        });
      }
    } else if (idx === 2 && meta.canReschedule) {
      shiftFibaMatchDay(state, meta.fibaMatch, 2);
      if (meta.euroMatch) {
        queueWorldSpecialMatch(state, meta.euroMatch.competition || 'euroleague', meta.euroMatch, {
          day: meta.euroMatch.day,
          phase: state.season.phase
        });
      }
    }
  }

  function ensureEuroOverlapDilemmaHook() {
    var ev = NSB.systems && NSB.systems.event;
    if (!ev || typeof ev.resolveDilemma !== 'function' || ev.resolveDilemma._nsbEuroOverlapHooked) return;
    var origResolve = ev.resolveDilemma;
    ev.resolveDilemma = function (state, choiceIndex) {
      var pending = state && state.pendingEvent;
      var meta = pending && pending._euroOverlap;
      var result = origResolve.apply(this, arguments);
      if (meta && state && state.season) applyEuroOverlapDilemmaChoice(state, meta, choiceIndex);
      return result;
    };
    ev.resolveDilemma._nsbEuroOverlapHooked = true;
  }

  function queueEuroFibaOverlapDilemma(state, euroMatch, fibaMatch, overlap) {
    if (!state || !state.season || state.pendingEvent) return false;
    ensureEuroOverlapDilemmaHook();
    markFibaOverlapOffered(state, fibaMatch);
    var euroOpp = getTeamForState(state, euroMatch.opponentId);
    var fibaOpp = getTeamForState(state, fibaMatch.opponentId);
    var euroCompName = euroMatch.compName || euroMatch.competition || 'Europeu';
    var canReschedule = Boolean(overlap && overlap.canReschedule);
    var playerCountryFlag = (typeof getCountryEmoji === 'function') ? getCountryEmoji(getStateCountryId(state)) : '🏳️';
    var choices = [
      {
        label: playerCountryFlag + ' Jogar pela Seleção (Play for Country)',
        effects: { fans: 6, coach: -2, energy: -4 },
        resultText: 'Escolheste representar a Seleção Nacional contra ' + ((fibaOpp && fibaOpp.name) || 'o adversário') + '!'
      },
      {
        label: '🏟️ Ficar no Clube (Stay with Club)',
        effects: { team: 4, coach: 3, fans: -2 },
        resultText: 'Escolheste cumprir o contrato com o clube e ficar fora da janela FIBA.'
      }
    ];
    if (canReschedule) {
      choices.push({
        label: '📅 Reagendar Ambos (Reschedule Both)',
        effects: { cash: -25, team: 2 },
        resultText: 'O clube e a federação chegaram a acordo: o jogo da Seleção foi reagendado!'
      });
    }
    state.pendingEvent = {
      type: 'dynamic',
      providerId: 'euro-fiba',
      event: {
        id: 'euro-fiba-overlap',
        category: 'PRIORIDADE',
        emoji: '⚡',
        title: 'Choque de Calendário: Clube vs Seleção',
        text: 'O ' + euroCompName + ' (' + ((euroOpp && euroOpp.name) || 'adversário') + ') coincide com a janela FIBA (' + ((fibaOpp && fibaOpp.name) || 'adversário') + '). Tens de decidir a tua prioridade!',
        choices: choices
      },
      _euroOverlapDilemma: true,
      _euroOverlap: {
        euroMatch: euroMatch,
        fibaMatch: fibaMatch,
        canReschedule: canReschedule,
        euroCompName: euroCompName
      }
    };
    return true;
  }

  function getNextWorldLeagueDay(state) {
    if (!state || !state.season) return Infinity;
    if (state.season.phase === 'playoffs') return Infinity;
    var activeLeague = state.season.leagues && state.season.leagues[String(state.player && state.player.divisionId)];
    if (!activeLeague) return Infinity;
    var total = typeof activeLeague.totalRounds === 'number'
      ? activeLeague.totalRounds
      : (Array.isArray(activeLeague.fixtures) ? activeLeague.fixtures.length : 0);
    if (total > 0 && activeLeague.round >= total) return Infinity;
    if (Array.isArray(activeLeague.roundDays)) {
      var d = activeLeague.roundDays[activeLeague.round];
      if (typeof d === 'number' && isFinite(d)) return d;
    }
    return Infinity;
  }

  function queueNextChronologicalWorldSpecial(state, maxDayOverride) {
    if (!state || !state.season) return false;
    if (state.season.finished || state.season.pendingSpecialMatch) return false;
    if (state.season.phase === 'offseason' || state.season.phase === 'intl_summer') return false;
    var europe = NSB.systems && NSB.systems.europe;
    if (!europe) return false;
    var maxDay;
    if (typeof maxDayOverride === 'number' && isFinite(maxDayOverride)) {
      maxDay = maxDayOverride;
    } else {
      var nextLeagueDay = getNextWorldLeagueDay(state);
      maxDay = nextLeagueDay === Infinity ? Infinity : (nextLeagueDay - 1);
    }
    var euroMatch = null;
    var fibaMatch = null;
    if (typeof europe.getNextPlayerEuroMatch === 'function') {
      try { euroMatch = europe.getNextPlayerEuroMatch(state, maxDay); } catch (e1) { euroMatch = null; }
    }
    var stars = (NSB.core && typeof NSB.core.getStarRating === 'function') ? NSB.core.getStarRating(state) : 0;
    if (stars >= 2.2 && typeof europe.getNextPlayerFibaWindowMatch === 'function') {
      try { fibaMatch = europe.getNextPlayerFibaWindowMatch(state, maxDay); } catch (e2) { fibaMatch = null; }
    }
    if (!euroMatch && !fibaMatch) return false;

    if (euroMatch && fibaMatch && Math.abs(euroMatch.day - fibaMatch.day) <= 1) {
      var overlap = null;
      if (typeof europe.checkEuroFibaOverlap === 'function') {
        try { overlap = europe.checkEuroFibaOverlap(state, euroMatch, fibaMatch); } catch (e3) { overlap = null; }
      }
      if (overlap && overlap.hasOverlap) {
        if (overlap.blockedByContract === true) {
          skipFibaWindowMatch(state, fibaMatch);
          queueWorldSpecialMatch(state, euroMatch.competition || 'euroleague', euroMatch, {
            day: euroMatch.day,
            phase: state.season.phase
          });
          if (NSB.core && typeof NSB.core.addNews === 'function') {
            NSB.core.addNews(state, '📄', 'Cláusula de contrato (prioridade ao clube): falhaste a janela FIBA para cumprir o compromisso com o clube no ' + (euroMatch.compName || 'Europeu') + '.');
          }
          return true;
        }
        if (!state.pendingEvent) {
          queueEuroFibaOverlapDilemma(state, euroMatch, fibaMatch, overlap);
        }
        queueWorldSpecialMatch(state, euroMatch.competition || 'euroleague', euroMatch, {
          day: euroMatch.day,
          phase: state.season.phase
        });
        return true;
      }
    }

    if (euroMatch && (!fibaMatch || euroMatch.day <= fibaMatch.day)) {
      queueWorldSpecialMatch(state, euroMatch.competition || 'euroleague', euroMatch, {
        day: euroMatch.day,
        phase: state.season.phase
      });
      return true;
    }
    if (fibaMatch) {
      queueWorldSpecialMatch(state, fibaMatch.competition || 'fiba_windows', fibaMatch, {
        day: fibaMatch.day,
        phase: state.season.phase
      });
      return true;
    }
    return false;
  }

  function ensureWorldNextSpecialQueued(state) {
    if (!state || !state.season || state.season.finished || state.season.pendingSpecialMatch) return false;
    if (queueNextChronologicalWorldSpecial(state)) return true;
    if (state.season.phase === 'playoffs') {
      startActiveDivisionPlayoffs(state);
      return true;
    }
    return false;
  }

  function finalizeEuropeKeepingSummer(state, simFn) {
    if (!state || !state.season) return;
    var europe = NSB.systems && NSB.systems.europe;
    if (!europe || typeof europe.finalizeAllEurope !== 'function') return;
    var intl = state.season.intl;
    var savedSummerType = null;
    var hadSummerType = false;
    if (intl && intl.summerType) {
      savedSummerType = intl.summerType;
      hadSummerType = true;
      intl.summerType = null;
    }
    try {
      europe.finalizeAllEurope(state, simFn);
    } finally {
      if (hadSummerType && state.season.intl) state.season.intl.summerType = savedSummerType;
    }
  }

  function compactSummerTournamentForSave(state) {
    var intl = state && state.season && state.season.intl;
    var st = intl && intl.summerTournament;
    if (!st || st.phase !== 'finished') return;
    st.groups = [];
    st.bracket = null;
  }

  function compactEuropeForSeasonEnd(state) {
    var europe = state && state.season && state.season.europe;
    if (!europe) return;
    var compIds = ['eurocup', 'fiba_bcl', 'fiba_europe_cup'];
    for (var i = 0; i < compIds.length; i++) {
      var comp = europe[compIds[i]];
      if (!comp || comp.phase !== 'finished') continue;
      comp.knockout = null;
      if (comp.playin) comp.playin = null;
    }
  }

  function completeWorldSeasonAfterPlayoffs(state) {
    if (!state || !state.season) return;
    var europe = NSB.systems && NSB.systems.europe;
    var simFn = makeWorldEuropeSimFn(state);
    finalizeEuropeKeepingSummer(state, simFn);
    var intl = state.season.intl;
    if (intl && intl.summerType && europe && typeof europe.startSummerTournament === 'function') {
      var summer = europe.startSummerTournament(state, simFn);
      if (summer && summer.playerCalledUp && !summer.finished && summer.phase !== 'finished') {
        var nextMatch = typeof europe.getNextPlayerSummerMatch === 'function'
          ? europe.getNextPlayerSummerMatch(state)
          : null;
        if (nextMatch) {
          state.season.phase = 'intl_summer';
          state.season.finished = false;
          state.season.pendingSpecialMatch = null;
          queueWorldSpecialMatch(state, nextMatch.competition || intl.summerType || 'fiba_eurobasket', nextMatch, {
            day: nextMatch.day,
            phase: 'intl_summer'
          });
          return;
        }
      }
      if (europe && typeof europe.finalizeAllEurope === 'function') {
        try { europe.finalizeAllEurope(state, simFn); } catch (eFin) { /* ignore */ }
      }
      compactSummerTournamentForSave(state);
    }
    compactEuropeForSeasonEnd(state);
    state.season.pendingSpecialMatch = null;
    state.season.phase = 'offseason';
    state.season.finished = true;
  }

  function syncEuropeAfterTransfer(state, oldTeamId, newTeamId) {
    if (!state || !state.season || !state.season.europe) return;
    if (!NSB.systems || !NSB.systems.europe) return;
    var europe = state.season.europe;
    var newCompId = findEuropeanCompForTeam(state, newTeamId);
    europe.playerCompId = newCompId;
    var pending = state.season.pendingSpecialMatch;
    if (pending && isEuroComp(pending.competition)) {
      var stillValid = Boolean(newCompId && pending.competition === newCompId &&
        (String(pending.homeId) === String(newTeamId) || String(pending.awayId) === String(newTeamId)));
      if (!stillValid) {
        state.season.pendingSpecialMatch = null;
        if (NSB.systems.calendar && typeof NSB.systems.calendar.ensureCalendar === 'function') {
          var cal = NSB.systems.calendar.ensureCalendar(state);
          if (cal) cal.specialMatchDay = null;
        }
        ensureWorldNextSpecialQueued(state);
      }
    }
  }

  function installEuropeOverlapGuard() {
    var systems = NSB.systems;
    if (!systems) return;
    function wrapEurope(ev) {
      if (!ev || typeof ev.checkEuroFibaOverlap !== 'function' || ev.checkEuroFibaOverlap._nsbOverlapGuard) return ev;
      var original = ev.checkEuroFibaOverlap;
      var guarded = function (state, euroMatch, fibaMatch, opts) {
        var result = null;
        try { result = original.apply(this, arguments); } catch (e) { result = null; }
        if (result && result.hasOverlap) return result;
        var empty = { hasOverlap: false, blockedByContract: false, canReschedule: false };
        if (!(opts && opts.forceOverlap)) return result || empty;
        if (!euroMatch || !fibaMatch) return result || empty;
        var ed = typeof euroMatch.day === 'number' ? euroMatch.day : null;
        var fd = typeof fibaMatch.day === 'number' ? fibaMatch.day : null;
        if (ed === null || fd === null || !isFinite(ed) || !isFinite(fd)) return result || empty;
        if (Math.abs(ed - fd) > 1) return result || empty;
        var clause = state && state.player && state.player.contract && state.player.contract.fibaReleaseClause;
        if (!clause && state && state.player && state.player.fibaReleaseClause) clause = state.player.fibaReleaseClause;
        var blocked = clause === 'club_priority';
        return {
          hasOverlap: true,
          blockedByContract: blocked,
          canReschedule: !blocked
        };
      };
      guarded._nsbOverlapGuard = true;
      ev.checkEuroFibaOverlap = guarded;
      return ev;
    }
    if (systems.europe) {
      wrapEurope(systems.europe);
      return;
    }
    Object.defineProperty(systems, 'europe', {
      configurable: true,
      enumerable: true,
      get: function () { return undefined; },
      set: function (value) {
        Object.defineProperty(systems, 'europe', {
          value: wrapEurope(value),
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    });
  }

  function hashString(str) {
    var s = String(str === null || typeof str === 'undefined' ? '' : str);
    var h = 0;
    for (var i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function mulberry32(seed) {
    var a = (seed >>> 0) || 2026;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return seed >>> 0;
    return hashString(seed);
  }

  function seededShuffle(arr, seed) {
    var out = Array.isArray(arr) ? arr.slice() : [];
    var rand = mulberry32(normalizeSeed(seed));
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Stage 2.2 deterministic round-robin engine (Berger circle + balanced H/A)
  // -------------------------------------------------------------------------
  function buildRoundRobinList(teamIds, seed) {
    var list = Array.isArray(teamIds) ? teamIds.slice() : [];
    if (seed !== undefined && seed !== null) {
      list = seededShuffle(list, seed);
    }
    if (list.length % 2 === 1) list.push(null); // bye sentinel for odd-sized lists
    return list;
  }

  function roundRobinTotalRounds(teamCount, legs) {
    var count = typeof teamCount === 'number' && isFinite(teamCount) ? teamCount : 0;
    if (count <= 0) return 0;
    var half = (count % 2 === 1) ? count : (count - 1);
    return half * (legs >= 2 ? 2 : 1);
  }

  // Berger circle rotation: last element stays fixed, first (m-1) rotate right
  // by one each round. `r` is the number of rotations already performed.
  function getRotatedTeamAt(list, pos, r) {
    var m = list.length;
    if (m <= 0) return null;
    if (pos === m - 1) return list[pos];
    var prefixLen = m - 1;
    if (prefixLen <= 0) return list[pos];
    var idx = ((pos - r) % prefixLen + prefixLen) % prefixLen;
    return list[idx];
  }

  function buildRoundRobinRound(list, r, reverseVenue) {
    var m = list.length;
    var matches = [];
    if (m < 2) return matches;
    var half = m / 2;
    for (var i = 0; i < half; i++) {
      var home = getRotatedTeamAt(list, i, r);
      var away = getRotatedTeamAt(list, m - 1 - i, r);
      if (home === null || typeof home === 'undefined' || away === null || typeof away === 'undefined') continue;
      // Fixed team (pair i === 0) alternates by round; other pairs alternate
      // by pair index. This guarantees floor/ceil((n-1)/2) home games per club
      // for both even and odd roster sizes in a single round-robin.
      var swap = (i === 0) ? (r % 2 === 1) : (i % 2 === 1);
      if (swap) {
        var tmp = home;
        home = away;
        away = tmp;
      }
      if (reverseVenue) {
        var tmp2 = home;
        home = away;
        away = tmp2;
      }
      matches.push({ homeId: home, awayId: away, played: false, homeScore: null, awayScore: null });
    }
    return matches;
  }

  function generateRoundRobin(teamIds, legs, seed) {
    var list = buildRoundRobinList(teamIds, seed);
    var m = list.length;
    if (m < 2) return [];
    var halfRounds = m - 1;
    var twoLegs = legs >= 2;
    var rounds = [];
    var work = list.slice();

    for (var r = 0; r < halfRounds; r++) {
      var matches = [];
      for (var i = 0; i < m / 2; i++) {
        var home = work[i];
        var away = work[m - 1 - i];
        if (home === null || typeof home === 'undefined' || away === null || typeof away === 'undefined') continue;
        var swap = (i === 0) ? (r % 2 === 1) : (i % 2 === 1);
        if (swap) {
          var tmp = home;
          home = away;
          away = tmp;
        }
        matches.push({ homeId: home, awayId: away, played: false, homeScore: null, awayScore: null });
      }
      rounds.push(matches);

      // Rotate prefix [0..m-2] right by one, keeping the fixed element at m-1.
      var lastFixed = work[m - 1];
      var rotated = new Array(m);
      rotated[0] = work[m - 2];
      for (var p = 1; p < m - 1; p++) {
        rotated[p] = work[p - 1];
      }
      rotated[m - 1] = lastFixed;
      work = rotated;
    }

    if (!twoLegs) return rounds;

    var secondHalf = rounds.map(function (roundMatches) {
      return roundMatches.map(function (match) {
        return {
          homeId: match.awayId,
          awayId: match.homeId,
          played: false,
          homeScore: null,
          awayScore: null
        };
      });
    });
    return rounds.concat(secondHalf);
  }

  function getRoundMatchesDeterministic(clubIds, legs, seed, roundIdx) {
    var list = buildRoundRobinList(clubIds, seed);
    var m = list.length;
    if (m < 2) return [];
    var halfRounds = m - 1;
    var twoLegs = legs >= 2;
    var total = halfRounds * (twoLegs ? 2 : 1);
    var idx = Math.round(Number(roundIdx));
    if (!isFinite(idx) || idx < 0 || idx >= total) return [];
    var reverse = idx >= halfRounds;
    var baseRound = reverse ? idx - halfRounds : idx;
    return buildRoundRobinRound(list, baseRound, reverse);
  }

  function resolveDivisionLegs(div, rules, fallbackTeamCount) {
    if (rules && typeof rules === 'object' &&
        typeof rules.domesticLegs === 'undefined' &&
        typeof rules.autoDoubleMaxTeams === 'undefined' &&
        (rules.settings || rules.season || rules.player) &&
        NSB.core && typeof NSB.core.getScheduleRules === 'function') {
      rules = NSB.core.getScheduleRules(rules);
    }
    var r = rules && typeof rules === 'object' ? rules : {};
    if (Number(r.domesticLegs) >= 2) return 2;
    var teamCount = NaN;
    if (div && typeof div.teamCount === 'number' && isFinite(div.teamCount)) teamCount = div.teamCount;
    if (!isFinite(teamCount) && typeof fallbackTeamCount === 'number' && isFinite(fallbackTeamCount)) teamCount = fallbackTeamCount;
    if (!isFinite(teamCount) && div && Array.isArray(div.teams)) teamCount = div.teams.length;
    var maxAuto = Number(r.autoDoubleMaxTeams || 10);
    if (!isFinite(maxAuto)) maxAuto = 10;
    if (isFinite(teamCount) && teamCount > 0 && teamCount <= maxAuto) return 2;
    return 1;
  }

  // -------------------------------------------------------------------------
  // Legacy v2 double round-robin (kept intact for in-progress legacy saves)
  // -------------------------------------------------------------------------
  function generateDoubleRoundRobin(teamIds) {
    var list = teamIds.slice();
    if (list.length % 2 === 1) {
      list.push(null); // bye sentinel for odd-sized future leagues
    }
    var n = list.length;
    var firstHalf = [];

    for (var r = 0; r < n - 1; r++) {
      var matches = [];
      for (var i = 0; i < n / 2; i++) {
        var home = list[i];
        var away = list[n - 1 - i];
        if (home === null || away === null) continue;
        if (r % 2 === 1 && i === 0) {
          matches.push({ homeId: away, awayId: home, played: false, homeScore: null, awayScore: null });
        } else {
          matches.push({ homeId: home, awayId: away, played: false, homeScore: null, awayScore: null });
        }
      }
      firstHalf.push(matches);
      var last = list.pop();
      list.splice(1, 0, last);
    }

    var secondHalf = firstHalf.map(function (roundMatches) {
      return roundMatches.map(function (m) {
        return { homeId: m.awayId, awayId: m.homeId, played: false, homeScore: null, awayScore: null };
      });
    });

    return firstHalf.concat(secondHalf);
  }

  function sortStandings(standings) {
    standings.sort(function (a, b) {
      if (b.pts !== a.pts) return b.pts - a.pts;
      var diffA = a.pf - a.pa;
      var diffB = b.pf - b.pa;
      if (diffB !== diffA) return diffB - diffA;
      return b.pf - a.pf;
    });
  }

  function buildStandingsMap(standings) {
    var map = {};
    for (var i = 0; i < standings.length; i++) {
      map[standings[i].teamId] = standings[i];
    }
    return map;
  }

  function applyScoreToStandings(standingsOrMap, homeId, awayId, homeScore, awayScore) {
    var home, away;
    if (Array.isArray(standingsOrMap)) {
      home = standingsOrMap.find(function (s) { return s.teamId === homeId; });
      away = standingsOrMap.find(function (s) { return s.teamId === awayId; });
    } else {
      home = standingsOrMap[homeId];
      away = standingsOrMap[awayId];
    }
    if (!home || !away) return;

    home.played += 1;
    away.played += 1;
    home.pf += homeScore;
    home.pa += awayScore;
    away.pf += awayScore;
    away.pa += homeScore;

    if (homeScore >= awayScore) {
      home.wins += 1;
      home.pts += 2;
      away.losses += 1;
      away.pts += 1;
    } else {
      away.wins += 1;
      away.pts += 2;
      home.losses += 1;
      home.pts += 1;
    }
  }

  function simulateAiMatch(homeTeam, awayTeam) {
    var sim = NSB.match.model.simulateGame(homeTeam, awayTeam);
    return {
      homeScore: sim.homeScore,
      awayScore: sim.awayScore,
      quarterScores: sim.quarterScores,
      wentToOvertime: sim.wentToOvertime,
      // Stage 1.4 foul/FT telemetry passthrough (data-only; used by tools/simulate-match.js)
      fouls: sim.fouls,
      fta: sim.fta,
      ftm: sim.ftm,
      bonusTrips: sim.bonusTrips,
      andOnes: sim.andOnes,
      ftWithoutFoulViolations: sim.ftWithoutFoulViolations || 0
    };
  }

  // -------------------------------------------------------------------------
  // Stage 2.2 fast calibrated background sampler (24 foreign divisions only)
  // -------------------------------------------------------------------------
  function makeSeededRng(seedStr) {
    var a = hashString(String(seedStr || 'nsb')) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleNormal(rng) {
    var rand = rng || Math.random;
    var u1 = rand();
    var u2 = rand();
    if (u1 < 1e-12) u1 = 1e-12;
    if (u2 < 1e-12) u2 = 1e-12;
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function simulateBackgroundAiMatch(homeTeam, awayTeam, seed) {
    var rng = seed ? makeSeededRng(seed) : null;
    var rand = rng || Math.random;
    var hR = (homeTeam && homeTeam.rating) || 65;
    var aR = (awayTeam && awayTeam.rating) || 65;
    var diff = hR - aR;
    var homeMean = 79.5 + (hR - 65) * 0.14 + diff * 0.48 + 1.25;
    var awayMean = 79.5 + (aR - 65) * 0.14 - diff * 0.48 - 1.25;
    var std = 10.3;
    var homeScore = Math.round(homeMean + std * sampleNormal(rng));
    var awayScore = Math.round(awayMean + std * sampleNormal(rng));
    homeScore = Math.max(48, Math.min(128, homeScore));
    awayScore = Math.max(48, Math.min(128, awayScore));
    var wentToOvertime = false;
    if (homeScore === awayScore) {
      wentToOvertime = true;
      var guard = 0;
      while (homeScore === awayScore && guard < 20) {
        homeScore += 7 + Math.floor(rand() * 8);
        awayScore += 7 + Math.floor(rand() * 8);
        guard += 1;
      }
      if (homeScore === awayScore) homeScore += 1;
    }
    return { homeScore: homeScore, awayScore: awayScore, wentToOvertime: wentToOvertime };
  }

  // -------------------------------------------------------------------------
  // Tier-safe helpers & world data helpers
  // -------------------------------------------------------------------------
  function deriveCountryId(div) {
    if (!div) return '';
    if (typeof div.countryId === 'string' && div.countryId) return div.countryId;
    if (typeof div.countryId === 'number' && isFinite(div.countryId)) return String(div.countryId);
    if (typeof div.id === 'string' && div.id.indexOf('-') !== -1) return div.id.split('-')[0];
    return '';
  }

  function getDivisionTier(div) {
    if (!div) return 1;
    if (typeof div.tier === 'number' && isFinite(div.tier)) return div.tier;
    var num = Number(div.id);
    if (isFinite(num) && num !== 0) return num;
    var match = /(-?\d+)\s*$/.exec(String(div.id === null || typeof div.id === 'undefined' ? '' : div.id));
    if (match) {
      var parsed = Number(match[1]);
      if (isFinite(parsed) && parsed !== 0) return parsed;
    }
    return 1;
  }

  function getAdjacentDivisionId(div, deltaTier) {
    if (!div) return null;
    var delta = typeof deltaTier === 'number' ? deltaTier : Number(deltaTier || 0);
    if (!isFinite(delta)) delta = 0;
    var tier = getDivisionTier(div);
    var nextTier = tier + delta;
    if (nextTier < 1 || nextTier > 3) return null;
    var numericId = Number(div.id);
    if (isFinite(numericId) && numericId !== 0) return nextTier;
    var idStr = String(div.id === null || typeof div.id === 'undefined' ? '' : div.id);
    var prefix = typeof div.countryId === 'string' && div.countryId ? div.countryId : '';
    if (!prefix) prefix = idStr.replace(/-\d+$/, '');
    if (!prefix || prefix === idStr) prefix = idStr.replace(/\d+$/, '').replace(/-$/, '');
    if (!prefix) return null;
    return prefix + '-' + nextTier;
  }

  function getPromoSpots(div) {
    if (!div) return 0;
    if (typeof div.promoSpots === 'number' && isFinite(div.promoSpots)) return div.promoSpots;
    return getDivisionTier(div) > 1 ? 2 : 0;
  }

  function getRelegSpots(div) {
    if (!div) return 0;
    if (typeof div.relegSpots === 'number' && isFinite(div.relegSpots)) return div.relegSpots;
    return getDivisionTier(div) < 3 ? 2 : 0;
  }

  function getDivisionBaseWage(div) {
    if (div && typeof div.baseWage === 'number' && isFinite(div.baseWage)) return div.baseWage;
    var tier = getDivisionTier(div);
    return tier <= 1 ? 120 : (tier === 2 ? 85 : 60);
  }

  function getDivisionWinBonus(div) {
    if (div && typeof div.winBonus === 'number' && isFinite(div.winBonus)) return div.winBonus;
    var tier = getDivisionTier(div);
    return tier <= 1 ? 30 : (tier === 2 ? 20 : 12);
  }

  function getAllWorldDivisions() {
    if (NSB.data && typeof NSB.data.getWorldDivisions === 'function') {
      try {
        var divs = NSB.data.getWorldDivisions();
        if (Array.isArray(divs)) return divs;
      } catch (e) { return []; }
    }
    return [];
  }

  function getDivisionForState(state, id) {
    if (id === null || typeof id === 'undefined') return null;
    if (isWorldSave(state)) {
      if (NSB.data && typeof NSB.data.getWorldDivision === 'function') {
        var wd = NSB.data.getWorldDivision(id);
        if (wd) return wd;
      }
      if (NSB.data && typeof NSB.data.getDivision === 'function') return NSB.data.getDivision(id);
      return null;
    }
    if (NSB.data && typeof NSB.data.getDivision === 'function') return NSB.data.getDivision(id);
    if (NSB.data && typeof NSB.data.getWorldDivision === 'function') return NSB.data.getWorldDivision(id);
    return null;
  }

  function getClubsForWorldDivision(state, div) {
    if (!div) return [];
    var map = state && state.world && state.world.clubDivisionMap ? state.world.clubDivisionMap : null;
    var clubs = [];
    if (NSB.data && typeof NSB.data.getWorldClubsByDivision === 'function') {
      try {
        clubs = NSB.data.getWorldClubsByDivision(div.id, map) || [];
      } catch (e) {
        clubs = [];
      }
    }
    if ((!clubs || !clubs.length) && Array.isArray(div.teams) && div.teams.length) {
      clubs = div.teams.slice();
    }
    return Array.isArray(clubs) ? clubs : [];
  }

  function getDivisionClubs(state, div) {
    if (!div) return [];
    if (isWorldSave(state) && NSB.data && typeof NSB.data.getWorldClubsByDivision === 'function') {
      var map = state && state.world && state.world.clubDivisionMap ? state.world.clubDivisionMap : null;
      var clubs = [];
      try {
        clubs = NSB.data.getWorldClubsByDivision(div.id, map) || [];
      } catch (e) {
        clubs = [];
      }
      if (clubs.length) return clubs;
    }
    return Array.isArray(div.teams) ? div.teams.slice() : [];
  }

  function getTeamForState(state, id) {
    if (id === null || typeof id === 'undefined') {
      return { id: id, name: '', short: '', rating: 65 };
    }
    var world = isWorldSave(state);
    var team = null;
    if (world && NSB.data && typeof NSB.data.getWorldClub === 'function') {
      try { team = NSB.data.getWorldClub(id); } catch (e) { team = null; }
    }
    if (!team && NSB.data && typeof NSB.data.getTeamById === 'function') {
      try { team = NSB.data.getTeamById(id); } catch (e2) { team = null; }
    }
    if (!team && NSB.data && typeof NSB.data.getWorldClub === 'function') {
      try { team = NSB.data.getWorldClub(id); } catch (e3) { team = null; }
    }
    if (!team) return { id: id, name: String(id), short: String(id), rating: 65 };

    if (world && state && state.world && state.world.clubRatings &&
        Object.prototype.hasOwnProperty.call(state.world.clubRatings, id)) {
      var override = state.world.clubRatings[id];
      if (typeof override === 'number' && isFinite(override) && override !== team.rating) {
        var copy = {};
        for (var k in team) {
          if (Object.prototype.hasOwnProperty.call(team, k)) copy[k] = team[k];
        }
        copy.rating = override;
        return copy;
      }
    }
    return team;
  }

  function getTeamCached(state, id, cache) {
    if (!cache) return getTeamForState(state, id);
    var key = String(id);
    if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    var team = getTeamForState(state, id);
    cache[key] = team;
    return team;
  }

  function ensureClubDivisionMap(state) {
    if (!state) return {};
    if (!state.world || typeof state.world !== 'object') state.world = {};
    var defaults = {};
    if (NSB.core && typeof NSB.core.buildDefaultClubDivisionMap === 'function') {
      try { defaults = NSB.core.buildDefaultClubDivisionMap() || {}; } catch (e) { defaults = {}; }
    }
    if (!state.world.clubDivisionMap || typeof state.world.clubDivisionMap !== 'object') {
      state.world.clubDivisionMap = defaults;
    } else if (defaults && typeof defaults === 'object') {
      var keys = Object.keys(defaults);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var current = state.world.clubDivisionMap[k];
        if (!Object.prototype.hasOwnProperty.call(state.world.clubDivisionMap, k) ||
            current === undefined || current === null) {
          state.world.clubDivisionMap[k] = defaults[k];
        }
      }
    }
    if (NSB.core && typeof NSB.core.buildDefaultClubRatings === 'function') {
      if (!state.world.clubRatings || typeof state.world.clubRatings !== 'object' ||
          !Object.keys(state.world.clubRatings).length) {
        try { state.world.clubRatings = NSB.core.buildDefaultClubRatings() || {}; } catch (e2) { state.world.clubRatings = {}; }
      }
    }
    return state.world.clubDivisionMap;
  }

  function updateTopScorers(topScorers) {
    if (!Array.isArray(topScorers)) return;
    for (var s = 0; s < topScorers.length; s++) {
      var sc = topScorers[s];
      if (!sc) continue;
      sc.games = (Number(sc.games) || 0) + 1;
      var bias = typeof sc.skillBias === 'number' && isFinite(sc.skillBias) ? sc.skillBias : 10;
      sc.points = (Number(sc.points) || 0) + Math.max(4, Math.round(bias + (Math.random() * 10 - 5)));
    }
  }

  function createEmptyStandings(clubs) {
    return (clubs || []).map(function (c) {
      return { teamId: c.id, played: 0, wins: 0, losses: 0, pf: 0, pa: 0, pts: 0 };
    });
  }

  function buildTopScorers(div, clubs, seasonNumber, excludeScorerTeamId) {
    var season = seasonNumber || 1;
    var offset = (season * 2 + (hashString(div && typeof div.id !== 'undefined' ? div.id : '') % RIVAL_NAMES.length)) % RIVAL_NAMES.length;
    return (clubs || [])
      .filter(function (c) { return c.id !== excludeScorerTeamId; })
      .slice(0, 6)
      .map(function (c, idx) {
        var rating = typeof c.rating === 'number' && isFinite(c.rating) ? c.rating : 65;
        return {
          name: RIVAL_NAMES[(idx + offset) % RIVAL_NAMES.length],
          teamId: c.id,
          points: 0,
          games: 0,
          skillBias: 11 + (rating - 50) * 0.25 + (idx % 3) * 2
        };
      });
  }

  // -------------------------------------------------------------------------
  // Legacy v2 league state
  // -------------------------------------------------------------------------
  function createLeagueState(div, seasonNumber, excludeScorerTeamId, divIndex) {
    var teamIds = div.teams.map(function (t) { return t.id; });
    var fixtures = generateDoubleRoundRobin(teamIds);
    var offset = (seasonNumber || 1) * 2 + (divIndex || 0) * 3;

    return {
      divisionId: div.id,
      round: 0,
      totalRounds: fixtures.length,
      finished: false,
      fixtures: fixtures,
      standings: div.teams.map(function (t) {
        return { teamId: t.id, played: 0, wins: 0, losses: 0, pf: 0, pa: 0, pts: 0 };
      }),
      topScorers: div.teams
        .filter(function (t) { return t.id !== excludeScorerTeamId; })
        .slice(0, 6)
        .map(function (t, idx) {
          return {
            name: RIVAL_NAMES[(idx + offset) % RIVAL_NAMES.length],
            teamId: t.id,
            points: 0,
            games: 0,
            skillBias: 11 + (t.rating - 50) * 0.25 + (idx % 3) * 2
          };
        })
    };
  }

  // -------------------------------------------------------------------------
  // Stage 2.2 compact world division state
  // -------------------------------------------------------------------------
  function createWorldLeagueState(div, clubs, seasonNumber, rules, isActive, excludeScorerTeamId) {
    var season = seasonNumber || 1;
    var seed = (season * 100003 + hashString(div.id)) >>> 0;
    var clubList = Array.isArray(clubs) ? clubs : [];
    var legs = resolveDivisionLegs(div, rules, clubList.length);
    var clubIds = clubList.map(function (c) { return c.id; });
    var totalRounds = clubIds.length > 0
      ? (clubIds.length % 2 === 1 ? clubIds.length : clubIds.length - 1) * legs
      : 0;
    var roundDays = [];
    if (NSB.systems.calendar && typeof NSB.systems.calendar.generateWorldRoundDays === 'function' && totalRounds > 0) {
      roundDays = NSB.systems.calendar.generateWorldRoundDays(totalRounds, rules, seed);
    }
    var standings = createEmptyStandings(clubList);
    var topScorers = buildTopScorers(div, clubList, season, excludeScorerTeamId);

    var state = {
      divisionId: div.id,
      countryId: div.countryId !== undefined && div.countryId !== null ? div.countryId : deriveCountryId(div),
      tier: typeof div.tier === 'number' ? div.tier : getDivisionTier(div),
      seed: seed,
      legs: legs,
      clubIds: clubIds,
      round: 0,
      totalRounds: totalRounds,
      roundDays: roundDays,
      finished: false,
      standings: standings,
      topScorers: topScorers
    };

    if (isActive === true) {
      state.fixtures = generateRoundRobin(clubIds, legs, seed);
      if (state.fixtures.length && state.fixtures.length !== state.totalRounds) {
        state.totalRounds = state.fixtures.length;
      }
      state.compact = false;
      return state;
    }

    state.compact = true;
    return state;
  }

  function materializeLeagueFixtures(league, state) {
    if (!league) return league;
    if (Array.isArray(league.fixtures) && league.fixtures.length) {
      league.compact = false;
      return league;
    }
    var clubIds = Array.isArray(league.clubIds) ? league.clubIds : [];
    if (!clubIds.length) {
      league.fixtures = [];
      league.compact = false;
      return league;
    }
    var legs = league.legs >= 2 ? 2 : 1;
    var fixtures = generateRoundRobin(clubIds, legs, league.seed);
    var playedRounds = Math.max(0, Math.min(fixtures.length, Math.round(Number(league.round) || 0)));
    for (var r = 0; r < playedRounds; r++) {
      var roundMatches = fixtures[r] || [];
      for (var i = 0; i < roundMatches.length; i++) {
        var match = roundMatches[i];
        var hTeam = getTeamForState(state || null, match.homeId);
        var aTeam = getTeamForState(state || null, match.awayId);
        var matchSeed = (league.seed !== undefined && league.seed !== null ? String(league.seed) : String(league.divisionId || 'lg')) + ':' + r + ':' + match.homeId + ':' + match.awayId;
        var sim = simulateBackgroundAiMatch(hTeam, aTeam, matchSeed);
        match.homeScore = sim.homeScore;
        match.awayScore = sim.awayScore;
        match.played = true;
      }
    }
    league.fixtures = fixtures;
    league.compact = false;
    league.totalRounds = fixtures.length;
    if (!Array.isArray(league.roundDays) || !league.roundDays.length) {
      if (NSB.systems.calendar && typeof NSB.systems.calendar.generateWorldRoundDays === 'function' && fixtures.length > 0) {
        league.roundDays = NSB.systems.calendar.generateWorldRoundDays(fixtures.length, null, league.seed);
      } else {
        league.roundDays = [];
      }
    }
    return league;
  }

  function compactLeague(league) {
    if (!league) return league;
    if (Object.prototype.hasOwnProperty.call(league, 'fixtures')) {
      delete league.fixtures;
    }
    league.compact = true;
    return league;
  }

  function advanceLeagueByAi(league, targetRound) {
    if (!league || !Array.isArray(league.fixtures)) return 0;
    var total = league.fixtures.length;
    league.totalRounds = total;
    var goal = Math.min(total, Math.max(league.round || 0, targetRound));
    if (goal <= (league.round || 0)) {
      league.finished = (league.round || 0) >= total;
      return 0;
    }

    var standingsMap = buildStandingsMap(league.standings || []);
    var simulated = 0;

    while (league.round < goal) {
      var roundMatches = league.fixtures[league.round] || [];
      for (var i = 0; i < roundMatches.length; i++) {
        var m = roundMatches[i];
        if (!m.played) {
          var hTeam = NSB.data.getTeamById(m.homeId);
          var aTeam = NSB.data.getTeamById(m.awayId);
          var sim = simulateAiMatch(hTeam, aTeam);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
          applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
        }
      }

      if (Array.isArray(league.topScorers)) {
        for (var s = 0; s < league.topScorers.length; s++) {
          var sc = league.topScorers[s];
          sc.games += 1;
          sc.points += Math.max(4, Math.round(sc.skillBias + (Math.random() * 10 - 5)));
        }
      }

      league.round += 1;
      simulated += 1;
    }

    if (simulated > 0) {
      sortStandings(league.standings);
    }
    league.finished = league.round >= total;
    return simulated;
  }

  // -------------------------------------------------------------------------
  // World v3 season lifecycle helpers
  // -------------------------------------------------------------------------
  function syncActiveLeagueView(state) {
    if (!state || !state.season || !state.season.leagues) return null;
    var key = String(state.player.divisionId);
    var activeLeague = state.season.leagues[key] || null;
    if (!activeLeague) return null;
    if (Array.isArray(activeLeague.fixtures)) {
      activeLeague.totalRounds = activeLeague.fixtures.length;
    }
    var regularSeasonDone = activeLeague.round >= activeLeague.totalRounds && activeLeague.totalRounds > 0;
    if (isWorldSave(state) && regularSeasonDone && activeLeague.playoffs && !activeLeague.playoffs.finished) {
      activeLeague.finished = false;
    } else {
      activeLeague.finished = regularSeasonDone;
    }

    // Mirror references so all existing UI/systems read the active division transparently
    state.season.fixtures = activeLeague.fixtures;
    state.season.standings = activeLeague.standings;
    state.season.topScorers = activeLeague.topScorers;
    state.season.round = activeLeague.round;
    state.season.finished = activeLeague.finished;
    return activeLeague;
  }

  function fillWorldLeagueMeta(state, div, league, clubs, rules, isActive) {
    if (!league) return league;
    var seasonNumber = (state && state.season && state.season.number) || 1;
    if (league.divisionId === undefined || league.divisionId === null) league.divisionId = div.id;
    if (league.countryId === undefined || league.countryId === null || league.countryId === '') {
      league.countryId = deriveCountryId(div);
    }
    if (typeof league.tier !== 'number' || !isFinite(league.tier)) {
      league.tier = typeof div.tier === 'number' ? div.tier : getDivisionTier(div);
    }
    if (!Array.isArray(league.clubIds) || !league.clubIds.length) {
      league.clubIds = (clubs || []).map(function (c) { return c.id; });
    }
    if (typeof league.seed !== 'number' || !isFinite(league.seed)) {
      league.seed = (seasonNumber * 100003 + hashString(div.id)) >>> 0;
    }
    if (league.legs !== 1 && league.legs !== 2) {
      league.legs = resolveDivisionLegs(div, rules, (clubs || []).length);
    }
    if (typeof league.totalRounds !== 'number' || !isFinite(league.totalRounds) || league.totalRounds <= 0) {
      league.totalRounds = roundRobinTotalRounds(league.clubIds.length, league.legs);
    }
    if (typeof league.round !== 'number' || !isFinite(league.round)) league.round = 0;
    league.round = Math.max(0, Math.min(league.totalRounds, Math.round(league.round)));
    if (!Array.isArray(league.standings) || !league.standings.length) {
      league.standings = createEmptyStandings(clubs);
    }
    if (!Array.isArray(league.topScorers) || !league.topScorers.length) {
      league.topScorers = buildTopScorers(
        div,
        clubs,
        seasonNumber,
        isActive && state && state.player ? state.player.teamId : null
      );
    }
    if (!Array.isArray(league.roundDays) || !league.roundDays.length) {
      if (NSB.systems.calendar && typeof NSB.systems.calendar.generateWorldRoundDays === 'function' && league.totalRounds > 0) {
        league.roundDays = NSB.systems.calendar.generateWorldRoundDays(league.totalRounds, rules, league.seed);
      } else {
        league.roundDays = [];
      }
    }
    if (typeof league.finished !== 'boolean') {
      league.finished = league.round >= league.totalRounds && league.totalRounds > 0;
    }
    return league;
  }

  function initWorldSeason(state, divisionId) {
    if (!state) return null;
    if (!state.player) state.player = {};
    if (!state.season) state.season = {};
    delete state.season._movementsAppliedSeason;
    delete state.season._movementsApplied;
    delete state.season.movementsSeason;
    if (typeof state.season.number !== 'number' || !isFinite(state.season.number)) state.season.number = 1;
    if (!state.version || state.version < 3) state.version = 3;

    var requestedId = (divisionId !== undefined && divisionId !== null) ? divisionId : state.player.divisionId;
    var activeDiv = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
      ? NSB.data.getWorldDivision(requestedId)
      : null;
    var worldDivs = getAllWorldDivisions();
    if (!activeDiv && worldDivs.length) activeDiv = worldDivs[0];
    if (!activeDiv) return null;
    if (!worldDivs.length) worldDivs = [activeDiv];

    ensureClubDivisionMap(state);
    var rules = (NSB.core && typeof NSB.core.getScheduleRules === 'function')
      ? NSB.core.getScheduleRules(state)
      : null;

    state.player.divisionId = activeDiv.id;
    state.player.countryId = deriveCountryId(activeDiv);

    var leagues = {};
    for (var i = 0; i < worldDivs.length; i++) {
      var div = worldDivs[i];
      var isPlayerDiv = String(div.id) === String(activeDiv.id);
      var clubs = getClubsForWorldDivision(state, div);
      leagues[String(div.id)] = createWorldLeagueState(
        div,
        clubs,
        state.season.number,
        rules,
        isPlayerDiv,
        isPlayerDiv ? state.player.teamId : null
      );
    }

    state.season.leagues = leagues;
    state.season.pendingSpecialMatch = null;
    state.season.phase = 'regular';
    state.season.supercups = {};
    state.season.domesticCups = {};
    state.season.movements = null;
    state.season.awards = null;
    state.season._playoffsPendingAfterCup = false;
    state.season._worldPlayoffTrophyAwarded = false;
    state.season.playoffs = null;
    syncActiveLeagueView(state);

    if (NSB.systems.league && typeof NSB.systems.league.initCup === 'function') {
      NSB.systems.league.initCup(state);
    }
    if (NSB.systems.calendar && typeof NSB.systems.calendar.initSeasonCalendar === 'function') {
      NSB.systems.calendar.initSeasonCalendar(state);
    }
    initWorldSupercup(state);
    if (NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.initSeasonEurope === 'function') {
      NSB.systems.europe.initSeasonEurope(state);
    }
    return state.season.leagues[String(activeDiv.id)];
  }

  function ensureWorldLeagues(state) {
    if (!state || !state.season) return null;
    if (!state.player) state.player = {};
    if (!state.season.leagues || typeof state.season.leagues !== 'object') state.season.leagues = {};
    var leagues = state.season.leagues;
    var worldDivs = getAllWorldDivisions();
    if (!worldDivs.length) return syncActiveLeagueView(state);
    var rules = (NSB.core && typeof NSB.core.getScheduleRules === 'function')
      ? NSB.core.getScheduleRules(state)
      : null;
    ensureClubDivisionMap(state);

    var activeDiv = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
      ? NSB.data.getWorldDivision(state.player.divisionId)
      : null;
    if (!activeDiv) activeDiv = worldDivs[0];
    var activeKey = String(activeDiv.id);
    state.player.divisionId = activeDiv.id;
    state.player.countryId = deriveCountryId(activeDiv);
    var seasonNumber = state.season.number || 1;
    var validKeys = {};

    for (var i = 0; i < worldDivs.length; i++) {
      var div = worldDivs[i];
      var key = String(div.id);
      validKeys[key] = true;
      var isActive = key === activeKey;
      var existing = leagues[key];

      if (isActive) {
        if (existing && !existing.compact && Array.isArray(existing.fixtures) && existing.fixtures.length &&
            Array.isArray(existing.standings) && existing.standings.length &&
            Array.isArray(existing.topScorers) &&
            Array.isArray(existing.clubIds) && existing.clubIds.length &&
            Array.isArray(existing.roundDays) && existing.roundDays.length &&
            typeof existing.seed === 'number' && (existing.legs === 1 || existing.legs === 2)) {
          existing.divisionId = div.id;
          existing.countryId = deriveCountryId(div) || existing.countryId;
          existing.tier = typeof div.tier === 'number' ? div.tier : getDivisionTier(div);
          existing.totalRounds = existing.fixtures.length;
          existing.round = NSB.core.clamp(Math.round(Number(existing.round) || 0), 0, existing.totalRounds);
          existing.finished = resolveLeagueFinishedFlag(existing);
          existing.compact = false;
          continue;
        }
        var clubs = getClubsForWorldDivision(state, div);
        if (!existing || !Array.isArray(existing.fixtures) || !existing.fixtures.length) {
          if (existing && Array.isArray(existing.clubIds) && existing.clubIds.length) {
            fillWorldLeagueMeta(state, div, existing, clubs, rules, true);
            materializeLeagueFixtures(existing, state);
          } else {
            existing = createWorldLeagueState(div, clubs, seasonNumber, rules, true, state.player.teamId);
          }
          leagues[key] = existing;
        } else {
          fillWorldLeagueMeta(state, div, existing, clubs, rules, true);
          existing.totalRounds = existing.fixtures.length;
          existing.round = NSB.core.clamp(Math.round(Number(existing.round) || 0), 0, existing.totalRounds);
          existing.finished = resolveLeagueFinishedFlag(existing);
          existing.compact = false;
        }
      } else {
        if (existing && existing.compact === true && !existing.fixtures &&
            Array.isArray(existing.standings) && existing.standings.length &&
            Array.isArray(existing.topScorers) &&
            Array.isArray(existing.clubIds) && existing.clubIds.length &&
            Array.isArray(existing.roundDays) && existing.roundDays.length &&
            typeof existing.seed === 'number' && (existing.legs === 1 || existing.legs === 2)) {
          existing.divisionId = div.id;
          existing.countryId = deriveCountryId(div) || existing.countryId;
          existing.tier = typeof div.tier === 'number' ? div.tier : getDivisionTier(div);
          existing.finished = resolveLeagueFinishedFlag(existing);
          continue;
        }
        var divClubs = getClubsForWorldDivision(state, div);
        if (!existing || !Array.isArray(existing.standings) || !existing.standings.length) {
          leagues[key] = createWorldLeagueState(div, divClubs, seasonNumber, rules, false, null);
        } else {
          fillWorldLeagueMeta(state, div, existing, divClubs, rules, false);
          if (Array.isArray(existing.fixtures)) compactLeague(existing);
          else existing.compact = true;
          existing.finished = resolveLeagueFinishedFlag(existing);
        }
      }
    }

    var allKeys = Object.keys(leagues);
    for (var k = 0; k < allKeys.length; k++) {
      if (!validKeys[allKeys[k]]) delete leagues[allKeys[k]];
    }

    return syncActiveLeagueView(state);
  }

  function advanceLeagueToDay(state, league, targetDay, teamCache) {
    if (!state || !league) return 0;
    var total = typeof league.totalRounds === 'number' && isFinite(league.totalRounds)
      ? league.totalRounds
      : (Array.isArray(league.clubIds) ? roundRobinTotalRounds(league.clubIds.length, league.legs || 1) : 0);
    if (total <= 0) {
      league.totalRounds = 0;
      league.finished = true;
      return 0;
    }

    if (!Array.isArray(league.roundDays) || !league.roundDays.length) {
      if (NSB.systems.calendar && typeof NSB.systems.calendar.generateWorldRoundDays === 'function') {
        var rules = (NSB.core && typeof NSB.core.getScheduleRules === 'function')
          ? NSB.core.getScheduleRules(state)
          : null;
        league.roundDays = NSB.systems.calendar.generateWorldRoundDays(total, rules, league.seed);
      } else {
        return 0;
      }
    }

    var day = (typeof targetDay === 'number' && isFinite(targetDay))
      ? targetDay
      : ((state.season && state.season.currentDay) || 15);
    league.round = Math.max(0, Math.round(Number(league.round) || 0));
    if (league.round >= total) {
      league.finished = true;
      return 0;
    }

    var hasLiveFixtures = Array.isArray(league.fixtures) && league.fixtures.length > 0;
    var playerCountry = state.player && state.player.countryId ? state.player.countryId : '';
    if (!playerCountry) {
      var activeDiv = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
        ? NSB.data.getWorldDivision(state.player && state.player.divisionId)
        : null;
      if (activeDiv) playerCountry = deriveCountryId(activeDiv);
    }
    var leagueCountry = league.countryId !== undefined && league.countryId !== null
      ? league.countryId
      : '';
    var isDomestic = String(leagueCountry) === String(playerCountry);

    if (!Array.isArray(league.standings)) league.standings = [];
    var standingsMap = buildStandingsMap(league.standings);
    var clubIds = Array.isArray(league.clubIds) ? league.clubIds : [];
    var legs = league.legs >= 2 ? 2 : 1;
    var simulated = 0;

    while (league.round < total && league.roundDays[league.round] <= day) {
      var roundMatches = hasLiveFixtures
        ? (league.fixtures[league.round] || [])
        : getRoundMatchesDeterministic(clubIds, legs, league.seed, league.round);

      for (var i = 0; i < roundMatches.length; i++) {
        var m = roundMatches[i];
        if (!m) continue;
        if (m.played && hasLiveFixtures) continue;
        var hTeam = getTeamCached(state, m.homeId, teamCache);
        var aTeam = getTeamCached(state, m.awayId, teamCache);
        var matchSeed = (league.seed !== undefined && league.seed !== null ? String(league.seed) : String(league.divisionId || 'lg')) + ':' + league.round + ':' + m.homeId + ':' + m.awayId;
        var sim = isDomestic ? simulateAiMatch(hTeam, aTeam) : simulateBackgroundAiMatch(hTeam, aTeam, !hasLiveFixtures ? matchSeed : null);
        m.homeScore = sim.homeScore;
        m.awayScore = sim.awayScore;
        m.played = true;
        applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
      }

      updateTopScorers(league.topScorers);
      league.round += 1;
      simulated += 1;
    }

    if (simulated > 0) sortStandings(league.standings);
    league.totalRounds = total;
    league.finished = league.round >= total;
    return simulated;
  }

  function advanceWorldToDay(state, targetDay) {
    if (!state || !state.season || !state.season.leagues) return 0;
    var activeKey = String(state.player && state.player.divisionId);
    var all = state.season.leagues;
    var keys = Object.keys(all);
    var teamCache = {};
    var totalSimulated = 0;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (key === activeKey) continue;
      var league = all[key];
      if (!league) continue;
      if (String(league.divisionId) === activeKey) continue;
      totalSimulated += advanceLeagueToDay(state, league, targetDay, teamCache);
    }
    return totalSimulated;
  }

  function recordWorldRoundResults(state, playerFixture, playerHomeScore, playerAwayScore) {
    var activeLeague = ensureWorldLeagues(state);
    if (!activeLeague) return [];
    if (!Array.isArray(activeLeague.fixtures)) {
      materializeLeagueFixtures(activeLeague, state);
    }
    var roundMatches = activeLeague.fixtures[activeLeague.round] || [];
    var standingsMap = buildStandingsMap(activeLeague.standings || []);
    var roundLog = [];
    var teamCache = {};

    roundMatches.forEach(function (m) {
      if (m.homeId === playerFixture.homeId && m.awayId === playerFixture.awayId) {
        m.homeScore = playerHomeScore;
        m.awayScore = playerAwayScore;
        m.played = true;
      } else {
        var hTeam = getTeamCached(state, m.homeId, teamCache);
        var aTeam = getTeamCached(state, m.awayId, teamCache);
        var sim = simulateAiMatch(hTeam, aTeam);
        m.homeScore = sim.homeScore;
        m.awayScore = sim.awayScore;
        m.played = true;
      }
      applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
      roundLog.push({
        homeId: m.homeId,
        awayId: m.awayId,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        isPlayerMatch: m.homeId === state.player.teamId || m.awayId === state.player.teamId
      });
    });

    sortStandings(activeLeague.standings);
    updateTopScorers(activeLeague.topScorers);
    activeLeague.round += 1;
    var regularSeasonDone = activeLeague.round >= activeLeague.totalRounds;
    activeLeague.finished = regularSeasonDone;
    syncActiveLeagueView(state);

    var playedDay = (activeLeague.roundDays && activeLeague.roundDays[activeLeague.round - 1]) ||
      state.season.currentDay || 15;
    if (NSB.systems.league && typeof NSB.systems.league.advanceWorldToDay === 'function') {
      NSB.systems.league.advanceWorldToDay(state, playedDay);
    } else {
      advanceWorldToDay(state, playedDay);
    }

    if (NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.advanceEuropeToDay === 'function') {
      try {
        NSB.systems.europe.advanceEuropeToDay(state, playedDay, makeWorldEuropeSimFn(state));
      } catch (eEuro) { /* ignore */ }
    }

    if (regularSeasonDone) {
      var activeKey = String(activeLeague.divisionId);
      var maxEndDay = playedDay;
      var allLeagues = state.season.leagues || {};
      Object.keys(allLeagues).forEach(function (key) {
        if (key === activeKey) return;
        var other = allLeagues[key];
        if (other && Array.isArray(other.roundDays) && other.roundDays.length) {
          var lastDay = other.roundDays[other.roundDays.length - 1];
          if (typeof lastDay === 'number' && isFinite(lastDay) && lastDay > maxEndDay) {
            maxEndDay = lastDay;
          }
        }
      });
      if (maxEndDay > playedDay) {
        if (NSB.systems.league && typeof NSB.systems.league.advanceWorldToDay === 'function') {
          NSB.systems.league.advanceWorldToDay(state, maxEndDay);
        } else {
          advanceWorldToDay(state, maxEndDay);
        }
      }
    }

    state.player.trainedThisRound = false;
    state.player.interactedThisRound = false;
    state.player.restedThisRound = false;

    if (regularSeasonDone) {
      startActiveDivisionPlayoffs(state);
    } else if (!state.season.finished) {
      if (NSB.systems.league && typeof NSB.systems.league.maybeQueueSpecialMatch === 'function') {
        NSB.systems.league.maybeQueueSpecialMatch(state);
      }
    }
    if (!state.season.finished && !state.season.pendingSpecialMatch) {
      queueNextChronologicalWorldSpecial(state);
    }
    return roundLog;
  }

  function findMatchingClubId(clubs, candidateId, candidateNames) {
    if (!Array.isArray(clubs) || !clubs.length) return null;
    var i;
    if (candidateId !== null && typeof candidateId !== 'undefined') {
      for (i = 0; i < clubs.length; i++) {
        if (String(clubs[i].id) === String(candidateId)) return clubs[i].id;
      }
    }
    if (candidateNames && candidateNames.length) {
      for (var n = 0; n < candidateNames.length; n++) {
        var nm = candidateNames[n];
        if (!nm) continue;
        for (i = 0; i < clubs.length; i++) {
          var c = clubs[i];
          if (c && (c.name === nm || c.short === nm || c.shortName === nm)) return c.id;
        }
      }
    }
    if (candidateId !== null && typeof candidateId !== 'undefined') {
      var cidStr = String(candidateId);
      if (cidStr.length >= 3) {
        for (i = 0; i < clubs.length; i++) {
          var cid = String(clubs[i].id);
          if (cid.indexOf(cidStr) !== -1 || cidStr.indexOf(cid) !== -1) return clubs[i].id;
        }
      }
    }
    return null;
  }

  function upgradeLegacySaveToWorld(state, deal) {
    if (!state) return state;
    var worldDivs = getAllWorldDivisions();
    if (!worldDivs.length) return state;

    var targetDiv = null;
    if (deal && deal.divisionId !== undefined && deal.divisionId !== null && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
      targetDiv = NSB.data.getWorldDivision(deal.divisionId);
    }
    if (!targetDiv && state.player && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
      targetDiv = NSB.data.getWorldDivision(state.player.divisionId);
    }
    if (!targetDiv) targetDiv = worldDivs[0];
    if (!targetDiv) return state;
    if (!state.player) state.player = {};
    if (!state.season) state.season = { number: 1 };

    // Capture legacy display info before switching to world identity
    var desiredTeamId = (deal && deal.teamId !== undefined && deal.teamId !== null)
      ? deal.teamId
      : state.player.teamId;
    var candidateNames = [];
    var legacyTeam = null;
    if (NSB.data && typeof NSB.data.getTeamById === 'function' && desiredTeamId !== undefined && desiredTeamId !== null) {
      try { legacyTeam = NSB.data.getTeamById(desiredTeamId); } catch (e) { legacyTeam = null; }
      if (legacyTeam && legacyTeam.name) candidateNames.push(legacyTeam.name);
    }

    state.version = 3;
    if (!state.world || typeof state.world !== 'object') state.world = {};
    ensureClubDivisionMap(state);

    var worldClub = null;
    if (NSB.data && typeof NSB.data.getWorldClub === 'function' && desiredTeamId !== undefined && desiredTeamId !== null) {
      try { worldClub = NSB.data.getWorldClub(desiredTeamId); } catch (e2) { worldClub = null; }
    }
    if (worldClub && worldClub.name) candidateNames.push(worldClub.name);
    var mappedTeamId = worldClub && worldClub.id !== undefined && worldClub.id !== null ? worldClub.id : desiredTeamId;
    var targetClubs = getClubsForWorldDivision(state, targetDiv);
    var matchedId = findMatchingClubId(targetClubs, mappedTeamId, candidateNames);
    if (matchedId !== null) {
      mappedTeamId = matchedId;
    } else if (targetClubs.length) {
      mappedTeamId = targetClubs[0].id;
    }

    state.player.divisionId = targetDiv.id;
    state.player.countryId = deriveCountryId(targetDiv);
    state.player.teamId = mappedTeamId;

    if (deal) {
      if (typeof deal.wage === 'number' && isFinite(deal.wage)) state.player.wage = deal.wage;
      if (typeof deal.seasons === 'number' || typeof deal.winBonus === 'number' ||
          typeof deal.pointBonus === 'number' || deal.contract) {
        var existingContract = state.player.contract || {};
        var nextSeasonsLeft = typeof deal.seasons === 'number' ? deal.seasons : (existingContract.seasonsLeft || 1);
        state.player.contract = {
          seasonsLeft: nextSeasonsLeft,
          totalSeasons: typeof deal.totalSeasons === 'number'
            ? deal.totalSeasons
            : (typeof existingContract.totalSeasons === 'number' ? existingContract.totalSeasons : nextSeasonsLeft),
          winBonus: typeof deal.winBonus === 'number' ? deal.winBonus : (existingContract.winBonus || getDivisionWinBonus(targetDiv)),
          pointBonus: typeof deal.pointBonus === 'number' ? deal.pointBonus : (existingContract.pointBonus || 0),
          fibaReleaseClause: deal.fibaReleaseClause || existingContract.fibaReleaseClause || 'free'
        };
      }
    }

    initWorldSeason(state, targetDiv.id);
    return state;
  }

  function getAllDivisions() {
    return NSB.data.getAllDivisions ? NSB.data.getAllDivisions() : NSB.data.DIVISIONS;
  }

  // -------------------------------------------------------------------------
  // Stage 2.3 World v3 playoffs, pyramid cup, supercup & cross-season movement
  // -------------------------------------------------------------------------
  var WORLD_COUNTRY_IDS = ['esp', 'tur', 'gre', 'ita', 'fra', 'ger', 'adr', 'ltu', 'prt'];
  var CUP_MILESTONE_RATIOS = [0.15, 0.30, 0.48, 0.65, 0.78, 0.90];
  var CUP_MILESTONE_MINS = [1, 2, 3, 4, 5, 6];

  function resolveLeagueFinishedFlag(league) {
    if (!league) return false;
    var regularDone = typeof league.totalRounds === 'number' && league.totalRounds > 0 &&
      league.round >= league.totalRounds;
    if (regularDone && league.playoffs && !league.playoffs.finished) return false;
    return Boolean(regularDone);
  }

  function getCountryData(countryId) {
    if (!countryId) return null;
    if (NSB.data && typeof NSB.data.getCountry === 'function') {
      try {
        var c = NSB.data.getCountry(countryId);
        if (c) return c;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function getCompetitionData(compId) {
    if (!compId) return null;
    if (NSB.data && typeof NSB.data.getCompetition === 'function') {
      try {
        var c = NSB.data.getCompetition(compId);
        if (c) return c;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function getCountryEmoji(countryId) {
    var c = getCountryData(countryId);
    if (c && c.flag) return c.flag;
    return '🏳️';
  }

  function getStateCountryId(state) {
    if (!state) return '';
    if (state.player && state.player.countryId) return String(state.player.countryId);
    var activeDiv = (state.player && NSB.data && typeof NSB.data.getWorldDivision === 'function')
      ? NSB.data.getWorldDivision(state.player.divisionId)
      : null;
    if (activeDiv) return String(deriveCountryId(activeDiv));
    return '';
  }

  function getCountryTierDivisionId(country, countryId, tier) {
    if (country) {
      if (tier === 1 && country.tier1Id) return country.tier1Id;
      if (tier === 2 && country.tier2Id) return country.tier2Id;
      if (tier === 3 && country.tier3Id) return country.tier3Id;
    }
    return countryId ? (String(countryId) + '-' + tier) : null;
  }

  function getWorldDivisionClubIds(state, divisionId) {
    if (!divisionId) return [];
    var div = getDivisionForState(state, divisionId);
    var clubs = div ? getClubsForWorldDivision(state, div) : [];
    if ((!clubs || !clubs.length) && NSB.data && typeof NSB.data.getWorldClubsByDivision === 'function') {
      try {
        clubs = NSB.data.getWorldClubsByDivision(
          divisionId,
          state && state.world ? state.world.clubDivisionMap : null
        ) || [];
      } catch (e) { clubs = []; }
    }
    var ids = [];
    for (var i = 0; i < (clubs || []).length; i++) {
      var c = clubs[i];
      if (c && c.id !== null && typeof c.id !== 'undefined' && c.id !== '') ids.push(c.id);
    }
    return ids;
  }

  function sortWorldIdsByRating(state, ids) {
    var arr = (ids || []).slice();
    arr.sort(function (a, b) {
      var ta = getTeamForState(state, a);
      var tb = getTeamForState(state, b);
      var ra = ta && typeof ta.rating === 'number' && isFinite(ta.rating) ? ta.rating : 0;
      var rb = tb && typeof tb.rating === 'number' && isFinite(tb.rating) ? tb.rating : 0;
      if (rb !== ra) return rb - ra;
      return String(a) < String(b) ? -1 : (String(a) > String(b) ? 1 : 0);
    });
    return arr;
  }

  function makePlayoffSimFn(state, countryId) {
    var cache = {};
    var playerCountry = getStateCountryId(state);
    var useBackground = Boolean(countryId && playerCountry && String(countryId) !== String(playerCountry));
    return function (homeId, awayId) {
      var hTeam = getTeamCached(state, homeId, cache);
      var aTeam = getTeamCached(state, awayId, cache);
      var sim = useBackground ? simulateBackgroundAiMatch(hTeam, aTeam) : simulateAiMatch(hTeam, aTeam);
      return {
        homeScore: sim.homeScore,
        awayScore: sim.awayScore,
        wentToOvertime: sim.wentToOvertime,
        quarterScores: sim.quarterScores
      };
    };
  }

  function getScheduleRulesForState(state) {
    return (NSB.core && typeof NSB.core.getScheduleRules === 'function')
      ? NSB.core.getScheduleRules(state)
      : null;
  }

  function resolvePlayoffStartDay(rules) {
    if (rules) {
      if (typeof rules.playoffStartDay === 'number' && isFinite(rules.playoffStartDay)) return rules.playoffStartDay;
      if (typeof rules.playoffsStartDay === 'number' && isFinite(rules.playoffsStartDay)) return rules.playoffsStartDay;
    }
    return 226;
  }

  function getHistoryCountryInfo(state, countryId) {
    var info = { championId: null, cupWinnerId: null, supercupWinnerId: null };
    var hist = state && state.world && state.world.history;
    if (!hist || !countryId) return info;
    var currentSeason = state && state.season && state.season.number;
    var list = hist.championsBySeason;
    var entry = null;
    function entryMatchesCountry(e, cid) {
      if (!e || typeof e !== 'object') return false;
      if (e.countryId && String(e.countryId) === String(cid)) return true;
      if (e.countries && e.countries[cid]) return true;
      if (e.byCountry && e.byCountry[cid]) return true;
      if (e[String(cid)]) return true;
      if (e.champions && e.champions[cid] !== undefined) return true;
      if (e.championsByCountry && e.championsByCountry[cid] !== undefined) return true;
      if (e.cupWinners && e.cupWinners[cid] !== undefined) return true;
      return false;
    }
    function entryHasTopLevelChampion(e) {
      return Boolean(e && !e.countryId && !e.champions && !e.championsByCountry &&
        (e.championId || e.champion));
    }
    if (Array.isArray(list)) {
      var fallbackEntry = null;
      for (var i = list.length - 1; i >= 0; i--) {
        var e = list[i];
        if (!e) continue;
        var es = typeof e.season === 'number' ? e.season : (typeof e.number === 'number' ? e.number : null);
        var isPrior = es !== null && currentSeason && es === currentSeason - 1;
        if (isPrior && entryMatchesCountry(e, countryId)) {
          entry = e;
          break;
        }
        if (isPrior && entryHasTopLevelChampion(e) && !entry) entry = e;
        if (!fallbackEntry && entryMatchesCountry(e, countryId)) fallbackEntry = e;
        if (!fallbackEntry && entryHasTopLevelChampion(e)) fallbackEntry = e;
      }
      if (!entry) entry = fallbackEntry;
    } else if (list && typeof list === 'object') {
      var keys = Object.keys(list);
      if (keys.length) {
        if (currentSeason && list[String(currentSeason - 1)]) entry = list[String(currentSeason - 1)];
        else entry = list[keys[keys.length - 1]];
      }
    }
    if (!entry) return info;

    function readMapValue(obj, cid) {
      if (!obj) return null;
      if (typeof obj === 'string') return obj;
      if (Array.isArray(obj)) {
        for (var j = 0; j < obj.length; j++) {
          var it = obj[j];
          if (it && (String(it.countryId) === String(cid) || String(it.id) === String(cid))) {
            return it.teamId || it.championId || it.cupWinnerId || it.winnerId || null;
          }
        }
        return null;
      }
      if (typeof obj === 'object') {
        var v = obj[cid];
        if (v !== undefined && v !== null) {
          if (typeof v === 'object') return v.teamId || v.championId || v.cupWinnerId || v.winnerId || null;
          return v;
        }
      }
      return null;
    }

    var cEntry = null;
    if (entry.countries && entry.countries[countryId]) cEntry = entry.countries[countryId];
    if (!cEntry && entry.byCountry && entry.byCountry[countryId]) cEntry = entry.byCountry[countryId];
    if (!cEntry && entry[countryId]) cEntry = entry[countryId];
    var champion = null;
    var cup = null;
    var sup = null;
    if (cEntry && typeof cEntry === 'object') {
      champion = cEntry.championId || cEntry.champion || null;
      cup = cEntry.cupWinnerId || cEntry.cupWinner || cEntry.domesticCupWinnerId || null;
      sup = cEntry.supercupWinnerId || cEntry.supercupWinner || cEntry.superCupWinnerId || null;
    }
    if (!champion) champion = readMapValue(entry.champions, countryId) || readMapValue(entry.championsByCountry, countryId) || readMapValue(entry.winners, countryId);
    if (!cup) cup = readMapValue(entry.cupWinners, countryId) || readMapValue(entry.cupWinnersByCountry, countryId) || readMapValue(entry.domesticCupWinners, countryId) || readMapValue(entry.cupWinnerByCountry, countryId);
    if (!sup) sup = readMapValue(entry.supercupWinners, countryId) || readMapValue(entry.supercupWinnersByCountry, countryId);
    var hasCountryMaps = Boolean((entry.countries && Object.keys(entry.countries).length) ||
      (entry.champions && Object.keys(entry.champions).length));
    if (!hasCountryMaps && (!entry.countryId || String(entry.countryId) === String(countryId))) {
      if (!champion) champion = entry.championId || entry.champion || null;
      if (!cup) cup = entry.cupWinnerId || entry.cupWinner || null;
      if (!sup) sup = entry.supercupWinnerId || entry.supercupWinner || null;
    }
    info.championId = champion || null;
    info.cupWinnerId = cup || null;
    info.supercupWinnerId = sup || null;
    return info;
  }

  function isFinal4Supercup(compMeta, country) {
    var fmt = '';
    if (compMeta && compMeta.format) fmt = String(compMeta.format).toLowerCase();
    else if (country && country.supercupFormat) fmt = String(country.supercupFormat).toLowerCase();
    return fmt === 'final4' || fmt === 'final_four' || fmt === 'final-four' || fmt === 'final 4';
  }

  function buildSupercupQualifiers(state, country, countryId, wanted) {
    var tier1Id = getCountryTierDivisionId(country, countryId, 1);
    var clubs = getWorldDivisionClubIds(state, tier1Id);
    var sorted = sortWorldIdsByRating(state, clubs);
    if (!sorted.length) return [];
    var eligible = {};
    for (var i = 0; i < sorted.length; i++) eligible['$' + String(sorted[i])] = true;
    var qualifiers = [];
    var picked = {};
    function addQualifier(id) {
      if (id === null || typeof id === 'undefined' || id === '') return;
      var key = '$' + String(id);
      if (!eligible[key] || picked[key] || qualifiers.length >= wanted) return;
      picked[key] = true;
      qualifiers.push(id);
    }
    var prior = getHistoryCountryInfo(state, countryId);
    addQualifier(prior.championId);
    addQualifier(prior.cupWinnerId);
    for (var k = 0; k < sorted.length && qualifiers.length < wanted; k++) addQualifier(sorted[k]);
    return qualifiers;
  }

  function initWorldCup(state) {
    if (!state || !state.season) return null;
    if (!state.player) state.player = {};
    var countryId = getStateCountryId(state);
    var country = getCountryData(countryId);
    if (!country) {
      country = {
        id: countryId,
        name: countryId,
        cupId: countryId ? ('cup-' + countryId) : '',
        supercupId: countryId ? ('supercup-' + countryId) : '',
        tier1Id: countryId ? (countryId + '-1') : '',
        tier2Id: countryId ? (countryId + '-2') : '',
        tier3Id: countryId ? (countryId + '-3') : ''
      };
    }
    var compMeta = getCompetitionData(country.cupId);
    if (!compMeta) {
      compMeta = {
        id: country.cupId || ('cup-' + countryId),
        countryId: countryId,
        scope: 'domestic_cup',
        name: 'Taça Nacional' + (country.name ? ' de ' + country.name : ''),
        format: 'final8'
      };
    }
    var tier1Id = getCountryTierDivisionId(country, countryId, 1);
    var tier2Id = getCountryTierDivisionId(country, countryId, 2);
    var tier3Id = getCountryTierDivisionId(country, countryId, 3);
    var tier1Ids = sortWorldIdsByRating(state, getWorldDivisionClubIds(state, tier1Id));
    var tier2Ids = sortWorldIdsByRating(state, getWorldDivisionClubIds(state, tier2Id));
    var tier3Ids = sortWorldIdsByRating(state, getWorldDivisionClubIds(state, tier3Id));
    var bracket = NSB.systems.playoffs.createPyramidDomesticCup(
      country,
      compMeta,
      tier1Ids,
      tier2Ids,
      tier3Ids,
      state.player.teamId,
      52
    );
    state.season.cup = bracket;
    if (!state.season.domesticCups || typeof state.season.domesticCups !== 'object') {
      state.season.domesticCups = {};
    }
    state.season.domesticCups[countryId] = bracket;
    if (bracket) {
      syncCupLegacyAliases(bracket);
      bracket.alive = NSB.systems.playoffs.isTeamAlive(bracket, state.player.teamId);
      bracket.winnerId = bracket.championId || null;
      bracket.playerWonCup = Boolean(bracket.playerWonCup);
    }
    return bracket;
  }

  function initWorldSupercup(state) {
    if (!state || !state.season) return null;
    if (!NSB.systems || !NSB.systems.playoffs || typeof NSB.systems.playoffs.createSupercupBracket !== 'function') {
      return null;
    }
    if (!state.season.supercups || typeof state.season.supercups !== 'object') {
      state.season.supercups = {};
    }
    var countryId = getStateCountryId(state);
    var country = getCountryData(countryId);
    if (!country || !country.supercupId) return null;
    var compMeta = getCompetitionData(country.supercupId);
    if (!compMeta) {
      compMeta = {
        id: country.supercupId,
        countryId: countryId,
        scope: 'domestic_supercup',
        name: 'Supertaça' + (country.name ? ' de ' + country.name : ''),
        format: 'final'
      };
    }
    var wanted = isFinal4Supercup(compMeta, country) ? 4 : 2;
    var qualifiers = buildSupercupQualifiers(state, country, countryId, wanted);
    if (qualifiers.length < 2) return null;
    if (wanted === 4 && qualifiers.length < 4) wanted = qualifiers.length;
    var sc = NSB.systems.playoffs.createSupercupBracket(country, compMeta, qualifiers, 3);
    state.season.supercups[countryId] = sc;
    if (!sc) return null;
    var pid = state.player.teamId;
    var next = NSB.systems.playoffs.getNextPlayerMatch(sc, pid);
    if (next) {
      queueWorldSpecialMatch(state, 'supercup', next, {
        day: 3,
        setCurrentDay: true,
        currentDay: 3,
        phase: 'preseason',
        competitionName: 'Supertaça'
      });
      var opp = getTeamForState(state, next.opponentId);
      if (NSB.core && typeof NSB.core.addNews === 'function') {
        NSB.core.addNews(state, '🏆', 'Supertaça: defrontas o ' + ((opp && opp.name) || next.opponentId) + ' no arranque da época!');
      }
    } else {
      var simFn = makePlayoffSimFn(state, countryId);
      if (!sc.finished) NSB.systems.playoffs.simulateBracketComplete(sc, simFn);
    }
    return sc;
  }

  function buildSpecialMatchLabel(comp, match, opts) {
    opts = opts || {};
    var stageName = match && match.stageName ? String(match.stageName) : '';
    if (comp === 'supercup') {
      return '🏆 Supertaça · ' + (stageName || (match && match.isFinal ? 'FINAL' : 'Meias-Finais'));
    }
    if (comp === 'cup') {
      var cupTitle = opts.competitionName || (match && match.competitionName) || 'Taça Nacional';
      return '🏆 ' + cupTitle + ' · ' + (stageName || ('Ronda ' + ((match && match.stageIndex) || 0)));
    }
    if (comp === 'playoffs') {
      var label = '🏀 Playoffs';
      if (stageName) label += ' · ' + stageName;
      if (match && match.gameNum && match.bestOf > 1) label += ' · Jogo ' + match.gameNum;
      return label;
    }
    return (match && match.label) || comp;
  }

  function buildPendingSpecialMatch(state, comp, match, opts) {
    opts = opts || {};
    var pid = state.player && state.player.teamId;
    var pending = {};
    if (match) {
      for (var k in match) {
        if (Object.prototype.hasOwnProperty.call(match, k)) pending[k] = match[k];
      }
    }
    pending.competition = comp;
    if (pending.homeId === undefined || pending.homeId === null) pending.homeId = match && match.homeId;
    if (pending.awayId === undefined || pending.awayId === null) pending.awayId = match && match.awayId;
    pending.isHome = typeof pending.isHome === 'boolean'
      ? pending.isHome
      : (String(pending.homeId) === String(pid));
    pending.opponentId = pending.isHome ? pending.awayId : pending.homeId;
    if (opts.competitionName) pending.competitionName = opts.competitionName;
    else if (!pending.competitionName && match && match.competitionName) pending.competitionName = match.competitionName;
    if (opts.day !== undefined && opts.day !== null && typeof opts.day === 'number' && isFinite(opts.day)) {
      pending.day = opts.day;
    } else if (typeof pending.day !== 'number' || !isFinite(pending.day)) {
      pending.day = null;
    }
    pending.label = buildSpecialMatchLabel(comp, pending, opts);
    return pending;
  }

  function queueWorldSpecialMatch(state, comp, match, opts) {
    opts = opts || {};
    var pending = buildPendingSpecialMatch(state, comp, match, opts);
    state.season.pendingSpecialMatch = pending;
    var cal = null;
    if (NSB.systems.calendar) {
      if (typeof NSB.systems.calendar.ensureCalendar === 'function') cal = NSB.systems.calendar.ensureCalendar(state);
      if (opts.useScheduleSpecialDay && typeof NSB.systems.calendar.scheduleSpecialMatchDay === 'function') {
        var scheduled = NSB.systems.calendar.scheduleSpecialMatchDay(state, comp);
        if (typeof scheduled === 'number' && isFinite(scheduled)) {
          pending.day = scheduled;
          if (cal) cal.specialMatchDay = scheduled;
        }
      }
    }
    if (opts.day !== undefined && opts.day !== null && typeof opts.day === 'number' && isFinite(opts.day)) {
      pending.day = opts.day;
      if (cal) cal.specialMatchDay = opts.day;
    } else if (typeof pending.day === 'number' && isFinite(pending.day)) {
      if (cal) cal.specialMatchDay = pending.day;
    }
    if (opts.setCurrentDay) {
      var setDay = (opts.currentDay !== undefined && opts.currentDay !== null) ? opts.currentDay : pending.day;
      if (typeof setDay === 'number' && isFinite(setDay)) {
        pending.day = setDay;
        if (cal) {
          cal.specialMatchDay = setDay;
          cal.currentDay = setDay;
        }
        if (state.season) state.season.currentDay = setDay;
      }
    }
    if (opts.phase) state.season.phase = opts.phase;
    return pending;
  }

  function syncCupLegacyAliases(cup) {
    if (!cup || !Array.isArray(cup.stages)) return;
    for (var s = 0; s < cup.stages.length; s++) {
      var seriesList = cup.stages[s];
      if (!Array.isArray(seriesList)) continue;
      for (var i = 0; i < seriesList.length; i++) {
        var series = seriesList[i];
        if (!series) continue;
        if (series.homeId === undefined && series.highSeedId !== undefined) series.homeId = series.highSeedId;
        if (series.awayId === undefined && series.lowSeedId !== undefined) series.awayId = series.lowSeedId;
      }
    }
  }

  function getCupTitle(cup, state) {
    if (cup && cup.title) return cup.title;
    var cid = cup && cup.countryId ? cup.countryId : getStateCountryId(state);
    var country = getCountryData(cid);
    var comp = country ? getCompetitionData(country.cupId) : null;
    return (comp && comp.name) || 'Taça Nacional';
  }

  function refreshCupTier1Seeds(state, cup) {
    if (!cup || cup.stageIndex !== 2) return;
    if (!NSB.systems || !NSB.systems.playoffs || typeof NSB.systems.playoffs.updateCupTier1Seeds !== 'function') return;
    var cid = cup.countryId || getStateCountryId(state);
    var country = getCountryData(cid);
    var tier1Id = getCountryTierDivisionId(country, cid, 1);
    var league = state && state.season && state.season.leagues ? state.season.leagues[String(tier1Id)] : null;
    var seeds = [];
    if (league && Array.isArray(league.standings) && league.standings.length) {
      sortStandings(league.standings);
      for (var i = 0; i < league.standings.length; i++) {
        var row = league.standings[i];
        var id = row && (row.teamId !== undefined ? row.teamId : row.id);
        if (id !== null && typeof id !== 'undefined' && id !== '') {
          if (seeds.indexOf(id) === -1) seeds.push(id);
        }
      }
    }
    if (!seeds.length) {
      seeds = sortWorldIdsByRating(state, getWorldDivisionClubIds(state, tier1Id));
    }
    if (seeds.length) {
      NSB.systems.playoffs.updateCupTier1Seeds(cup, seeds.slice(0, 8));
      syncCupLegacyAliases(cup);
      cup._tier1SeedsRefreshed = true;
    }
  }

  function finalizeCupBracketMeta(state, cup) {
    if (!cup) return;
    if (cup.finished) {
      cup.winnerId = cup.championId || cup.winnerId || null;
      cup.alive = false;
    }
  }

  function completeCupBracketWithAI(state, cup) {
    if (!cup || cup.finished || cup.winnerId) return;
    if (!NSB.systems || !NSB.systems.playoffs) return;
    var P = NSB.systems.playoffs;
    var simFn = makePlayoffSimFn(state, cup.countryId || getStateCountryId(state));
    var guard = 0;
    while (guard < 12 && cup && !cup.finished && !cup.winnerId) {
      guard++;
      if (cup.stageIndex === 2) refreshCupTier1Seeds(state, cup);
      P.advanceAiOnlyStage(cup, simFn);
      syncCupLegacyAliases(cup);
      finalizeCupBracketMeta(state, cup);
    }
  }

  function getCupStageMilestone(totalRounds, stageIndex) {
    var idx = Math.max(0, Math.min(CUP_MILESTONE_RATIOS.length - 1, stageIndex));
    var rounds = typeof totalRounds === 'number' && isFinite(totalRounds) ? totalRounds : 14;
    return Math.max(CUP_MILESTONE_MINS[idx], Math.round(rounds * CUP_MILESTONE_RATIOS[idx]));
  }

  function isPyramidCupStageDue(cup, stageIndex, roundDone, currentDay, totalRounds) {
    if (!cup) return false;
    var milestone = getCupStageMilestone(totalRounds, stageIndex);
    if (roundDone >= milestone) return true;
    if (typeof currentDay === 'number' && isFinite(currentDay) &&
        Array.isArray(cup.stageDays) && typeof cup.stageDays[stageIndex] === 'number' &&
        currentDay >= cup.stageDays[stageIndex]) {
      return true;
    }
    return false;
  }

  function addCupMatchNews(state, cup, pending) {
    if (!NSB.core || typeof NSB.core.addNews !== 'function') return;
    var opp = getTeamForState(state, pending.opponentId);
    var stageName = pending.stageName || (cup.stageNames && cup.stageNames[pending.stageIndex]) || 'Taça';
    NSB.core.addNews(
      state,
      '🏆',
      (getCupTitle(cup, state)) + ' · ' + stageName + ': defrontas o ' + ((opp && opp.name) || pending.opponentId) + '!'
    );
  }

  function addPlayoffMatchNews(state, pending, bracket) {
    if (!NSB.core || typeof NSB.core.addNews !== 'function') return;
    var opp = getTeamForState(state, pending.opponentId);
    var stageName = pending.stageName || 'Playoffs';
    var gameTxt = pending.bestOf > 1 && pending.gameNum ? (' · Jogo ' + pending.gameNum) : '';
    NSB.core.addNews(
      state,
      '🏀',
      'Playoffs · ' + stageName + gameTxt + ': defrontas o ' + ((opp && opp.name) || pending.opponentId) + '!'
    );
  }

  function maybeQueueWorldSpecialMatch(state) {
    if (!state || !state.season) return;
    if (state.season.finished || state.season.pendingSpecialMatch) return;
    var activeLeague = (state.season.leagues && state.season.leagues[String(state.player.divisionId)]) || null;
    var totalRounds = (activeLeague && activeLeague.totalRounds) ||
      (state.season.fixtures && state.season.fixtures.length) || 14;
    var roundDone = state.season.round || (activeLeague && activeLeague.round) || 0;
    var cal = NSB.systems.calendar ? NSB.systems.calendar.ensureCalendar(state) : null;
    var currentDay = (state.season.currentDay !== undefined && state.season.currentDay !== null)
      ? state.season.currentDay
      : (cal && cal.currentDay) || 0;
    var cup = state.season.cup;
    var pid = state.player.teamId;
    var P = NSB.systems.playoffs;

    if (cup && !cup.finished && !cup.winnerId && P && state.season.phase !== 'playoffs' && state.season.phase !== 'offseason') {
      var guard = 0;
      while (guard < 8 && cup && !cup.finished && !cup.winnerId &&
             cup.stageIndex >= 0 && cup.stageIndex < 6 &&
             isPyramidCupStageDue(cup, cup.stageIndex, roundDone, currentDay, totalRounds)) {
        guard++;
        if (cup.stageIndex === 2) refreshCupTier1Seeds(state, cup);
        var cupMatch = P.getNextPlayerMatch(cup, pid);
        if (cupMatch) {
          cup.alive = true;
          var cupPending = queueWorldSpecialMatch(state, 'cup', cupMatch, {
            useScheduleSpecialDay: true,
            competitionName: getCupTitle(cup, state)
          });
          addCupMatchNews(state, cup, cupPending);
          return;
        }
        cup.alive = P.isTeamAlive(cup, pid);
        P.advanceAiOnlyStage(cup, makePlayoffSimFn(state, cup.countryId || getStateCountryId(state)));
        syncCupLegacyAliases(cup);
        finalizeCupBracketMeta(state, cup);
      }
    } else if (cup && cup.finished) {
      finalizeCupBracketMeta(state, cup);
    }

    // Seleção Nacional call-up after the same proportional milestones as legacy world flow
    // (World v3 with Europe/FIBA windows uses the authentic FIBA window calendar instead)
    var hasFibaWindows = Boolean(state.season.intl && Array.isArray(state.season.intl.windows) &&
      state.season.intl.windows.length && NSB.systems && NSB.systems.europe &&
      typeof NSB.systems.europe.getNextPlayerFibaWindowMatch === 'function');
    var intlRounds = [Math.round(totalRounds * 0.35), Math.round(totalRounds * 0.70)];
    var stars = (NSB.core && typeof NSB.core.getStarRating === 'function') ? NSB.core.getStarRating(state) : 0;
    if (!hasFibaWindows && (roundDone === intlRounds[0] || roundDone === intlRounds[1]) && stars >= 2.4) {
      var opps = NSB.data.INTERNATIONAL_OPPONENTS;
      var oppNat = opps[Math.floor(Math.random() * opps.length)];
      var isHomeNat = Math.random() > 0.45;
      var ntFlagW = getCountryEmoji(getStateCountryId(state));
      state.season.pendingSpecialMatch = {
        competition: 'intl',
        label: ntFlagW + ' Seleção Nacional · Jogo Internacional',
        homeId: isHomeNat ? NSB.data.NATIONAL_TEAM.id : oppNat.id,
        awayId: isHomeNat ? oppNat.id : NSB.data.NATIONAL_TEAM.id,
        isHome: isHomeNat,
        opponentId: oppNat.id
      };
      if (NSB.systems.calendar && typeof NSB.systems.calendar.scheduleSpecialMatchDay === 'function') {
        NSB.systems.calendar.scheduleSpecialMatchDay(state, 'intl');
      }
      if (NSB.core && typeof NSB.core.addNews === 'function') {
        NSB.core.addNews(state, ntFlagW, 'CONVOCATÓRIA! Foste chamado à Seleção Nacional para defrontar ' + oppNat.name + '!');
      }
    }
  }

  function ensurePyramidCupBeforePlayoffs(state) {
    var cup = state.season && state.season.cup;
    if (!cup || cup.finished || cup.winnerId) return false;
    if (!NSB.systems || !NSB.systems.playoffs) return false;
    var P = NSB.systems.playoffs;
    var pid = state.player.teamId;
    var countryId = cup.countryId || getStateCountryId(state);
    var guard = 0;
    while (guard < 10 && cup && !cup.finished && !cup.winnerId) {
      guard++;
      if (cup.stageIndex === 2) refreshCupTier1Seeds(state, cup);
      var pm = P.getNextPlayerMatch(cup, pid);
      if (pm) {
        var opts = { competitionName: getCupTitle(cup, state) };
        var curDay = typeof state.season.currentDay === 'number' && isFinite(state.season.currentDay)
          ? state.season.currentDay
          : 0;
        if (typeof pm.day === 'number' && isFinite(pm.day) && pm.day > curDay) opts.day = pm.day;
        else opts.useScheduleSpecialDay = true;
        cup.alive = true;
        var pending = queueWorldSpecialMatch(state, 'cup', pm, opts);
        addCupMatchNews(state, cup, pending);
        return true;
      }
      cup.alive = P.isTeamAlive(cup, pid);
      P.advanceAiOnlyStage(cup, makePlayoffSimFn(state, countryId));
      syncCupLegacyAliases(cup);
      finalizeCupBracketMeta(state, cup);
    }
    return false;
  }

  function continueSeasonEndAfterCup(state) {
    if (!state || !state.season || !state.season._playoffsPendingAfterCup) return;
    var queued = ensurePyramidCupBeforePlayoffs(state);
    if (queued) {
      state.season._playoffsPendingAfterCup = true;
      state.season.finished = false;
      var activeLeague = state.season.leagues && state.season.leagues[String(state.player.divisionId)];
      if (activeLeague) activeLeague.finished = false;
      return;
    }
    state.season._playoffsPendingAfterCup = false;
    startActiveDivisionPlayoffs(state);
  }

  function advancePlayoffBracketToPlayerMatch(state, bracket, pid) {
    if (!bracket || !NSB.systems || !NSB.systems.playoffs) return;
    var P = NSB.systems.playoffs;
    var simFn = makePlayoffSimFn(state, bracket.countryId || getStateCountryId(state));
    var guard = 0;
    while (guard < 8 && !bracket.finished && P.isTeamAlive(bracket, pid) && !P.getNextPlayerMatch(bracket, pid)) {
      guard++;
      P.advanceAiOnlyStage(bracket, simFn);
    }
  }

  function compactResolvedPlayoffGames(bracket) {
    if (!bracket || !Array.isArray(bracket.stages)) return;
    for (var s = 0; s < bracket.stages.length; s++) {
      var list = bracket.stages[s];
      if (!Array.isArray(list)) continue;
      for (var i = 0; i < list.length; i++) {
        var series = list[i];
        if (series && Array.isArray(series.games) && series.games.length > 1) {
          series.games = [series.games[series.games.length - 1]];
        }
      }
    }
  }

  function finalizeAllWorldPlayoffs(state) {
    if (!state || !state.season || !state.season.leagues) return;
    if (!NSB.systems || !NSB.systems.playoffs) return;
    var P = NSB.systems.playoffs;
    var leagues = state.season.leagues;
    var rules = getScheduleRulesForState(state);
    var playStartDay = resolvePlayoffStartDay(rules);
    var keys = Object.keys(leagues);
    var teamCache = {};
    var activeKeyTop = String(state.player && state.player.divisionId);
    var i, key, league, div;

    // 1. Guarantee every division has completed its regular season standings
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      league = leagues[key];
      if (!league) continue;
      if (!league.divisionId) league.divisionId = key;
      div = getDivisionForState(state, league.divisionId);
      if (div) {
        league.divisionId = div.id;
        league.countryId = league.countryId || deriveCountryId(div);
        if (typeof league.tier !== 'number' || !isFinite(league.tier)) {
          league.tier = typeof div.tier === 'number' ? div.tier : getDivisionTier(div);
        }
      }
      if (!Array.isArray(league.clubIds) || !league.clubIds.length) {
        league.clubIds = div ? getWorldDivisionClubIds(state, div.id) : [];
      }
      if (league.legs !== 1 && league.legs !== 2) {
        league.legs = resolveDivisionLegs(div, rules, (league.clubIds || []).length);
      }
      if (typeof league.totalRounds !== 'number' || !isFinite(league.totalRounds) || league.totalRounds <= 0) {
        league.totalRounds = roundRobinTotalRounds((league.clubIds || []).length, league.legs);
      }
      league.round = Math.max(0, Math.min(league.totalRounds, Math.round(Number(league.round) || 0)));
      if (!Array.isArray(league.standings) || !league.standings.length) {
        var standingsClubs = div ? getClubsForWorldDivision(state, div) : [];
        league.standings = createEmptyStandings(standingsClubs);
      }
      if (league.round < league.totalRounds) {
        if (!Array.isArray(league.roundDays) || league.roundDays.length < league.totalRounds) {
          if (NSB.systems.calendar && typeof NSB.systems.calendar.generateWorldRoundDays === 'function' && league.totalRounds > 0) {
            league.roundDays = NSB.systems.calendar.generateWorldRoundDays(league.totalRounds, rules, league.seed);
          } else {
            league.roundDays = [];
          }
        }
        if (Array.isArray(league.roundDays) && league.roundDays.length >= league.totalRounds) {
          advanceLeagueToDay(state, league, league.roundDays[league.totalRounds - 1], teamCache);
        } else if (Array.isArray(league.fixtures) && league.fixtures.length) {
          advanceLeagueByAi(league, league.totalRounds);
        } else {
          materializeLeagueFixtures(league, state);
          if (Array.isArray(league.fixtures) && league.fixtures.length) advanceLeagueByAi(league, league.totalRounds);
        }
      }
      if (Array.isArray(league.standings)) sortStandings(league.standings);
    }

    // 2. Build and simulate every division's playoff bracket
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      league = leagues[key];
      if (!league) continue;
      div = getDivisionForState(state, league.divisionId || key);
      if (!div) continue;
      var tier = typeof league.tier === 'number' ? league.tier : getDivisionTier(div);
      if (!league.playoffs) {
        if (tier === 1) {
          league.playoffs = P.createChampionshipPlayoff(div, league.standings, rules, playStartDay);
        } else {
          league.playoffs = P.createPromotionPlayoff(div, league.standings, rules, playStartDay);
        }
      }
      if (league.playoffs && !league.playoffs.finished) {
        var countryId = league.countryId || deriveCountryId(div);
        P.simulateBracketComplete(league.playoffs, makePlayoffSimFn(state, countryId));
      }
      var compactCountryId = league.countryId || deriveCountryId(div);
      if (key !== activeKeyTop && String(compactCountryId) !== String(getStateCountryId(state))) {
        compactResolvedPlayoffGames(league.playoffs);
      }
      var regDone = league.totalRounds > 0 && league.round >= league.totalRounds;
      league.finished = regDone && Boolean(league.playoffs && league.playoffs.finished);
    }

    // 3. Complete the active division's domestic cup if still open (season-end safety net)
    var cup = state.season.cup;
    if (cup && !cup.finished && !cup.winnerId) {
      completeCupBracketWithAI(state, cup);
    } else if (cup) {
      finalizeCupBracketMeta(state, cup);
    }

    var activeKey = String(state.player && state.player.divisionId);
    var activeLeague = leagues[activeKey];
    if (activeLeague && activeLeague.playoffs && activeLeague.playoffs.finished) {
      activeLeague.finished = true;
      state.season.fixtures = activeLeague.fixtures;
      state.season.standings = activeLeague.standings;
      state.season.topScorers = activeLeague.topScorers;
      state.season.round = activeLeague.round;
      state.season.finished = true;
      state.season.playoffs = activeLeague.playoffs;
    }
  }

  function startActiveDivisionPlayoffs(state) {
    if (!state || !state.season) return;
    var activeLeague = (state.season.leagues && state.season.leagues[String(state.player.divisionId)]) || null;
    if (!activeLeague) activeLeague = ensureWorldLeagues(state);
    if (!activeLeague) return;

    // 1. Resolve / play any remaining Pyramid Cup stage before the Playoffs begin
    if (ensurePyramidCupBeforePlayoffs(state)) {
      state.season._playoffsPendingAfterCup = true;
      state.season.finished = false;
      state.season.phase = 'regular';
      activeLeague.finished = false;
      return;
    }
    state.season._playoffsPendingAfterCup = false;

    // 2. Build the active division's Playoff bracket
    var div = getDivisionForState(state, activeLeague.divisionId || state.player.divisionId);
    var rules = getScheduleRulesForState(state);
    var playStartDay = resolvePlayoffStartDay(rules);
    var bracket = activeLeague.playoffs;
    if (!bracket) {
      if (!div) {
        finalizeAllWorldPlayoffs(state);
        state.season.pendingSpecialMatch = null;
        activeLeague.finished = true;
        completeWorldSeasonAfterPlayoffs(state);
        return;
      }
      sortStandings(activeLeague.standings);
      if (getDivisionTier(div) === 1) {
        bracket = NSB.systems.playoffs.createChampionshipPlayoff(div, activeLeague.standings, rules, playStartDay);
      } else {
        bracket = NSB.systems.playoffs.createPromotionPlayoff(div, activeLeague.standings, rules, playStartDay);
      }
      activeLeague.playoffs = bracket;
    }
    state.season.playoffs = bracket;

    // 3. Advance AI-only byes (e.g. Top-6 play-in bye) until the player's match is ready
    var pid = state.player.teamId;
    advancePlayoffBracketToPlayerMatch(state, bracket, pid);

    if (bracket && !bracket.finished && NSB.systems.playoffs.isTeamAlive(bracket, pid)) {
      var next = NSB.systems.playoffs.getNextPlayerMatch(bracket, pid);
      if (next) {
        state.season.phase = 'playoffs';
        state.season.finished = false;
        activeLeague.finished = false;
        var nextDay = (typeof next.day === 'number' && isFinite(next.day)) ? next.day : playStartDay;
        var pending = queueWorldSpecialMatch(state, 'playoffs', next, {
          day: nextDay,
          phase: 'playoffs',
          competitionName: bracket.title || 'Playoffs'
        });
        addPlayoffMatchNews(state, pending, bracket);
        return;
      }
    }

    // 4. Player missed the Playoffs (or direct promotion) -> finalize all 27 divisions
    finalizeAllWorldPlayoffs(state);
    state.season.pendingSpecialMatch = null;
    activeLeague.finished = true;
    state.season.playoffs = activeLeague.playoffs;
    completeWorldSeasonAfterPlayoffs(state);
  }

  function awardWorldCupTrophy(state, cup) {
    if (!cup || !state || !state.player || cup.championId !== state.player.teamId) return;
    if (cup.playerWonCup) return;
    cup.playerWonCup = true;
    state.player.careerStats = state.player.careerStats || {};
    state.player.careerStats.trophies = (state.player.careerStats.trophies || 0) + 1;
    state.player.careerStats.cupTrophies = (state.player.careerStats.cupTrophies || 0) + 1;
    state.player.trophyHistory = state.player.trophyHistory || [];
    state.player.trophyHistory.unshift({
      season: state.season.number,
      title: '🏆 ' + getCupTitle(cup, state),
      teamId: state.player.teamId
    });
    if (NSB.core && typeof NSB.core.addNews === 'function') {
      NSB.core.addNews(state, '🏆', 'CAMPEÃO DA ' + getCupTitle(cup, state).toUpperCase() + '!! Época ' + state.season.number + '!');
    }
  }

  function awardWorldPlayoffTrophy(state, activeLeague, bracket) {
    if (!bracket || !state || !state.player || bracket.championId !== state.player.teamId) return;
    if (bracket._playerTrophyAwarded || state.season._worldPlayoffTrophyAwarded) return;
    bracket._playerTrophyAwarded = true;
    state.season._worldPlayoffTrophyAwarded = true;
    var div = getDivisionForState(state, (activeLeague && activeLeague.divisionId) || state.player.divisionId);
    var divName = (div && div.name) || (activeLeague && activeLeague.title) || 'Liga';
    var tier = div ? getDivisionTier(div) : 1;
    var title = '🏆 ' + divName + (tier > 1 ? ' · Playoffs' : '');
    state.player.careerStats = state.player.careerStats || {};
    state.player.careerStats.trophies = (state.player.careerStats.trophies || 0) + 1;
    state.player.trophyHistory = state.player.trophyHistory || [];
    state.player.trophyHistory.unshift({
      season: state.season.number,
      title: title,
      teamId: state.player.teamId
    });
    if (NSB.core && typeof NSB.core.addNews === 'function') {
      NSB.core.addNews(state, '🏆', 'CAMPEÃO' + (tier > 1 ? ' DOS PLAYOFFS' : '') + '! ' + divName + ' — Época ' + state.season.number + '!');
    }
  }

  function recordWorldSpecialMatchResult(state, fixture, homeScore, awayScore, won) {
    var playedDay = resolveWorldSpecialPlayedDay(state, fixture);
    clearOverlapPendingEvent(state);
    state.season.pendingSpecialMatch = null;
    state.player.trainedThisRound = false;
    state.player.interactedThisRound = false;
    state.player.restedThisRound = false;

    var pid = state.player.teamId;
    var roundLog = [{
      homeId: fixture.homeId,
      awayId: fixture.awayId,
      homeScore: homeScore,
      awayScore: awayScore,
      isPlayerMatch: true
    }];
    var comp = fixture && fixture.competition;
    var europe = NSB.systems && NSB.systems.europe;
    var simFnEurope = makeWorldEuropeSimFn(state);

    if (isEuroComp(comp)) {
      if (europe && typeof europe.recordPlayerEuroResult === 'function') {
        europe.recordPlayerEuroResult(state, fixture, homeScore, awayScore, simFnEurope);
      }
      if (europe && typeof europe.advanceEuropeToDay === 'function') {
        try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE1) { /* ignore */ }
      }
      ensureWorldNextSpecialQueued(state);
      return roundLog;
    }

    if (isFibaWindowComp(comp)) {
      if (europe && typeof europe.recordPlayerFibaWindowResult === 'function') {
        europe.recordPlayerFibaWindowResult(state, fixture, homeScore, awayScore);
      }
      if (europe && typeof europe.advanceEuropeToDay === 'function') {
        try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE2) { /* ignore */ }
      }
      ensureWorldNextSpecialQueued(state);
      return roundLog;
    }

    if (isSummerFibaComp(comp)) {
      if (europe && typeof europe.recordPlayerSummerResult === 'function') {
        europe.recordPlayerSummerResult(state, fixture, homeScore, awayScore, simFnEurope);
      }
      if (europe && typeof europe.advanceEuropeToDay === 'function') {
        try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE3) { /* ignore */ }
      }
      var nextSummer = (europe && typeof europe.getNextPlayerSummerMatch === 'function')
        ? europe.getNextPlayerSummerMatch(state)
        : null;
      if (nextSummer) {
        state.season.phase = 'intl_summer';
        state.season.finished = false;
        queueWorldSpecialMatch(state, nextSummer.competition || comp, nextSummer, {
          day: nextSummer.day,
          phase: 'intl_summer'
        });
      } else {
        if (europe && typeof europe.finalizeAllEurope === 'function') {
          try { europe.finalizeAllEurope(state, simFnEurope); } catch (eE3b) { /* ignore */ }
        }
        compactSummerTournamentForSave(state);
        compactEuropeForSeasonEnd(state);
        state.season.pendingSpecialMatch = null;
        state.season.phase = 'offseason';
        state.season.finished = true;
      }
      return roundLog;
    }

    var P = NSB.systems.playoffs;
    if (!P) return roundLog;

    if (comp === 'cup') {
      var cup = state.season.cup;
      if (!cup && state.season.domesticCups) {
        var cupCountry = getStateCountryId(state);
        cup = state.season.domesticCups[cupCountry] || null;
      }
      if (cup && cup.pyramidCup) {
        var cupCountryId = cup.countryId || getStateCountryId(state);
        var cupSimFn = makePlayoffSimFn(state, cupCountryId);
        P.advanceStageWithPlayerResult(cup, fixture, homeScore, awayScore, cupSimFn);
        syncCupLegacyAliases(cup);
        cup.alive = P.isTeamAlive(cup, pid);
        if (cup.finished) {
          finalizeCupBracketMeta(state, cup);
          if (cup.championId === pid) {
            awardWorldCupTrophy(state, cup);
          } else {
            cup.playerWonCup = false;
            if (fixture && (fixture.isFinal || fixture.stageIndex === 5) && NSB.core && typeof NSB.core.addNews === 'function') {
              NSB.core.addNews(state, '💔', 'Derrota na FINAL DA ' + getCupTitle(cup, state).toUpperCase() + '!');
            }
          }
        } else {
          var stageName = fixture && fixture.stageName ? fixture.stageName : ((cup.stageNames && cup.stageNames[cup.stageIndex]) || 'Taça');
          if (!won) {
            cup.alive = false;
            if (NSB.core && typeof NSB.core.addNews === 'function') {
              NSB.core.addNews(state, '💔', 'Eliminado da ' + getCupTitle(cup, state) + ' (' + stageName + ')!');
            }
          } else if (NSB.core && typeof NSB.core.addNews === 'function') {
            var nextStageName = (cup.stageNames && cup.stageNames[cup.stageIndex]) || stageName;
            NSB.core.addNews(state, '🔥', 'Apurado para ' + nextStageName + ' da ' + getCupTitle(cup, state) + '!');
          }
        }
        if (state.season._playoffsPendingAfterCup) continueSeasonEndAfterCup(state);
      }
      if (europe && typeof europe.advanceEuropeToDay === 'function') {
        try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE4) { /* ignore */ }
      }
      if (!state.season.pendingSpecialMatch && !state.season.finished) {
        ensureWorldNextSpecialQueued(state);
      }
      return roundLog;
    }

    if (comp === 'playoffs') {
      var activeLeague = (state.season.leagues && state.season.leagues[String(state.player.divisionId)]) || null;
      var bracket = activeLeague && activeLeague.playoffs;
      if (!bracket && state.season.playoffs) bracket = state.season.playoffs;
      if (!bracket && state.season.leagues) {
        var leagueKeys = Object.keys(state.season.leagues);
        for (var li = 0; li < leagueKeys.length; li++) {
          var lg = state.season.leagues[leagueKeys[li]];
          if (lg && lg.playoffs && (lg.playoffs === state.season.playoffs || String(lg.playoffs.divisionId) === String(fixture.bracketId))) {
            bracket = lg.playoffs;
            if (!activeLeague) activeLeague = lg;
            break;
          }
        }
      }
      if (bracket) {
        var pDiv = activeLeague ? getDivisionForState(state, activeLeague.divisionId || state.player.divisionId) : null;
        var pCountry = (pDiv && deriveCountryId(pDiv)) || bracket.countryId || getStateCountryId(state);
        var pSimFn = makePlayoffSimFn(state, pCountry);
        P.advanceStageWithPlayerResult(bracket, fixture, homeScore, awayScore, pSimFn);
        advancePlayoffBracketToPlayerMatch(state, bracket, pid);
        var stillAlive = P.isTeamAlive(bracket, pid);
        if (!bracket.finished && stillAlive) {
          var nextPlayoff = P.getNextPlayerMatch(bracket, pid);
          if (nextPlayoff) {
            state.season.phase = 'playoffs';
            state.season.finished = false;
            if (activeLeague) activeLeague.finished = false;
            if (europe && typeof europe.advanceEuropeToDay === 'function') {
              try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE5) { /* ignore */ }
            }
            var playoffDay = (typeof nextPlayoff.day === 'number' && isFinite(nextPlayoff.day))
              ? nextPlayoff.day
              : resolvePlayoffStartDay(getScheduleRulesForState(state));
            // Interleave continental/FIBA midweek matches strictly before the next playoff game
            if (queueNextChronologicalWorldSpecial(state, playoffDay - 1)) {
              return roundLog;
            }
            var pPending = queueWorldSpecialMatch(state, 'playoffs', nextPlayoff, {
              day: playoffDay,
              phase: 'playoffs',
              competitionName: bracket.title || 'Playoffs'
            });
            addPlayoffMatchNews(state, pPending, bracket);
            return roundLog;
          }
        }
        if (!bracket.finished) P.simulateBracketComplete(bracket, pSimFn);
        if (bracket.championId === pid) awardWorldPlayoffTrophy(state, activeLeague, bracket);
        finalizeAllWorldPlayoffs(state);
        if (europe && typeof europe.advanceEuropeToDay === 'function') {
          try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE6) { /* ignore */ }
        }
        state.season.pendingSpecialMatch = null;
        if (activeLeague) activeLeague.finished = true;
        if (state.season.leagues && state.season.leagues[String(state.player.divisionId)]) {
          state.season.leagues[String(state.player.divisionId)].finished = true;
        }
        completeWorldSeasonAfterPlayoffs(state);
      }
      return roundLog;
    }

    if (comp === 'supercup') {
      var scCountry = fixture && fixture.bracketId ? String(fixture.bracketId) : getStateCountryId(state);
      var sc = state.season.supercups && state.season.supercups[scCountry];
      if (!sc && state.season.supercups) {
        var scKeys = Object.keys(state.season.supercups);
        for (var si = 0; si < scKeys.length; si++) {
          var cand = state.season.supercups[scKeys[si]];
          if (cand && !cand.finished) { sc = cand; scCountry = scKeys[si]; break; }
        }
      }
      if (sc) {
        var scSimFn = makePlayoffSimFn(state, scCountry);
        P.advanceStageWithPlayerResult(sc, fixture, homeScore, awayScore, scSimFn);
        var scAlive = P.isTeamAlive(sc, pid);
        if (!sc.finished && scAlive) {
          var nextSc = P.getNextPlayerMatch(sc, pid);
          if (nextSc) {
            var scDay = (typeof nextSc.day === 'number' && isFinite(nextSc.day)) ? nextSc.day : 3;
            queueWorldSpecialMatch(state, 'supercup', nextSc, {
              day: scDay,
              phase: 'preseason',
              competitionName: 'Supertaça'
            });
            return roundLog;
          }
        }
        if (!sc.finished) P.simulateBracketComplete(sc, scSimFn);
        state.season.pendingSpecialMatch = null;
        state.season.phase = 'regular';
      }
      if (europe && typeof europe.advanceEuropeToDay === 'function') {
        try { europe.advanceEuropeToDay(state, playedDay, simFnEurope); } catch (eE7) { /* ignore */ }
      }
      if (!state.season.pendingSpecialMatch && !state.season.finished) {
        ensureWorldNextSpecialQueued(state);
      }
      return roundLog;
    }

    return roundLog;
  }

  function makeIdKey(id) {
    return '$' + String(id);
  }

  function setHiddenProp(obj, key, value) {
    if (!obj) return;
    try {
      Object.defineProperty(obj, key, {
        value: value,
        enumerable: false,
        writable: true,
        configurable: true
      });
    } catch (e) {
      obj[key] = value;
    }
  }

  function getBottomTeamIds(standings, spots, excludeSet) {
    var out = [];
    if (!Array.isArray(standings) || !(spots > 0)) return out;
    var start = Math.max(0, standings.length - spots);
    for (var i = start; i < standings.length; i++) {
      var row = standings[i];
      var id = row && (row.teamId !== undefined ? row.teamId : row.id);
      if (id === null || typeof id === 'undefined' || id === '') continue;
      if (excludeSet && excludeSet[makeIdKey(id)]) continue;
      out.push(id);
    }
    if (out.length < spots) {
      for (var j = start - 1; j >= 0 && out.length < spots; j--) {
        var row2 = standings[j];
        var id2 = row2 && (row2.teamId !== undefined ? row2.teamId : row2.id);
        if (id2 === null || typeof id2 === 'undefined' || id2 === '') continue;
        if (excludeSet && excludeSet[makeIdKey(id2)]) continue;
        out.unshift(id2);
      }
    }
    return out;
  }

  function getMovementForCountry(movements, countryId) {
    if (!movements || !countryId) return null;
    var cid = String(countryId);
    if (movements[cid] && movements[cid].countryId !== undefined) return movements[cid];
    if (movements.byCountry && movements.byCountry[cid]) return movements.byCountry[cid];
    if (movements.countries && movements.countries[cid]) return movements.countries[cid];
    if (Array.isArray(movements)) {
      for (var i = 0; i < movements.length; i++) {
        if (movements[i] && String(movements[i].countryId) === cid) return movements[i];
      }
    }
    return null;
  }

  function arrayContainsId(list, id) {
    if (!Array.isArray(list) || id === null || typeof id === 'undefined') return false;
    var target = String(id);
    for (var i = 0; i < list.length; i++) {
      if (list[i] !== null && typeof list[i] !== 'undefined' && String(list[i]) === target) return true;
    }
    return false;
  }

  function computeWorldSeasonMovements(state) {
    if (!state || !state.season) return null;
    if (state.season.movements) return state.season.movements;
    if (!state.season.leagues) ensureWorldLeagues(state);
    finalizeAllWorldPlayoffs(state);
    var leagues = state.season.leagues || {};
    var list = [];
    var byCountry = {};
    for (var ci = 0; ci < WORLD_COUNTRY_IDS.length; ci++) {
      var cid = WORLD_COUNTRY_IDS[ci];
      var country = getCountryData(cid);
      var t1Id = getCountryTierDivisionId(country, cid, 1);
      var t2Id = getCountryTierDivisionId(country, cid, 2);
      var t3Id = getCountryTierDivisionId(country, cid, 3);
      var t1 = leagues[String(t1Id)] || null;
      var t2 = leagues[String(t2Id)] || null;
      var t3 = leagues[String(t3Id)] || null;
      var div1 = t1Id ? getDivisionForState(state, t1Id) : null;
      var div2 = t2Id ? getDivisionForState(state, t2Id) : null;
      var div3 = t3Id ? getDivisionForState(state, t3Id) : null;
      if (t1 && Array.isArray(t1.standings)) sortStandings(t1.standings);
      if (t2 && Array.isArray(t2.standings)) sortStandings(t2.standings);
      if (t3 && Array.isArray(t3.standings)) sortStandings(t3.standings);
      var t1Releg = getBottomTeamIds(t1 && t1.standings, getRelegSpots(div1), null);
      var t2Promo = (t2 && t2.playoffs && Array.isArray(t2.playoffs.promotedIds))
        ? t2.playoffs.promotedIds.slice()
        : [];
      var t2PromoSet = {};
      for (var p = 0; p < t2Promo.length; p++) t2PromoSet[makeIdKey(t2Promo[p])] = true;
      var t2Releg = getBottomTeamIds(t2 && t2.standings, getRelegSpots(div2), t2PromoSet);
      var t3Promo = (t3 && t3.playoffs && Array.isArray(t3.playoffs.promotedIds))
        ? t3.playoffs.promotedIds.slice()
        : [];
      var championId = (t1 && t1.playoffs && t1.playoffs.championId !== undefined)
        ? t1.playoffs.championId
        : null;
      var cupBracket = state.season.domesticCups ? state.season.domesticCups[cid] : null;
      var scBracket = state.season.supercups ? state.season.supercups[cid] : null;
      var rec = {
        countryId: cid,
        championId: championId,
        t1Releg: t1Releg,
        t2Promo: t2Promo,
        t2Releg: t2Releg,
        t3Promo: t3Promo
      };
      setHiddenProp(rec, 'cupWinnerId', cupBracket && cupBracket.championId ? cupBracket.championId : null);
      setHiddenProp(rec, 'supercupWinnerId', scBracket && scBracket.championId ? scBracket.championId : null);
      list.push(rec);
      byCountry[cid] = rec;
    }
    var movements = list;
    setHiddenProp(movements, 'season', state.season.number);
    setHiddenProp(movements, 'byCountry', byCountry);
    setHiddenProp(movements, 'countries', byCountry);
    for (var k in byCountry) {
      if (Object.prototype.hasOwnProperty.call(byCountry, k)) setHiddenProp(movements, k, byCountry[k]);
    }
    state.season.movements = movements;
    state.season.movementsSeason = state.season.number;
    return movements;
  }

  function applyWorldPromotionRelegation(state, explicitSeason) {
    if (!state || !state.season) return null;
    var prevMovSeason = (typeof explicitSeason === 'number' && isFinite(explicitSeason))
      ? explicitSeason
      : ((typeof state.season.movementsSeason === 'number' && isFinite(state.season.movementsSeason))
        ? state.season.movementsSeason
        : state.season.number);
    var alreadyAppliedForSeason = (typeof state.season._movementsAppliedSeason === 'number' &&
      state.season._movementsAppliedSeason === prevMovSeason);
    var movements = computeWorldSeasonMovements(state);
    if (!movements) return null;
    if (movements._applied || alreadyAppliedForSeason) return movements;
    ensureClubDivisionMap(state);
    if (!state.world.clubDivisionMap || typeof state.world.clubDivisionMap !== 'object') {
      state.world.clubDivisionMap = {};
    }
    var map = state.world.clubDivisionMap;
    var promotedSet = {};
    var relegatedSet = {};
    var records = Array.isArray(movements) ? movements : [];
    if (!records.length && movements.byCountry) {
      for (var ci = 0; ci < WORLD_COUNTRY_IDS.length; ci++) {
        var recC = movements.byCountry[WORLD_COUNTRY_IDS[ci]];
        if (recC) records.push(recC);
      }
    }
    for (var r = 0; r < records.length; r++) {
      var rec = records[r];
      if (!rec) continue;
      var cid = rec.countryId;
      var country = getCountryData(cid);
      var t1Id = getCountryTierDivisionId(country, cid, 1);
      var t2Id = getCountryTierDivisionId(country, cid, 2);
      var t3Id = getCountryTierDivisionId(country, cid, 3);
      var j;
      if (Array.isArray(rec.t2Promo)) {
        for (j = 0; j < rec.t2Promo.length; j++) {
          map[rec.t2Promo[j]] = t1Id;
          promotedSet[makeIdKey(rec.t2Promo[j])] = true;
        }
      }
      if (Array.isArray(rec.t1Releg)) {
        for (j = 0; j < rec.t1Releg.length; j++) {
          map[rec.t1Releg[j]] = t2Id;
          relegatedSet[makeIdKey(rec.t1Releg[j])] = true;
        }
      }
      if (Array.isArray(rec.t3Promo)) {
        for (j = 0; j < rec.t3Promo.length; j++) {
          map[rec.t3Promo[j]] = t2Id;
          promotedSet[makeIdKey(rec.t3Promo[j])] = true;
        }
      }
      if (Array.isArray(rec.t2Releg)) {
        for (j = 0; j < rec.t2Releg.length; j++) {
          map[rec.t2Releg[j]] = t3Id;
          relegatedSet[makeIdKey(rec.t2Releg[j])] = true;
        }
      }
    }

    // Mild deterministic off-season OVR drift, clamped to [45, 93]
    if (!state.world.clubRatings || typeof state.world.clubRatings !== 'object') {
      state.world.clubRatings = {};
    }
    var ratings = state.world.clubRatings;
    var allIds = {};
    var mapKeys = Object.keys(map);
    for (var mi = 0; mi < mapKeys.length; mi++) allIds[mapKeys[mi]] = true;
    var ratingKeys = Object.keys(ratings);
    for (var ri = 0; ri < ratingKeys.length; ri++) allIds[ratingKeys[ri]] = true;
    var seasonForDrift = (typeof explicitSeason === 'number' && isFinite(explicitSeason))
      ? explicitSeason
      : ((typeof movements.season === 'number' && isFinite(movements.season))
        ? movements.season
        : prevMovSeason);
    var idsToDrift = Object.keys(allIds);
    for (var di = 0; di < idsToDrift.length; di++) {
      var clubId = idsToDrift[di];
      var base = null;
      if (typeof ratings[clubId] === 'number' && isFinite(ratings[clubId])) base = ratings[clubId];
      if (base === null) {
        var worldClub = null;
        if (NSB.data && typeof NSB.data.getWorldClub === 'function') {
          try { worldClub = NSB.data.getWorldClub(clubId); } catch (e) { worldClub = null; }
        }
        base = worldClub && typeof worldClub.rating === 'number' && isFinite(worldClub.rating)
          ? worldClub.rating
          : 65;
      }
      var key = makeIdKey(clubId);
      var delta;
      if (promotedSet[key]) {
        delta = 1 + (hashString(String(clubId) + ':promo:' + seasonForDrift) % 2);
      } else if (relegatedSet[key]) {
        delta = -(1 + (hashString(String(clubId) + ':releg:' + seasonForDrift) % 2));
      } else {
        var roll = hashString(String(clubId) + ':drift:' + seasonForDrift) % 4;
        delta = roll === 0 ? -2 : (roll === 1 ? -1 : (roll === 2 ? 1 : 2));
      }
      ratings[clubId] = Math.max(45, Math.min(93, Math.round(base + delta)));
    }

    // Append compact season summary to history (keeps Save v3 compact across 10+ seasons)
    if (!state.world.history || typeof state.world.history !== 'object') state.world.history = {};
    var hist = state.world.history;
    if (!Array.isArray(hist.championsBySeason)) hist.championsBySeason = [];
    var entry = {
      season: seasonForDrift,
      countries: {}
    };
    for (var er = 0; er < records.length; er++) {
      var mrec = records[er];
      if (!mrec) continue;
      var mcid = mrec.countryId;
      var cupW = mrec.cupWinnerId !== undefined ? mrec.cupWinnerId : null;
      var supW = mrec.supercupWinnerId !== undefined ? mrec.supercupWinnerId : null;
      if (!cupW && state.season.domesticCups && state.season.domesticCups[mcid]) {
        cupW = state.season.domesticCups[mcid].championId || null;
      }
      if (!supW && state.season.supercups && state.season.supercups[mcid]) {
        supW = state.season.supercups[mcid].championId || null;
      }
      entry.countries[mcid] = {
        championId: mrec.championId !== undefined ? mrec.championId : null,
        cupWinnerId: cupW,
        supercupWinnerId: supW
      };
    }
    hist.championsBySeason.push(entry);
    if (hist.lastSeasonSummary) delete hist.lastSeasonSummary;
    setHiddenProp(movements, '_applied', true);
    state.season._movementsAppliedSeason = seasonForDrift;
    return movements;
  }

  NSB.systems.league = {
    /**
     * Exposed for headless balance/simulation tooling (e.g., tools/simulate-match.js).
     * Uses only team ratings and never touches the DOM.
     */
    simulateAiMatch: simulateAiMatch,

    // Stage 2.2 exposed deterministic world helpers
    generateRoundRobin: generateRoundRobin,
    getRoundMatchesDeterministic: getRoundMatchesDeterministic,
    resolveDivisionLegs: resolveDivisionLegs,
    simulateBackgroundAiMatch: simulateBackgroundAiMatch,
    createWorldLeagueState: createWorldLeagueState,
    materializeLeagueFixtures: materializeLeagueFixtures,
    compactLeague: compactLeague,
    advanceLeagueToDay: advanceLeagueToDay,
    advanceWorldToDay: advanceWorldToDay,
    upgradeLegacySaveToWorld: upgradeLegacySaveToWorld,
    getDivisionTier: getDivisionTier,
    getAdjacentDivisionId: getAdjacentDivisionId,
    getPromoSpots: getPromoSpots,
    getRelegSpots: getRelegSpots,

    // Stage 2.3 world playoff/pyramid cup/supercup/movement helpers
    initWorldCup: initWorldCup,
    initWorldSupercup: initWorldSupercup,
    startActiveDivisionPlayoffs: startActiveDivisionPlayoffs,
    finalizeAllWorldPlayoffs: finalizeAllWorldPlayoffs,
    computeWorldSeasonMovements: computeWorldSeasonMovements,
    applyWorldPromotionRelegation: applyWorldPromotionRelegation,

    initCup: function (state) {
      if (isWorldSave(state)) {
        return initWorldCup(state);
      }

      // Pick 7 other clubs from all divisions for an exciting 8-team National Cup!
      var all = NSB.data.getAllClubTeams().map(function (x) { return x.team.id; });
      var poolLegacy = all.filter(function (id) { return id !== state.player.teamId; });
      // Shuffle pool
      for (var li = poolLegacy.length - 1; li > 0; li--) {
        var lj = Math.floor(Math.random() * (li + 1));
        var ltmp = poolLegacy[li]; poolLegacy[li] = poolLegacy[lj]; poolLegacy[lj] = ltmp;
      }
      var participantsLegacy = [state.player.teamId].concat(poolLegacy.slice(0, 7));
      state.season.cup = {
        stageIndex: 0, // 0=QF, 1=SF, 2=Final
        alive: true,
        winnerId: null,
        playerWonCup: false,
        stages: [
          [
            { homeId: participantsLegacy[0], awayId: participantsLegacy[1], played: false, homeScore: null, awayScore: null },
            { homeId: participantsLegacy[2], awayId: participantsLegacy[3], played: false, homeScore: null, awayScore: null },
            { homeId: participantsLegacy[4], awayId: participantsLegacy[5], played: false, homeScore: null, awayScore: null },
            { homeId: participantsLegacy[6], awayId: participantsLegacy[7], played: false, homeScore: null, awayScore: null }
          ]
        ]
      };
    },

    getLeagueState: function (state, divisionId) {
      if (!state || !state.season || !state.season.leagues) return null;
      var key = String(typeof divisionId !== 'undefined' ? divisionId : state.player.divisionId);
      return state.season.leagues[key] || null;
    },

    syncActiveLeagueView: function (state) {
      return syncActiveLeagueView(state);
    },

    /**
     * Ensures every configured division has a live league state in `state.season.leagues`.
     * Seamless migration for older saves AND for future updates that add new divisions/leagues.
     */
    ensureLeagues: function (state) {
      if (!state || !state.season) return null;
      if (isWorldSave(state)) {
        return ensureWorldLeagues(state);
      }
      var divs = getAllDivisions();
      var activeKey = String(state.player.divisionId);

      if (!state.season.leagues || typeof state.season.leagues !== 'object') {
        state.season.leagues = {};
        // Preserve existing single-league progress from legacy saves without resetting anything
        if (Array.isArray(state.season.fixtures) && state.season.fixtures.length && Array.isArray(state.season.standings) && state.season.standings.length) {
          var existingTotal = state.season.fixtures.length;
          var existingRound = NSB.core.clamp(Math.round(Number(state.season.round) || 0), 0, existingTotal);
          state.season.leagues[activeKey] = {
            divisionId: state.player.divisionId,
            round: existingRound,
            totalRounds: existingTotal,
            finished: Boolean(state.season.finished) || existingRound >= existingTotal,
            fixtures: state.season.fixtures,
            standings: state.season.standings,
            topScorers: Array.isArray(state.season.topScorers) ? state.season.topScorers : []
          };
        }
      }

      // Ensure active division exists first so we know the current season progress
      var activeLeague = state.season.leagues[activeKey];
      if (!activeLeague || !Array.isArray(activeLeague.fixtures) || !activeLeague.fixtures.length) {
        var activeDiv = NSB.data.getDivision(state.player.divisionId);
        activeLeague = createLeagueState(activeDiv, state.season.number, state.player.teamId, 0);
        state.season.leagues[activeKey] = activeLeague;
      }

      var refProgress = activeLeague.totalRounds > 0
        ? (activeLeague.round / activeLeague.totalRounds)
        : 0;

      // Initialize any missing division (migrated saves or newly added leagues) and catch it up to current progress
      for (var i = 0; i < divs.length; i++) {
        var div = divs[i];
        var key = String(div.id);
        var existing = state.season.leagues[key];
        if (!existing || !Array.isArray(existing.fixtures) || !existing.fixtures.length || !Array.isArray(existing.standings) || !existing.standings.length) {
          var created = createLeagueState(div, state.season.number, key === activeKey ? state.player.teamId : null, i);
          if (refProgress > 0 && key !== activeKey) {
            var targetRound = Math.min(created.totalRounds, Math.round(refProgress * created.totalRounds));
            advanceLeagueByAi(created, targetRound);
          }
          state.season.leagues[key] = created;
        } else {
          existing.divisionId = div.id;
          existing.totalRounds = existing.fixtures.length;
          existing.round = NSB.core.clamp(Math.round(Number(existing.round) || 0), 0, existing.totalRounds);
          existing.finished = existing.round >= existing.totalRounds;
          if (!Array.isArray(existing.topScorers)) existing.topScorers = [];
        }
      }

      return this.syncActiveLeagueView(state);
    },

    initSeason: function (state, divisionId) {
      var worldArg = typeof divisionId === 'string' &&
        divisionId.indexOf('-') !== -1 &&
        NSB.data && typeof NSB.data.getWorldDivision === 'function' &&
        !!NSB.data.getWorldDivision(divisionId);
      if (isWorldSave(state) || worldArg) {
        initWorldSeason(state, divisionId);
        return;
      }

      var activeDiv = NSB.data.getDivision(typeof divisionId !== 'undefined' ? divisionId : state.player.divisionId);
      state.player.divisionId = activeDiv.id;
      var divs = getAllDivisions();
      var leagues = {};

      for (var i = 0; i < divs.length; i++) {
        var div = divs[i];
        var isPlayerDiv = String(div.id) === String(activeDiv.id);
        leagues[String(div.id)] = createLeagueState(
          div,
          state.season.number,
          isPlayerDiv ? state.player.teamId : null,
          i
        );
      }

      state.season.leagues = leagues;
      state.season.pendingSpecialMatch = null;
      this.syncActiveLeagueView(state);

      this.initCup(state);
      if (NSB.systems.calendar) {
        NSB.systems.calendar.initSeasonCalendar(state);
      }
    },

    getPlayerNextFixture: function (state) {
      if (state.season.pendingSpecialMatch) {
        return state.season.pendingSpecialMatch;
      }
      if (state.season.finished || state.season.round >= state.season.fixtures.length) {
        return null;
      }
      var roundMatches = state.season.fixtures[state.season.round];
      var pid = state.player.teamId;
      for (var i = 0; i < roundMatches.length; i++) {
        var m = roundMatches[i];
        if (m.homeId === pid || m.awayId === pid) {
          var isHome = m.homeId === pid;
          return {
            competition: 'league',
            label: 'Jornada ' + (state.season.round + 1) + '/' + state.season.fixtures.length,
            roundIndex: state.season.round,
            matchIndex: i,
            homeId: m.homeId,
            awayId: m.awayId,
            isHome: isHome,
            opponentId: isHome ? m.awayId : m.homeId
          };
        }
      }
      return null;
    },

    getTeamRank: function (state, teamId) {
      var standings = state && state.season && Array.isArray(state.season.standings)
        ? state.season.standings
        : [];
      var idx = standings.findIndex(function (s) { return s.teamId === teamId; });
      return idx >= 0 ? idx + 1 : 1;
    },

    /**
     * Evaluates Match Importance (1★ to 5★), Load Management eligibility, and Rival Star Matchup.
     */
    getMatchImportance: function (state, fixture) {
      var world = isWorldSave(state);
      var comp = (fixture && fixture.competition) || 'league';
      var isIntlFixture = comp === 'intl' || comp === 'fiba_windows' || comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
      var myTeam = isIntlFixture
        ? ((world && NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getPlayerNationalTeam === 'function')
          ? NSB.systems.europe.getPlayerNationalTeam(state)
          : NSB.data.NATIONAL_TEAM)
        : getTeamForState(state, state.player.teamId);
      if (!myTeam) myTeam = getTeamForState(state, state.player.teamId);
      var oppTeam = getTeamForState(state, fixture.opponentId);
      var role = NSB.core.getSquadRole(state, myTeam);
      var level = 3;
      var label = 'Jogo de Liga';
      var reason = 'Jornada regular do campeonato.';

      if (comp === 'playoffs') {
        var playoffGame = fixture.gameNum || 1;
        var playoffStage = fixture.stageName || 'Playoffs';
        if (fixture.isFinal) {
          level = 5;
          label = 'FINAL DOS PLAYOFFS · JOGO ' + playoffGame;
          reason = 'Troféu em jogo! Rotação curta e intensidade máxima.';
        } else if (fixture.isElimination) {
          level = 5;
          label = 'PLAYOFFS · ELIMINAÇÃO';
          reason = 'Jogo a eliminar — sem margem para relaxar.';
        } else {
          level = 4;
          label = 'PLAYOFFS · ' + playoffStage;
          reason = 'Playoff ' + playoffStage + ' · Jogo ' + playoffGame + '.';
        }
      } else if (comp === 'supercup') {
        level = 5;
        label = 'SUPERTAÇA';
        reason = 'Troféu em jogo! Rotação curta e intensidade máxima.';
      } else if (comp === 'cup') {
        if (world) {
          var cupStageName = fixture.stageName ||
            (state.season && state.season.cup && state.season.cup.stageNames &&
              state.season.cup.stageNames[fixture.stageIndex]) || '';
          if (fixture.isFinal || fixture.stageIndex === 5) {
            level = 5;
            label = 'FINAL DA TAÇA';
            reason = 'Final do torneio! Troféu em jogo — intensidade máxima.';
          } else if (fixture.stageIndex >= 2) {
            level = 4;
            label = cupStageName ? String(cupStageName).toUpperCase() : 'TAÇA (ELIMINATÓRIA)';
            reason = 'Jogo a eliminar — sem margem para relaxar.';
          } else {
            level = 3;
            label = cupStageName ? String(cupStageName).toUpperCase() : 'TAÇA (FASE INICIAL)';
            reason = 'Eliminatória da Taça — oportunidade para rodar o plantel.';
          }
        } else if (fixture.stageIndex === 2) {
          level = 5;
          label = 'FINAL DA TAÇA';
          reason = 'Troféu em jogo! Rotação curta e intensidade máxima.';
        } else if (fixture.stageIndex === 1) {
          level = 4;
          label = 'MEIA-FINAL DA TAÇA';
          reason = 'Eliminatória decisiva a um passo da Final.';
        } else {
          level = 4;
          label = 'TAÇA (ELIMINATÓRIA)';
          reason = 'Jogo a eliminar — sem margem para relaxar.';
        }
      } else if (comp === 'euroleague') {
        if (isFixtureKnockout(fixture)) {
          level = 5;
          label = isFixtureFinal(fixture)
            ? 'FINAL FOUR · FINAL'
            : (isFixtureSemiOrFinal(fixture) ? 'FINAL FOUR · MEIA-FINAL' : 'EUROLEAGUE · ELIMINAÇÃO');
          reason = 'Fase a eliminar da EuroLeague — intensidade máxima!';
        } else {
          level = 4;
          label = fixture && fixture.stageName ? String(fixture.stageName).toUpperCase() : 'EUROLEAGUE · LIGA REGULAR';
          reason = 'Liga Regular da EuroLeague — jogo de alto nível continental.';
        }
      } else if (comp === 'eurocup' || comp === 'fiba_bcl') {
        var euroClubCompLabel = comp === 'eurocup' ? 'EUROCUP' : 'FIBA BCL';
        if (isFixtureSemiOrFinal(fixture) || (fixture && fixture.isElimination)) {
          level = 5;
          label = euroClubCompLabel + (fixture && fixture.stageName ? ' · ' + String(fixture.stageName).toUpperCase() : ' · ELIMINAÇÃO');
          reason = 'Jogo decisivo na ' + euroClubCompLabel + ' — sem margem para relaxar.';
        } else {
          level = 4;
          label = euroClubCompLabel + (fixture && fixture.stageName ? ' · ' + String(fixture.stageName).toUpperCase() : '');
          reason = 'Fase de grupos/eliminatórias da ' + euroClubCompLabel + '.';
        }
      } else if (comp === 'fiba_europe_cup') {
        if (isFixtureFinal(fixture)) {
          level = 5;
          label = 'FIBA EUROPE CUP · FINAL';
          reason = 'Final do FIBA Europe Cup — troféu em jogo!';
        } else if (isFixtureKnockout(fixture) || isFixtureSemiOrFinal(fixture)) {
          level = 4;
          label = 'FIBA EUROPE CUP · ' + (fixture && fixture.stageName ? String(fixture.stageName).toUpperCase() : 'ELIMINATÓRIA');
          reason = 'Fase a eliminar do FIBA Europe Cup.';
        } else {
          level = 3;
          label = 'FIBA EUROPE CUP · GRUPOS';
          reason = 'Fase de grupos do FIBA Europe Cup.';
        }
      } else if (isSummerFibaComp(comp)) {
        var summerCompLabel = comp === 'fiba_eurobasket' ? 'EUROBASKET' : (comp === 'fiba_world_cup' ? 'MUNDIAL' : 'JOGOS OLÍMPICOS');
        if (isFixtureKnockout(fixture) || isFixtureFinal(fixture)) {
          level = 5;
          label = summerCompLabel + (fixture && fixture.stageName ? ' · ' + String(fixture.stageName).toUpperCase() : ' · ELIMINAÇÃO');
          reason = 'Jogo a eliminar / medalha no ' + summerCompLabel + ' — intensidade máxima!';
        } else {
          level = 4;
          label = summerCompLabel + ' · GRUPOS';
          reason = 'Fase de grupos do ' + summerCompLabel + '.';
        }
      } else if (comp === 'fiba_windows') {
        level = 4;
        label = 'JANELA FIBA · SELEÇÃO';
        reason = 'Compromisso internacional da Seleção na janela FIBA.';
      } else if (comp === 'intl') {
        level = oppTeam.rating >= 83 ? 5 : 4;
        label = level === 5 ? 'CLÁSSICO INTERNACIONAL' : 'JOGO DE SELEÇÃO';
        reason = 'A representar Portugal contra ' + oppTeam.name + ' (OVR ' + oppTeam.rating + ').';
      } else {
        var myRank = this.getTeamRank(state, state.player.teamId);
        var oppRank = this.getTeamRank(state, fixture.opponentId);
        var totalRounds = (state.season.fixtures && state.season.fixtures.length) || 14;
        var roundNum = state.season.round + 1;
        var isLateSeason = roundNum >= totalRounds - 3;
        var ratingDiff = myTeam.rating - oppTeam.rating;
        var totalTeams = (state.season.standings && state.season.standings.length) || 8;
        var curDivForImp = getDivisionForState(state, state.player.divisionId);
        var relegSpotsImp = curDivForImp ? getRelegSpots(curDivForImp) : 2;
        var dangerRank = Math.max(4, totalTeams - Math.max(relegSpotsImp, 2));
        var weakRank = Math.max(4, Math.ceil(totalTeams * 0.7));
        var midLowRank = Math.max(4, Math.ceil(totalTeams * 0.55));
        var topSpot = totalTeams >= 12 ? 3 : 2;

        if ((myRank <= topSpot && oppRank <= topSpot && roundNum >= Math.min(6, Math.ceil(totalRounds * 0.4))) ||
            (isLateSeason && Math.abs(myRank - oppRank) <= 1 && (myRank <= 3 || myRank >= dangerRank))) {
          level = 5;
          label = myRank <= 3 ? 'DUELO PELO TÍTULO' : 'FINAL PELA MANUTENÇÃO';
          reason = myRank <= 3
            ? 'Confronto direto no topo (' + myRank + '.º vs ' + oppRank + '.º)!'
            : 'Jogo dramático na luta pela tabela (' + myRank + '.º vs ' + oppRank + '.º)!';
        } else if ((myRank <= 3 && oppRank <= 3) || (isLateSeason && (myRank <= 3 || myRank >= dangerRank)) || oppTeam.rating >= myTeam.rating + 4) {
          level = 4;
          label = 'JOGO GRANDE';
          reason = oppTeam.rating >= myTeam.rating + 4
            ? 'Teste exigente frente a um adversário mais forte (OVR ' + oppTeam.rating + ').'
            : 'Confronto importante na tabela (' + myRank + '.º vs ' + oppRank + '.º).';
        } else if ((ratingDiff >= 4 && oppRank >= weakRank) || (myRank <= 2 && oppRank >= weakRank && !isLateSeason)) {
          level = 1;
          label = 'JOGO ACESSÍVEL';
          reason = 'Favoritismo claro frente ao ' + oppRank + '.º classificado — ideal para gerir esforço ou rodar o banco.';
        } else if (ratingDiff >= 2 && oppRank >= midLowRank && !isLateSeason) {
          level = 2;
          label = 'BAIXA PRESSÃO';
          reason = 'Jogo controlado no calendário — oportunidade para poupar pernas.';
        } else {
          level = 3;
          label = 'LIGA REGULAR';
          reason = 'Duelo equilibrado na Jornada ' + roundNum + ' (' + myRank + '.º vs ' + oppRank + '.º).';
        }
      }

      var isHighStatus = role.id === 'star' || role.id === 'franchise' || (role.id === 'starter' && state.player.energy < 68);
      var schedInfo = NSB.systems.calendar ? NSB.systems.calendar.getScheduleInfo(state) : null;
      var tightTurnaround = Boolean(schedInfo && typeof schedInfo.afterRestDays === 'number' && schedInfo.afterRestDays <= 1);
      var tiredLoad = (state.player.fatigueLoad || 0) >= 35 || state.player.energy < 68 || tightTurnaround;
      var loadMgmtEligible = isHighStatus && (level <= 2 || (level === 3 && tiredLoad));
      var loadMgmtReason = level <= 2
        ? 'Jogo acessível: o mister sugere limitar os teus minutos (~' + Math.max(18, role.targetMinutes - 10) + ' min) para poupar energia.'
        : (tightTurnaround
          ? 'Semana apertada (próx. jogo em ' + (schedInfo.afterRestDays + 1) + 'd): gestão de minutos recomendada!'
          : 'Carga física elevada (' + Math.round(state.player.energy) + '% energia · ' + Math.round(state.player.fatigueLoad || 0) + ' carga): gestão recomendada.');

      // Generate deterministic Rival Star Matchup for medium/big games
      var seed = (oppTeam.id.charCodeAt(0) + oppTeam.id.charCodeAt(oppTeam.id.length - 1) + state.season.number * 7) % RIVAL_NAMES.length;
      var rivalStarOvr = NSB.core.clamp(oppTeam.rating + (level >= 4 ? 5 : 3), 50, 94);
      var rivalStar = {
        name: RIVAL_NAMES[seed],
        ovr: rivalStarOvr,
        position: state.player.position
      };

      var starsText = '';
      for (var s = 0; s < 5; s++) starsText += s < level ? '★' : '☆';

      return {
        level: level,
        starsText: starsText,
        label: label,
        reason: reason,
        loadMgmtEligible: loadMgmtEligible,
        loadMgmtReason: loadMgmtReason,
        blowoutMargin: level >= 4 ? 22 : (level <= 2 ? 15 : 18),
        rivalStar: rivalStar
      };
    },

    simulateCupStageAi: function (state) {
      var cup = state.season && state.season.cup;
      if (!cup || cup.winnerId || !cup.stages) return;
      var stageMatches = cup.stages[cup.stageIndex];
      if (!stageMatches || !stageMatches.length) return;

      var winners = [];
      stageMatches.forEach(function (m) {
        if (!m.played) {
          var hT = getTeamForState(state, m.homeId);
          var aT = getTeamForState(state, m.awayId);
          var sim = simulateAiMatch(hT, aT);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
        }
        winners.push(m.homeScore >= m.awayScore ? m.homeId : m.awayId);
      });

      if (cup.stageIndex === 2) {
        cup.alive = false;
        cup.winnerId = winners[0] || null;
      } else {
        var nextStage = [];
        for (var i = 0; i < winners.length; i += 2) {
          nextStage.push({
            homeId: winners[i],
            awayId: winners[i + 1],
            played: false, homeScore: null, awayScore: null
          });
        }
        cup.stageIndex += 1;
        cup.stages.push(nextStage);
      }
    },

    ensureEuroOverlapDilemmaHook: ensureEuroOverlapDilemmaHook,

    syncCupAfterTransfer: function (state, oldTeamId, newTeamId) {
      var cup = state.season && state.season.cup;
      var pending = state.season && state.season.pendingSpecialMatch;
      var isPendingCup = Boolean(pending && pending.competition === 'cup');

      // World v3 uses 6-stage playoffsystem pyramid cup brackets (series.finished, not m.played)
      if (isWorldSave(state) && cup && cup.pyramidCup) {
        var P = NSB.systems && NSB.systems.playoffs;
        var newCountry = getStateCountryId(state);
        var switchedCup = null;
        if (state.season.domesticCups && Object.prototype.hasOwnProperty.call(state.season.domesticCups, newCountry)) {
          switchedCup = state.season.domesticCups[newCountry];
        }
        if (switchedCup && switchedCup !== cup) {
          if (isPendingCup && !cup.finished && P && typeof P.advanceAiOnlyStage === 'function') {
            P.advanceAiOnlyStage(cup, makePlayoffSimFn(state, cup.countryId || newCountry));
            syncCupLegacyAliases(cup);
            finalizeCupBracketMeta(state, cup);
          }
          cup = switchedCup;
          state.season.cup = cup;
          if (isPendingCup) {
            state.season.pendingSpecialMatch = null;
            isPendingCup = false;
          }
        }
        if (!cup || cup.finished || cup.winnerId || !P) {
          if (isPendingCup) state.season.pendingSpecialMatch = null;
          return;
        }
        var nextCupMatch = typeof P.getNextPlayerMatch === 'function' ? P.getNextPlayerMatch(cup, newTeamId) : null;
        if (nextCupMatch) {
          cup.alive = true;
          if (isPendingCup) {
            queueWorldSpecialMatch(state, 'cup', nextCupMatch, {
              useScheduleSpecialDay: true,
              competitionName: getCupTitle(cup, state)
            });
          }
        } else {
          cup.alive = typeof P.isTeamAlive === 'function' ? P.isTeamAlive(cup, newTeamId) : false;
          if (isPendingCup) {
            state.season.pendingSpecialMatch = null;
            if (typeof P.advanceAiOnlyStage === 'function') {
              P.advanceAiOnlyStage(cup, makePlayoffSimFn(state, cup.countryId || newCountry));
              syncCupLegacyAliases(cup);
              finalizeCupBracketMeta(state, cup);
            }
            NSB.core.addNews(state, '🏆', 'Nota da Taça: o teu novo clube não está em prova nesta eliminatória da Taça Nacional.');
          }
        }
        return;
      }

      if (!cup || cup.winnerId || !cup.stages) {
        if (isPendingCup) state.season.pendingSpecialMatch = null;
        return;
      }

      var stageMatches = cup.stages[cup.stageIndex];
      var myCupMatch = stageMatches && stageMatches.find(function (m) {
        return !m.played && (m.homeId === newTeamId || m.awayId === newTeamId);
      });

      if (myCupMatch) {
        cup.alive = true;
        if (isPendingCup) {
          var isHome = myCupMatch.homeId === newTeamId;
          state.season.pendingSpecialMatch = {
            competition: 'cup',
            stageIndex: cup.stageIndex,
            label: '🏆 Taça Nacional · ' + CUP_STAGE_NAMES[cup.stageIndex],
            homeId: myCupMatch.homeId,
            awayId: myCupMatch.awayId,
            isHome: isHome,
            opponentId: isHome ? myCupMatch.awayId : myCupMatch.homeId
          };
        }
      } else {
        cup.alive = false;
        if (isPendingCup) {
          state.season.pendingSpecialMatch = null;
          // Resolve the pending Cup stage for AI clubs so the Cup bracket stays up to date
          this.simulateCupStageAi(state);
          NSB.core.addNews(state, '🏆', 'Nota da Taça: o teu novo clube não está em prova nesta eliminatória da Taça Nacional.');
        }
      }
    },

    maybeQueueSpecialMatch: function (state) {
      if (state.season.finished || state.season.pendingSpecialMatch) return;
      if (isWorldSave(state)) {
        maybeQueueWorldSpecialMatch(state);
        return;
      }
      var roundDone = state.season.round; // 1..N
      var cup = state.season.cup;

      // Trigger Taça Nacional rounds after League Rounds 3, 7, and 11
      var cupSchedule = { 3: 0, 7: 1, 11: 2 };
      var intlRounds = [5, 10];

      if (cup && !cup.winnerId && typeof cupSchedule[roundDone] === 'number' && cup.stageIndex === cupSchedule[roundDone]) {
        var stageMatches = cup.stages[cup.stageIndex];
        var myCupMatch = stageMatches && stageMatches.find(function (m) {
          return !m.played && (m.homeId === state.player.teamId || m.awayId === state.player.teamId);
        });
        if (myCupMatch) {
          cup.alive = true;
          var isHome = myCupMatch.homeId === state.player.teamId;
          state.season.pendingSpecialMatch = {
            competition: 'cup',
            stageIndex: cup.stageIndex,
            label: '🏆 Taça Nacional · ' + CUP_STAGE_NAMES[cup.stageIndex],
            homeId: myCupMatch.homeId,
            awayId: myCupMatch.awayId,
            isHome: isHome,
            opponentId: isHome ? myCupMatch.awayId : myCupMatch.homeId
          };
          var opp = getTeamForState(state, state.season.pendingSpecialMatch.opponentId);
          if (NSB.systems.calendar) {
            NSB.systems.calendar.scheduleSpecialMatchDay(state, 'cup');
          }
          NSB.core.addNews(state, '🏆', 'Sorteio da Taça Nacional (' + CUP_STAGE_NAMES[cup.stageIndex] + '): defrontas o ' + opp.name + '!');
          return;
        } else {
          // Player's club is not in this Cup stage: advance the Cup bracket via AI
          cup.alive = false;
          this.simulateCupStageAi(state);
        }
      }

      // Trigger Seleção Nacional call-up after Rounds 5 and 10 if star rating >= 2.4★
      var stars = NSB.core.getStarRating(state);
      if ((roundDone === intlRounds[0] || roundDone === intlRounds[1]) && stars >= 2.4) {
        var opps = NSB.data.INTERNATIONAL_OPPONENTS;
        var oppNat = opps[Math.floor(Math.random() * opps.length)];
        var isHomeNat = Math.random() > 0.45;
        var ntFlagL = getCountryEmoji(getStateCountryId(state));
        state.season.pendingSpecialMatch = {
          competition: 'intl',
          label: ntFlagL + ' Seleção Nacional · Jogo Internacional',
          homeId: isHomeNat ? NSB.data.NATIONAL_TEAM.id : oppNat.id,
          awayId: isHomeNat ? oppNat.id : NSB.data.NATIONAL_TEAM.id,
          isHome: isHomeNat,
          opponentId: oppNat.id
        };
        if (NSB.systems.calendar) {
          NSB.systems.calendar.scheduleSpecialMatchDay(state, 'intl');
        }
        NSB.core.addNews(state, ntFlagL, 'CONVOCATÓRIA! Foste chamado à Seleção Nacional para defrontar ' + oppNat.name + '!');
      }
    },

    recordSpecialMatchResult: function (state, fixture, homeScore, awayScore, won) {
      if (isWorldSave(state)) {
        return recordWorldSpecialMatchResult(state, fixture, homeScore, awayScore, won);
      }
      state.season.pendingSpecialMatch = null;
      state.player.trainedThisRound = false;
      state.player.interactedThisRound = false;
      state.player.restedThisRound = false;

      var roundLog = [{
        homeId: fixture.homeId,
        awayId: fixture.awayId,
        homeScore: homeScore,
        awayScore: awayScore,
        isPlayerMatch: true
      }];

      if (fixture.competition === 'cup' && state.season.cup) {
        var cup = state.season.cup;
        var stageMatches = cup.stages[cup.stageIndex];
        var winners = [];

        stageMatches.forEach(function (m) {
          if (m.homeId === fixture.homeId && m.awayId === fixture.awayId) {
            m.homeScore = homeScore;
            m.awayScore = awayScore;
            m.played = true;
          } else {
            var hT = getTeamForState(state, m.homeId);
            var aT = getTeamForState(state, m.awayId);
            var sim = simulateAiMatch(hT, aT);
            m.homeScore = sim.homeScore;
            m.awayScore = sim.awayScore;
            m.played = true;
            roundLog.push({
              homeId: m.homeId, awayId: m.awayId,
              homeScore: m.homeScore, awayScore: m.awayScore,
              isPlayerMatch: false
            });
          }
          winners.push(m.homeScore >= m.awayScore ? m.homeId : m.awayId);
        });

        if (cup.stageIndex === 2) {
          cup.alive = false;
          cup.winnerId = winners[0] || null;
          if (won) {
            // WON THE NATIONAL CUP!!
            cup.playerWonCup = true;
            state.player.careerStats.trophies += 1;
            state.player.careerStats.cupTrophies += 1;
            state.player.trophyHistory.unshift({
              season: state.season.number,
              title: '🏆 Taça Nacional',
              teamId: state.player.teamId
            });
            NSB.core.addNews(state, '🏆', 'CAMPEÃO DA TAÇA NACIONAL!! Ergueste o troféu na Época ' + state.season.number + '!');
          } else {
            NSB.core.addNews(state, '💔', 'Derrota na FINAL DA TAÇA Nacional!');
          }
        } else {
          // Always build the next knockout stage so the Cup continues even if the player is knocked out
          var nextStage = [];
          for (var i = 0; i < winners.length; i += 2) {
            nextStage.push({
              homeId: winners[i],
              awayId: winners[i + 1],
              played: false, homeScore: null, awayScore: null
            });
          }
          var finishedStageName = CUP_STAGE_NAMES[cup.stageIndex];
          cup.stageIndex += 1;
          cup.stages.push(nextStage);

          if (!won) {
            cup.alive = false;
            NSB.core.addNews(state, '💔', 'Eliminado da Taça Nacional nos ' + finishedStageName + '!');
          } else {
            NSB.core.addNews(state, '🔥', 'Apurado para as ' + CUP_STAGE_NAMES[cup.stageIndex] + ' da Taça Nacional!');
          }
        }
      }

      return roundLog;
    },

    recordRoundResults: function (state, playerFixture, playerHomeScore, playerAwayScore) {
      if (isWorldSave(state)) {
        return recordWorldRoundResults(state, playerFixture, playerHomeScore, playerAwayScore);
      }

      var activeLeague = this.ensureLeagues(state);
      var roundMatches = activeLeague.fixtures[activeLeague.round];
      var standingsMap = buildStandingsMap(activeLeague.standings);
      var roundLog = [];

      roundMatches.forEach(function (m) {
        if (m.homeId === playerFixture.homeId && m.awayId === playerFixture.awayId) {
          m.homeScore = playerHomeScore;
          m.awayScore = playerAwayScore;
          m.played = true;
        } else {
          var hTeam = NSB.data.getTeamById(m.homeId);
          var aTeam = NSB.data.getTeamById(m.awayId);
          var sim = simulateAiMatch(hTeam, aTeam);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
        }
        applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
        roundLog.push({
          homeId: m.homeId,
          awayId: m.awayId,
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          isPlayerMatch: m.homeId === state.player.teamId || m.awayId === state.player.teamId
        });
      });

      sortStandings(activeLeague.standings);

      activeLeague.topScorers.forEach(function (sc) {
        sc.games += 1;
        sc.points += Math.max(4, Math.round(sc.skillBias + (Math.random() * 10 - 5)));
      });

      activeLeague.round += 1;
      activeLeague.finished = activeLeague.round >= activeLeague.totalRounds;
      this.syncActiveLeagueView(state);

      // Advance ALL other divisions/leagues in parallel proportional to season progress
      var progress = activeLeague.totalRounds > 0
        ? (activeLeague.round / activeLeague.totalRounds)
        : 1;
      var activeKey = String(activeLeague.divisionId);
      var allLeagues = state.season.leagues;
      Object.keys(allLeagues).forEach(function (divKey) {
        if (divKey === activeKey) return;
        var otherLeague = allLeagues[divKey];
        if (!otherLeague || otherLeague.finished) return;
        var targetRound = Math.min(
          otherLeague.totalRounds,
          Math.round(progress * otherLeague.totalRounds)
        );
        if (targetRound > otherLeague.round) {
          advanceLeagueByAi(otherLeague, targetRound);
        }
      });

      state.player.trainedThisRound = false;
      state.player.interactedThisRound = false;
      state.player.restedThisRound = false;

      if (!state.season.finished) {
        this.maybeQueueSpecialMatch(state);
      }

      return roundLog;
    },

    computeWorldSeasonAwards: function (state) {
      if (!isWorldSave(state) || !state || !state.season) return null;
      if (state.season.awards) return state.season.awards;

      var awards = {
        computed: true,
        season: state.season.number,
        leagueMvp: false,
        topScorer: false,
        finalsMvp: false,
        continentalMvp: false,
        list: []
      };
      state.season.awards = awards;

      var p = state.player;
      if (!p) return awards;
      if (!Array.isArray(p.trophyHistory)) p.trophyHistory = [];
      if (!p.careerStats) p.careerStats = {};
      if (typeof p.careerStats.mvps !== 'number') p.careerStats.mvps = 0;

      var div = getDivisionForState(state, p.divisionId);
      var league = (this.getLeagueState ? this.getLeagueState(state, p.divisionId) : null) ||
        (state.season.leagues && state.season.leagues[String(p.divisionId)]) || null;
      var seasonStats = p.seasonStats || {};
      var games = seasonStats.games || 0;
      var avgRating = games > 0 ? ((seasonStats.ratingSum || 0) / games) : 0;
      var avgPts = games > 0 ? ((seasonStats.points || 0) / games) : 0;
      var divShort = (div && (div.shortName || div.name)) || '';
      var teamIdStr = String(p.teamId);
      var rank = (div && league) ? this.getTeamRank(state, p.teamId) : 0;
      var regGames = league && (league.regularRounds || league.totalRounds)
        ? (league.regularRounds || league.totalRounds)
        : 0;
      var playedEnough = regGames > 0 ? (games >= regGames * 0.6) : (games > 0);

      function addAward(title, icon, newsText, isMvp) {
        p.trophyHistory.push({
          season: state.season.number,
          title: title,
          teamId: p.teamId
        });
        if (isMvp) p.careerStats.mvps += 1;
        if (NSB.core && typeof NSB.core.addNews === 'function') {
          NSB.core.addNews(state, icon, newsText);
        }
      }

      // Liga MVP
      var top3Finish = rank > 0 && rank <= 3;
      if (playedEnough && (avgRating >= 7.5 || (avgPts >= 18 && top3Finish))) {
        awards.leagueMvp = true;
        var leagueMvpTitle = '🏅 MVP da Liga' + (divShort ? ' · ' + divShort : '');
        awards.list.push(leagueMvpTitle);
        addAward(
          leagueMvpTitle,
          '🏅',
          'MVP DA LIGA! ' + (divShort ? divShort + ' · ' : '') + 'Média ' + avgRating.toFixed(1) + ' e ' + avgPts.toFixed(1) + ' PTS/jogo!',
          true
        );
      }

      // Melhor Marcador (Top Scorer)
      var topScorers = league && league.topScorers;
      var maxTopScorerPts = null;
      function considerScorerEntry(entry) {
        if (entry === null || typeof entry === 'undefined') return;
        var pts;
        if (typeof entry === 'number') {
          pts = entry;
        } else if (typeof entry === 'object') {
          pts = entry.points;
          if (typeof pts !== 'number') pts = entry.pts;
          if (typeof pts !== 'number') pts = entry.totalPoints;
          if (typeof pts !== 'number') pts = entry.score;
        }
        if (typeof pts === 'number' && !isNaN(pts)) {
          if (maxTopScorerPts === null || pts > maxTopScorerPts) maxTopScorerPts = pts;
        }
      }
      if (Array.isArray(topScorers)) {
        topScorers.forEach(considerScorerEntry);
      } else if (topScorers && typeof topScorers === 'object') {
        Object.keys(topScorers).forEach(function (k) { considerScorerEntry(topScorers[k]); });
      }
      if (maxTopScorerPts !== null && (seasonStats.points || 0) > maxTopScorerPts) {
        awards.topScorer = true;
        var topScorerTitle = '🎯 Melhor Marcador' + (divShort ? ' · ' + divShort : '');
        awards.list.push(topScorerTitle);
        addAward(
          topScorerTitle,
          '🎯',
          'MELHOR MARCADOR! ' + (seasonStats.points || 0) + ' pontos marcados' + (divShort ? ' · ' + divShort : '') + '!',
          false
        );
      }

      // MVP das Finais (Finals MVP)
      var playoffs = league && league.playoffs;
      var wonPlayoffs = Boolean(playoffs &&
        playoffs.championId !== null && typeof playoffs.championId !== 'undefined' &&
        String(playoffs.championId) === teamIdStr);
      if (wonPlayoffs && avgRating >= 7.2) {
        awards.finalsMvp = true;
        var finalsMvpTitle = '👑 MVP das Finais';
        awards.list.push(finalsMvpTitle);
        addAward(
          finalsMvpTitle,
          '👑',
          'MVP DAS FINAIS! ' + (divShort ? divShort + ' · ' : '') + 'Média ' + avgRating.toFixed(1) + ' nos playoffs!',
          true
        );
      }

      // MVP Continental (EuroLeague / EuroCup / FIBA BCL / FIBA Europe Cup)
      function championMatchesTeam(obj) {
        if (!obj || typeof obj !== 'object') return false;
        var vals = [
          obj.championId, obj.championTeamId, obj.winnerId, obj.winnerTeamId,
          obj.champion, obj.winner, obj.finalWinnerId,
          obj.playoffs && obj.playoffs.championId,
          obj.final && (obj.final.championId || obj.final.winnerId || obj.final.winner || obj.final.champion)
        ];
        for (var i = 0; i < vals.length; i++) {
          var v = vals[i];
          if (v === null || typeof v === 'undefined') continue;
          if (typeof v === 'object') {
            v = v.id !== undefined ? v.id : (v.teamId !== undefined ? v.teamId : v.clubId);
          }
          if (v !== null && typeof v !== 'undefined' && String(v) === teamIdStr) return true;
        }
        return false;
      }
      function isContinentalKey(key) {
        if (!key) return false;
        var k = String(key).toLowerCase();
        return k.indexOf('euroleague') !== -1 || k.indexOf('eurocup') !== -1 ||
          k.indexOf('bcl') !== -1 || k.indexOf('europe_cup') !== -1 ||
          k.indexOf('europecup') !== -1 || k.indexOf('fiba_europe') !== -1 ||
          k.indexOf('continental') !== -1 || k.indexOf('europe') !== -1 || k.indexOf('euro') !== -1;
      }
      function scanContinental(obj, keyHint, depth) {
        if (!obj || typeof obj !== 'object' || depth > 4) return false;
        if (Array.isArray(obj)) {
          for (var i = 0; i < obj.length; i++) {
            if (scanContinental(obj[i], keyHint, depth + 1)) return true;
          }
          return false;
        }
        var idKeys = [keyHint, obj.id, obj.key, obj.type, obj.competition, obj.comp, obj.name];
        var looksContinental = false;
        for (var j = 0; j < idKeys.length; j++) {
          if (isContinentalKey(idKeys[j])) { looksContinental = true; break; }
        }
        if (looksContinental && championMatchesTeam(obj)) return true;
        var keys = Object.keys(obj);
        for (var n = 0; n < keys.length; n++) {
          var k = keys[n];
          if (k === 'fixtures' || k === 'roundDays' || k === 'schedule' ||
            k === 'topScorers' || k === 'standings' || k === 'teams' || k === 'clubs') continue;
          var v = obj[k];
          if (v && typeof v === 'object') {
            if (scanContinental(v, k, depth + 1)) return true;
          }
        }
        return false;
      }
      var wonContinental = scanContinental(state.season, 'season', 0);
      if (!wonContinental && state.world) {
        if (state.world.europe) wonContinental = scanContinental(state.world.europe, 'europe', 0);
        else if (state.world.euro) wonContinental = scanContinental(state.world.euro, 'euro', 0);
      }
      if (wonContinental && avgRating >= 7.6) {
        awards.continentalMvp = true;
        var continentalTitle = '🌍 MVP Continental';
        awards.list.push(continentalTitle);
        addAward(
          continentalTitle,
          '🌍',
          'MVP CONTINENTAL! Média ' + avgRating.toFixed(1) + ' nas competições europeias!',
          true
        );
      }

      return awards;
    },

    getSeasonSummaryAndOffers: function (state, isTransferRequest) {
      var world = isWorldSave(state);
      var rank = this.getTeamRank(state, state.player.teamId);
      var div = getDivisionForState(state, state.player.divisionId);
      if (!div) {
        return { rank: rank, champion: rank === 1, promoted: false, relegated: false, offers: [] };
      }
      var clubs = getDivisionClubs(state, div);
      if (!clubs.length) clubs = [{ id: state.player.teamId, rating: 65 }];

      var tier = getDivisionTier(div);
      var promoSpots = getPromoSpots(div);
      var relegSpots = getRelegSpots(div);
      var promoted = promoSpots > 0 && rank <= promoSpots;
      var champion = rank === 1;
      var relegated = relegSpots > 0 && clubs.length > 0 && rank > (clubs.length - relegSpots);
      var activeLeagueForSummary = null;
      var playerMovement = null;
      if (world) {
        activeLeagueForSummary = this.getLeagueState ? this.getLeagueState(state, state.player.divisionId) : null;
        var summaryPhase = state.season.phase;
        var hasActivePlayoffs = summaryPhase === 'playoffs' ||
          Boolean(state.season._playoffsPendingAfterCup) ||
          Boolean(activeLeagueForSummary && activeLeagueForSummary.playoffs && !activeLeagueForSummary.playoffs.finished);
        var hasActiveSummer = summaryPhase === 'intl_summer' ||
          Boolean(state.season.intl && state.season.intl.summerTournament &&
            state.season.intl.summerTournament.playerCalledUp &&
            !state.season.intl.summerTournament.finished &&
            state.season.intl.summerTournament.phase !== 'finished');
        var hasActiveEurope = false;
        if (state.season.europe && state.season.europe.playerCompId) {
          var activeEuroComp = state.season.europe[state.season.europe.playerCompId];
          if (activeEuroComp && activeEuroComp.phase !== 'finished') {
            if (NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getNextPlayerEuroMatch === 'function') {
              hasActiveEurope = Boolean(NSB.systems.europe.getNextPlayerEuroMatch(state));
            } else {
              hasActiveEurope = true;
            }
          }
        }
        var atWorldSeasonEnd = Boolean(state.season.finished) ||
          summaryPhase === 'offseason' ||
          (!hasActivePlayoffs && !hasActiveSummer && !hasActiveEurope &&
            !state.season.pendingSpecialMatch &&
            Boolean(activeLeagueForSummary && activeLeagueForSummary.totalRounds > 0 &&
              activeLeagueForSummary.round >= activeLeagueForSummary.totalRounds &&
              (!activeLeagueForSummary.playoffs || activeLeagueForSummary.playoffs.finished)));
        if (atWorldSeasonEnd) {
          this.computeWorldSeasonAwards(state);
          var movementsSummary = computeWorldSeasonMovements(state);
          playerMovement = getMovementForCountry(
            movementsSummary,
            deriveCountryId(div) || state.player.countryId
          );
        }
      }
      if (world && playerMovement) {
        var myPlayerId = state.player.teamId;
        if (tier === 1) {
          promoted = false;
          relegated = arrayContainsId(playerMovement.t1Releg, myPlayerId);
          champion = playerMovement.championId !== null && typeof playerMovement.championId !== 'undefined' &&
            String(playerMovement.championId) === String(myPlayerId);
        } else if (tier === 2) {
          promoted = arrayContainsId(playerMovement.t2Promo, myPlayerId);
          relegated = arrayContainsId(playerMovement.t2Releg, myPlayerId);
          champion = Boolean(activeLeagueForSummary && activeLeagueForSummary.playoffs &&
            activeLeagueForSummary.playoffs.championId !== null &&
            String(activeLeagueForSummary.playoffs.championId) === String(myPlayerId));
        } else {
          promoted = arrayContainsId(playerMovement.t3Promo, myPlayerId);
          relegated = false;
          champion = Boolean(activeLeagueForSummary && activeLeagueForSummary.playoffs &&
            activeLeagueForSummary.playoffs.championId !== null &&
            String(activeLeagueForSummary.playoffs.championId) === String(myPlayerId));
        }
      }
      var stars = NSB.core.getStarRating(state);
      var agent = NSB.core.getActiveAgent(state);
      var agentMult = agent ? (1 + agent.wageBoostPct / 100) : 1.0;
      var baseWage = getDivisionBaseWage(div);
      var baseWinBonus = getDivisionWinBonus(div);

      var offers = [];

      if (world) {
        var normalizeTeamId = function (entry) {
          if (entry === null || typeof entry === 'undefined') return null;
          if (typeof entry === 'string' || typeof entry === 'number') return entry;
          if (typeof entry === 'object') {
            if (entry.teamId !== undefined) return entry.teamId;
            if (entry.clubId !== undefined) return entry.clubId;
            if (entry.id !== undefined) return entry.id;
          }
          return null;
        };
        var collectEuroEntries = function (q, out) {
          if (!q) return;
          if (Array.isArray(q)) {
            q.forEach(function (e) { collectEuroEntries(e, out); });
            return;
          }
          if (typeof q === 'string' || typeof q === 'number') {
            out.push(q);
            return;
          }
          if (typeof q === 'object') {
            if (normalizeTeamId(q) !== null) out.push(q);
            Object.keys(q).forEach(function (k) {
              if (k === 'teamId' || k === 'clubId' || k === 'id' || k === 'name' || k === 'divisionId') return;
              var v = q[k];
              if (v === true) out.push(k);
              else if (v && typeof v === 'object') collectEuroEntries(v, out);
            });
          }
        };
        var euroEntries = [];
        if (state.world && state.world.euroQualifiers) {
          collectEuroEntries(state.world.euroQualifiers.euroleague, euroEntries);
        }
        var isEuroLeagueClub = function (teamId, division) {
          if (division && division.name && String(division.name).toLowerCase().indexOf('euroleague') !== -1) {
            return true;
          }
          if (teamId === null || typeof teamId === 'undefined') return false;
          var tid = String(teamId);
          for (var i = 0; i < euroEntries.length; i++) {
            var eid = normalizeTeamId(euroEntries[i]);
            if (eid !== null && String(eid) === tid) return true;
          }
          return false;
        };
        var divCountry = function (d) {
          if (!d) return '';
          var c = deriveCountryId(d);
          if (c === null || typeof c === 'undefined' || c === '') c = d.countryId;
          return (c === null || typeof c === 'undefined') ? '' : String(c);
        };
        var ownCountryId = String(state.player.countryId || divCountry(div) || '');
        var countryFlagMap = {
          spain: '🇪🇸', esp: '🇪🇸', italy: '🇮🇹', ita: '🇮🇹',
          france: '🇫🇷', fra: '🇫🇷', germany: '🇩🇪', ger: '🇩🇪', deu: '🇩🇪',
          turkey: '🇹🇷', tur: '🇹🇷', greece: '🇬🇷', gre: '🇬🇷',
          adriatic: '🏀', aba: '🏀', lithuania: '🇱🇹', ltu: '🇱🇹',
          portugal: '🇵🇹', por: '🇵🇹', serbia: '🇷🇸', srb: '🇷🇸',
          croatia: '🇭🇷', cro: '🇭🇷', slovenia: '🇸🇮', slo: '🇸🇮'
        };
        var getCountryFlag = function (countryId, division) {
          if (division) {
            if (division.countryFlag) return division.countryFlag;
            if (division.flag) return division.flag;
          }
          var cid = String(countryId || '').toLowerCase();
          var containers = [];
          if (state.world) {
            if (state.world.countries) containers.push(state.world.countries);
            if (state.world.countryFlags) containers.push(state.world.countryFlags);
          }
          if (NSB.data) {
            if (NSB.data.COUNTRIES) containers.push(NSB.data.COUNTRIES);
            if (NSB.data.COUNTRY_FLAGS) containers.push(NSB.data.COUNTRY_FLAGS);
          }
          for (var i = 0; i < containers.length; i++) {
            var c = containers[i];
            if (Array.isArray(c)) {
              for (var j = 0; j < c.length; j++) {
                var item = c[j];
                if (!item) continue;
                var rawId = item.id !== undefined ? item.id :
                  (item.countryId !== undefined ? item.countryId :
                    (item.code !== undefined ? item.code : ''));
                if (String(rawId).toLowerCase() === cid) {
                  var f = item.flag || item.countryFlag || item.emoji;
                  if (f) return f;
                }
              }
            } else if (typeof c === 'object') {
              var direct = c[countryId] || c[cid];
              if (direct) {
                if (typeof direct === 'string') return direct;
                if (direct.flag || direct.countryFlag) return direct.flag || direct.countryFlag;
              }
            }
          }
          var mapKeys = Object.keys(countryFlagMap);
          for (var m = 0; m < mapKeys.length; m++) {
            var key = mapKeys[m];
            if (cid === key || (cid && cid.indexOf(key) !== -1)) return countryFlagMap[key];
          }
          return '🌍';
        };
        var isPriorityCountry = function (countryId) {
          var cid = String(countryId || '').toLowerCase();
          if (!cid) return false;
          var priorities = ['spain', 'esp', 'italy', 'ita', 'france', 'fra', 'germany', 'ger', 'deu',
            'turkey', 'tur', 'greece', 'gre', 'adriatic', 'aba', 'lithuania', 'ltu'];
          for (var i = 0; i < priorities.length; i++) {
            if (cid === priorities[i] || cid.indexOf(priorities[i]) !== -1) return true;
          }
          return false;
        };
        var clubRating = function (club) {
          if (!club) return 0;
          if (typeof club.effectiveRating === 'number') return club.effectiveRating;
          if (typeof club.rating === 'number') return club.rating;
          if (typeof club.ovr === 'number') return club.ovr;
          if (typeof club.strength === 'number') return club.strength;
          return 0;
        };
        var findDivisionForTeam = function (teamId) {
          var tid = String(teamId);
          var map = state.world && state.world.clubDivisionMap;
          if (map && Object.prototype.hasOwnProperty.call(map, tid)) {
            var did = map[tid];
            var d = getDivisionForState(state, did) ||
              (NSB.data && typeof NSB.data.getWorldDivision === 'function' ? NSB.data.getWorldDivision(did) : null);
            if (d) return d;
          }
          if (map && typeof map === 'object') {
            var mkeys = Object.keys(map);
            for (var i = 0; i < mkeys.length; i++) {
              if (String(mkeys[i]) === tid) {
                var did2 = map[mkeys[i]];
                var d2 = getDivisionForState(state, did2) ||
                  (NSB.data && typeof NSB.data.getWorldDivision === 'function' ? NSB.data.getWorldDivision(did2) : null);
                if (d2) return d2;
              }
            }
          }
          if (NSB.data && typeof NSB.data.getWorldClub === 'function') {
            try {
              var wc = NSB.data.getWorldClub(teamId);
              if (wc && wc.divisionId) {
                var d3 = getDivisionForState(state, wc.divisionId) ||
                  (NSB.data.getWorldDivision ? NSB.data.getWorldDivision(wc.divisionId) : null);
                if (d3) return d3;
              }
            } catch (e) {}
          }
          var allDivs = getAllWorldDivisions() || [];
          for (var j = 0; j < allDivs.length; j++) {
            var dClubs = getDivisionClubs(state, allDivs[j]) || [];
            for (var k = 0; k < dClubs.length; k++) {
              if (String(dClubs[k].id) === tid) return allDivs[j];
            }
          }
          return null;
        };

        // 1. Stay / Renew (post-promotion/relegation division & division-scaled wages)
        if (!isTransferRequest) {
          var stayDivId;
          if (playerMovement) {
            if (promoted) stayDivId = getAdjacentDivisionId(div, -1) || state.player.divisionId;
            else if (relegated) stayDivId = getAdjacentDivisionId(div, 1) || state.player.divisionId;
            else stayDivId = state.player.divisionId;
          } else {
            stayDivId = promoted ? (getAdjacentDivisionId(div, -1) || state.player.divisionId) : state.player.divisionId;
          }
          var stayDiv = getDivisionForState(state, stayDivId) || div;
          var stayWageBase = getDivisionBaseWage(stayDiv);
          var stayWinBonus = getDivisionWinBonus(stayDiv);
          offers.push({
            type: 'stay',
            teamId: state.player.teamId,
            divisionId: stayDiv.id,
            countryId: divCountry(stayDiv) || state.player.countryId,
            wage: Math.round((stayWageBase + stars * 13 + (rank <= 2 ? 15 : 0)) * agentMult),
            winBonus: stayWinBonus,
            pointBonus: Math.max(1, Math.floor(stars)),
            seasons: 2,
            note: champion ? 'Renovar como Campeão!' : 'Renovar contrato no clube atual',
            fibaReleaseClause: isEuroLeagueClub(state.player.teamId, stayDiv) ? 'club_priority' : 'free'
          });
        }

        // 2. Same-country step-up to tier - 1
        if (tier > 1 && (stars >= 1.7 || promoted || rank <= 4 || agent)) {
          var upperDivs = [];
          var allDivsForUp = getAllWorldDivisions() || [];
          var ownCountryNorm = ownCountryId.toLowerCase();
          for (var ui = 0; ui < allDivsForUp.length; ui++) {
            var ud = allDivsForUp[ui];
            if (!ud || String(ud.id) === String(div.id)) continue;
            if (getDivisionTier(ud) !== tier - 1) continue;
            var udCountry = divCountry(ud).toLowerCase();
            if (ownCountryNorm && udCountry && udCountry !== ownCountryNorm) continue;
            if (ownCountryNorm && !udCountry) continue;
            if (isTransferRequest) {
              var udLg = this.getLeagueState(state, ud.id);
              if (udLg && (udLg.finished || (udLg.totalRounds > 0 && udLg.round >= udLg.totalRounds))) continue;
            }
            upperDivs.push(ud);
          }
          if (!upperDivs.length) {
            var adjUp = getAdjacentDivisionId(div, -1);
            if (adjUp !== null && typeof adjUp !== 'undefined') {
              var adjDiv = getDivisionForState(state, adjUp);
              if (adjDiv) upperDivs.push(adjDiv);
            }
          }
          if (upperDivs.length) {
            var upperDiv = upperDivs[Math.floor(Math.random() * upperDivs.length)];
            var upperClubs = (getDivisionClubs(state, upperDiv) || []).filter(function (t) {
              return String(t.id) !== String(state.player.teamId);
            });
            if (!upperClubs.length) upperClubs = getDivisionClubs(state, upperDiv) || [];
            if (upperClubs.length) {
              var upperClub = upperClubs[Math.floor(Math.random() * upperClubs.length)];
              var upperBaseWage = getDivisionBaseWage(upperDiv);
              var upperWinBonus = getDivisionWinBonus(upperDiv);
              offers.push({
                type: 'transfer-up',
                teamId: upperClub.id,
                divisionId: upperDiv.id,
                countryId: divCountry(upperDiv) || ownCountryId,
                wage: Math.round((upperBaseWage + stars * 15) * agentMult),
                winBonus: upperWinBonus,
                pointBonus: Math.max(1, Math.floor(stars * 1.2)),
                seasons: 2,
                note: 'Salto para a ' + upperDiv.name + '!',
                fibaReleaseClause: isEuroLeagueClub(upperClub.id, upperDiv) ? 'club_priority' : 'free'
              });
            }
          }
        }

        // 3. Same-division rival
        var otherSame = clubs.filter(function (t) { return String(t.id) !== String(state.player.teamId); });
        if (!otherSame.length) otherSame = clubs;
        var rivalClub = otherSame[Math.floor(Math.random() * otherSame.length)];
        if (rivalClub) {
          offers.push({
            type: 'transfer-same',
            teamId: rivalClub.id,
            divisionId: div.id,
            countryId: divCountry(div) || state.player.countryId,
            wage: Math.round((baseWage + stars * 11 + 12) * agentMult),
            winBonus: baseWinBonus + 5,
            pointBonus: Math.max(1, Math.floor(stars)),
            seasons: 1,
            note: 'Novo desafio na ' + div.name,
            fibaReleaseClause: isEuroLeagueClub(rivalClub.id, div) ? 'club_priority' : 'free'
          });
        }

        var playerOvr = (NSB.core && typeof NSB.core.getPlayerOvr === 'function')
          ? NSB.core.getPlayerOvr(state)
          : Math.round(50 + stars * 10);
        if (typeof playerOvr !== 'number' || isNaN(playerOvr)) playerOvr = Math.round(50 + stars * 10);

        // 4. Cross-border European offer
        if (stars >= 2.0 || (stars >= 1.7 && agent)) {
          var targetRating = playerOvr + (agent ? 4 : 1);
          var minRating = targetRating - 6;
          var maxRating = targetRating + 7;
          var abroadCandidates = [];
          var allDivsAbroad = getAllWorldDivisions() || [];
          var ownCountryLower = String(state.player.countryId || divCountry(div) || '').toLowerCase();
          allDivsAbroad.forEach(function (d) {
            if (!d || d.playable === false || d.disabled) return;
            var cid = divCountry(d) || (d.countryId ? String(d.countryId) : '');
            if (!cid || cid.toLowerCase() === ownCountryLower) return;
            if (isTransferRequest) {
              var abLg = state.season && state.season.leagues ? state.season.leagues[String(d.id)] : null;
              if (abLg && (abLg.finished || (abLg.totalRounds > 0 && abLg.round >= abLg.totalRounds))) return;
            }
            var dTier = getDivisionTier(d);
            var tierScore = (dTier === 1 || dTier === 2) ? 0 : 1;
            var countryScore = isPriorityCountry(cid) ? 0 : 1;
            var dClubs = getDivisionClubs(state, d) || [];
            dClubs.forEach(function (c) {
              if (!c || String(c.id) === String(state.player.teamId)) return;
              var r = clubRating(c);
              if (r < minRating || r > maxRating) return;
              var closeness = Math.abs(r - targetRating);
              abroadCandidates.push({
                div: d,
                club: c,
                score: tierScore * 1000 + countryScore * 100 + closeness
              });
            });
          });
          if (abroadCandidates.length) {
            abroadCandidates.sort(function (a, b) { return a.score - b.score; });
            var bestAbroadScore = abroadCandidates[0].score;
            var shortlist = abroadCandidates.filter(function (c) {
              return c.score <= bestAbroadScore + 5;
            }).slice(0, 3);
            if (!shortlist.length) shortlist = abroadCandidates.slice(0, 3);
            var chosenAbroad = shortlist[Math.floor(Math.random() * shortlist.length)];
            var abroadDiv = chosenAbroad.div;
            var abroadClub = chosenAbroad.club;
            var abroadCountryId = divCountry(abroadDiv) || abroadDiv.countryId || '';
            var abroadFlag = getCountryFlag(abroadCountryId, abroadDiv);
            var abroadBaseWage = getDivisionBaseWage(abroadDiv);
            var abroadWinBonus = getDivisionWinBonus(abroadDiv);
            offers.push({
              type: 'transfer-abroad',
              teamId: abroadClub.id,
              divisionId: abroadDiv.id,
              countryId: abroadCountryId,
              wage: Math.round((abroadBaseWage + stars * 15 + 10) * agentMult),
              winBonus: abroadWinBonus,
              pointBonus: Math.max(1, Math.floor(stars * 1.25)),
              seasons: 2,
              note: abroadFlag + ' ' + abroadDiv.name,
              fibaReleaseClause: isEuroLeagueClub(abroadClub.id, abroadDiv) ? 'club_priority' : 'free'
            });
          }
        }

        // 5. EuroLeague giant offer
        if (stars >= 3.3 || playerOvr >= 79) {
          var euroLeagueCandidates = [];
          euroEntries.forEach(function (entry) {
            var tid = normalizeTeamId(entry);
            if (tid === null || typeof tid === 'undefined') return;
            if (String(tid) === String(state.player.teamId)) return;
            var already = euroLeagueCandidates.some(function (c) {
              return String(c.teamId) === String(tid);
            });
            if (already) return;
            var entryDivId = (entry && typeof entry === 'object')
              ? (entry.divisionId || entry.division || entry.countryDivisionId)
              : null;
            var eDiv = null;
            if (entryDivId !== null && typeof entryDivId !== 'undefined') {
              eDiv = getDivisionForState(state, entryDivId) ||
                (NSB.data && typeof NSB.data.getWorldDivision === 'function' ? NSB.data.getWorldDivision(entryDivId) : null);
            }
            if (!eDiv) eDiv = findDivisionForTeam(tid);
            if (!eDiv) return;
            if (isTransferRequest) {
              var euLg = state.season && state.season.leagues ? state.season.leagues[String(eDiv.id)] : null;
              if (euLg && (euLg.finished || (euLg.totalRounds > 0 && euLg.round >= euLg.totalRounds))) return;
            }
            var eClubs = getDivisionClubs(state, eDiv) || [];
            var eClub = null;
            for (var ec = 0; ec < eClubs.length; ec++) {
              if (String(eClubs[ec].id) === String(tid)) { eClub = eClubs[ec]; break; }
            }
            if (!eClub) eClub = { id: tid };
            euroLeagueCandidates.push({ teamId: eClub.id, div: eDiv, club: eClub });
          });
          if (euroLeagueCandidates.length) {
            var chosenEuro = euroLeagueCandidates[Math.floor(Math.random() * euroLeagueCandidates.length)];
            var euroDiv = chosenEuro.div;
            var euroBaseWage = getDivisionBaseWage(euroDiv);
            var euroWinBonus = getDivisionWinBonus(euroDiv);
            offers.push({
              type: 'transfer-euroleague',
              teamId: chosenEuro.teamId,
              divisionId: euroDiv.id,
              countryId: divCountry(euroDiv) || euroDiv.countryId,
              wage: Math.round((euroBaseWage * 1.25 + stars * 28) * agentMult),
              winBonus: euroWinBonus + 25,
              pointBonus: Math.max(2, Math.floor(stars * 1.6)),
              seasons: 3,
              note: 'Oferta de Gigante da EuroLeague!',
              fibaReleaseClause: 'club_priority'
            });
          }
        }

        return {
          rank: rank,
          champion: champion,
          promoted: promoted,
          relegated: relegated,
          offers: offers
        };
      }

      if (!isTransferRequest) {
        // Stay / Renew at current club.
        var stayDivId = promoted ? (getAdjacentDivisionId(div, -1) || state.player.divisionId) : state.player.divisionId;
        var stayDiv = getDivisionForState(state, stayDivId) || div;
        var stayWageBase = getDivisionBaseWage(stayDiv);
        var stayWinBonus = getDivisionWinBonus(stayDiv);
        offers.push({
          type: 'stay',
          teamId: state.player.teamId,
          divisionId: state.player.divisionId,
          wage: Math.round((stayWageBase + stars * 13 + (rank <= 2 ? 15 : 0)) * agentMult),
          winBonus: stayWinBonus,
          pointBonus: Math.max(1, Math.floor(stars)),
          seasons: 2,
          note: champion ? 'Renovar como Campeão!' : 'Renovar contrato no clube atual'
        });
      }

      // Offer from higher division if playing well, top 3, or have an Agent
      var upperDivId = getAdjacentDivisionId(div, -1);
      if (upperDivId !== null && upperDivId !== undefined && (stars >= 1.7 || rank <= 3 || agent)) {
        var upperDiv = getDivisionForState(state, upperDivId);
        if (upperDiv) {
          var upperLeague = isTransferRequest ? this.getLeagueState(state, upperDiv.id) : null;
          if (!isTransferRequest || !upperLeague || !upperLeague.finished) {
            var upperClubs = getDivisionClubs(state, upperDiv);
            if (upperClubs.length) {
              var upperClub = upperClubs[Math.floor(Math.random() * upperClubs.length)];
              var upperBaseWage = getDivisionBaseWage(upperDiv);
              var upperWinBonus = getDivisionWinBonus(upperDiv);
              offers.push({
                type: 'transfer-up',
                teamId: upperClub.id,
                divisionId: upperDiv.id,
                wage: Math.round((upperBaseWage + stars * 15) * agentMult),
                winBonus: upperWinBonus,
                pointBonus: Math.max(1, Math.floor(stars * 1.2)),
                seasons: 2,
                note: 'Salto para a ' + upperDiv.name + '!'
              });
            }
          }
        }
      }

      // Rival club in same division
      var otherSame = clubs.filter(function (t) { return String(t.id) !== String(state.player.teamId); });
      if (!otherSame.length) otherSame = clubs;
      var rivalClub = otherSame[Math.floor(Math.random() * otherSame.length)];
      if (rivalClub) {
        offers.push({
          type: 'transfer-same',
          teamId: rivalClub.id,
          divisionId: div.id,
          wage: Math.round((baseWage + stars * 11 + 12) * agentMult),
          winBonus: baseWinBonus + 5,
          pointBonus: Math.max(1, Math.floor(stars)),
          seasons: 1,
          note: 'Novo desafio na ' + div.name
        });
      }

      // Top club in Tier 1 if already a superstar!
      if (tier === 1 && stars >= 3.2) {
        var eliteOthers = clubs.filter(function (t) {
          return String(t.id) !== String(state.player.teamId) &&
            (!rivalClub || String(t.id) !== String(rivalClub.id));
        });
        if (eliteOthers.length) {
          var giant = eliteOthers[Math.floor(Math.random() * eliteOthers.length)];
          if (giant) {
            offers.push({
              type: 'transfer-elite',
              teamId: giant.id,
              divisionId: div.id,
              wage: Math.round((baseWage + stars * 22 + 30) * agentMult),
              winBonus: baseWinBonus + 20,
              pointBonus: Math.max(2, Math.floor(stars * 1.5)),
              seasons: 3,
              note: 'Oferta de Gigante da Superliga!'
            });
          }
        }
      }

      return {
        rank: rank,
        champion: champion,
        promoted: promoted,
        relegated: relegated,
        offers: offers
      };
    },

    applyMidSeasonTransfer: function (state, deal) {
      if (state.season.finished) return;
      if (isWorldSave(state)) {
        this.ensureLeagues(state);
        var oldDivisionId = state.player.divisionId;
        var oldTeamId = state.player.teamId;
        var targetDiv = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
          ? NSB.data.getWorldDivision(deal.divisionId)
          : null;
        if (!targetDiv && NSB.data && typeof NSB.data.getDivision === 'function') {
          targetDiv = NSB.data.getDivision(deal.divisionId);
        }
        if (!targetDiv) return;

        var targetClubs = getDivisionClubs(state, targetDiv);
        if (!targetClubs.length && Array.isArray(targetDiv.teams)) targetClubs = targetDiv.teams;
        var existsInDiv = targetClubs.some(function (t) { return String(t.id) === String(deal.teamId); });
        var newTeamId = existsInDiv ? deal.teamId : (targetClubs[0] ? targetClubs[0].id : deal.teamId);

        var oldKey = String(oldDivisionId);
        var targetKey = String(targetDiv.id);
        var isSameDivision = oldKey === targetKey;

        state.player.divisionId = targetDiv.id;
        state.player.countryId = deriveCountryId(targetDiv);
        state.player.teamId = newTeamId;
        state.player.wage = deal.wage;
        state.player.contract = {
          seasonsLeft: deal.seasons || 1,
          totalSeasons: deal.seasons || 1,
          winBonus: typeof deal.winBonus === 'number' ? deal.winBonus : getDivisionWinBonus(targetDiv),
          pointBonus: deal.pointBonus || 0,
          fibaReleaseClause: deal.fibaReleaseClause || 'free'
        };
        if (state.player.relations) {
          state.player.relations.coach = 46;
          state.player.relations.team = 42;
        }
        if (Array.isArray(state.player.clubHistory)) {
          state.player.clubHistory.push({
            season: state.season.number,
            teamId: newTeamId,
            divisionId: targetDiv.id
          });
        }

        var targetLeague = state.season.leagues[targetKey];
        if (!isSameDivision) {
          var oldLeague = state.season.leagues[oldKey];
          if (oldLeague) compactLeague(oldLeague);
          if (!targetLeague) {
            var rules = (NSB.core && typeof NSB.core.getScheduleRules === 'function')
              ? NSB.core.getScheduleRules(state)
              : null;
            targetLeague = createWorldLeagueState(targetDiv, targetClubs, state.season.number, rules, false, null);
            if (oldLeague && oldLeague.totalRounds > 0 && oldLeague.round > 0) {
              var progress = oldLeague.round / oldLeague.totalRounds;
              var targetRound = Math.min(targetLeague.totalRounds, Math.round(progress * targetLeague.totalRounds));
              if (targetRound > 0 && targetLeague.roundDays[targetRound - 1] !== undefined) {
                advanceLeagueToDay(state, targetLeague, targetLeague.roundDays[targetRound - 1]);
              }
            }
            state.season.leagues[targetKey] = targetLeague;
          }
          materializeLeagueFixtures(targetLeague, state);
          targetLeague.compact = false;
          targetLeague.finished = targetLeague.round >= targetLeague.totalRounds;
        } else if (targetLeague && !Array.isArray(targetLeague.fixtures)) {
          materializeLeagueFixtures(targetLeague, state);
          targetLeague.compact = false;
        }

        if (targetLeague) {
          targetLeague.divisionId = targetDiv.id;
          targetLeague.countryId = deriveCountryId(targetDiv) || targetLeague.countryId;
          targetLeague.tier = typeof targetDiv.tier === 'number' ? targetDiv.tier : getDivisionTier(targetDiv);
          targetLeague.compact = false;
          if (!Array.isArray(targetLeague.fixtures)) materializeLeagueFixtures(targetLeague, state);
          state.season.leagues[targetKey] = targetLeague;
        }

        this.syncActiveLeagueView(state);
        this.syncCupAfterTransfer(state, oldTeamId, newTeamId);
        syncEuropeAfterTransfer(state, oldTeamId, newTeamId);

        if (NSB.systems.calendar && NSB.systems.calendar.syncCalendarForLeague) {
          NSB.systems.calendar.syncCalendarForLeague(state, targetLeague);
        }

        var team = getTeamForState(state, newTeamId);
        var divChanged = oldKey !== targetKey;
        var totalRoundsNow = targetLeague ? targetLeague.totalRounds : 0;
        var roundNow = targetLeague ? targetLeague.round : 0;
        var divNote = divChanged
          ? (' (' + targetDiv.name + ' · Jornada ' + Math.min(roundNow + 1, totalRoundsNow) + '/' + totalRoundsNow + ')')
          : '';
        NSB.core.addNews(
          state,
          '✈️',
          'TRANSFERÊNCIA! Assinaste pelo ' + ((team && team.name) || newTeamId) + divNote + ' (€' + deal.wage + '/jogo + €' + (deal.pointBonus || 0) + '/PT)!'
        );
        return;
      }

      this.ensureLeagues(state);

      var oldDivisionIdLegacy = state.player.divisionId;
      var oldTeamIdLegacy = state.player.teamId;
      var targetDivLegacy = NSB.data.getDivision(deal.divisionId);
      var existsInDivLegacy = targetDivLegacy.teams.some(function (t) { return t.id === deal.teamId; });
      var newTeamIdLegacy = existsInDivLegacy ? deal.teamId : targetDivLegacy.teams[0].id;

      state.player.divisionId = targetDivLegacy.id;
      state.player.teamId = newTeamIdLegacy;
      state.player.wage = deal.wage;
      state.player.contract = {
        seasonsLeft: deal.seasons || 1,
        totalSeasons: deal.seasons || 1,
        winBonus: deal.winBonus || targetDivLegacy.winBonus,
        pointBonus: deal.pointBonus || 0,
        fibaReleaseClause: deal.fibaReleaseClause || 'free'
      };
      state.player.relations.coach = 46;
      state.player.relations.team = 42;
      state.player.clubHistory.push({
        season: state.season.number,
        teamId: newTeamIdLegacy,
        divisionId: targetDivLegacy.id
      });

      // Switch active league view cleanly without resetting any championship
      var activeLeagueLegacy = this.getLeagueState(state, targetDivLegacy.id);
      if (!activeLeagueLegacy) {
        var prevLeague = this.getLeagueState(state, oldDivisionIdLegacy);
        var progressLegacy = (prevLeague && prevLeague.totalRounds > 0)
          ? (prevLeague.round / prevLeague.totalRounds)
          : 0;
        activeLeagueLegacy = createLeagueState(targetDivLegacy, state.season.number, newTeamIdLegacy, 0);
        var targetRoundLegacy = Math.min(activeLeagueLegacy.totalRounds, Math.round(progressLegacy * activeLeagueLegacy.totalRounds));
        advanceLeagueByAi(activeLeagueLegacy, targetRoundLegacy);
        state.season.leagues[String(targetDivLegacy.id)] = activeLeagueLegacy;
      }

      this.syncActiveLeagueView(state);
      this.syncCupAfterTransfer(state, oldTeamIdLegacy, newTeamIdLegacy);

      if (NSB.systems.calendar && NSB.systems.calendar.syncCalendarForLeague) {
        NSB.systems.calendar.syncCalendarForLeague(state, activeLeagueLegacy);
      }

      var teamLegacy = NSB.data.getTeamById(newTeamIdLegacy);
      var divChangedLegacy = String(oldDivisionIdLegacy) !== String(targetDivLegacy.id);
      var divNoteLegacy = divChangedLegacy
        ? (' (' + targetDivLegacy.name + ' · Jornada ' + Math.min(activeLeagueLegacy.round + 1, activeLeagueLegacy.totalRounds) + '/' + activeLeagueLegacy.totalRounds + ')')
        : '';
      NSB.core.addNews(
        state,
        '✈️',
        'TRANSFERÊNCIA! Assinaste pelo ' + teamLegacy.name + divNoteLegacy + ' (€' + deal.wage + '/jogo + €' + (deal.pointBonus || 0) + '/PT)!'
      );
    },

    startNextSeason: function (state, deal) {
      deal = deal || {};
      var wasLegacy = !isWorldSave(state);
      var canUpgrade = wasLegacy &&
        !!(NSB.data && NSB.data.CLUBS && NSB.data.CLUBS.length) &&
        deal.upgradeToWorld !== false &&
        (deal.upgradeToWorld === true ||
          (typeof deal.divisionId === 'string' &&
            String(deal.divisionId).indexOf('-') !== -1 &&
            NSB.data.getWorldDivision &&
            !!NSB.data.getWorldDivision(deal.divisionId)));

      if (isWorldSave(state)) {
        this.computeWorldSeasonAwards(state);
      }
      var summary = this.getSeasonSummaryAndOffers(state, false);
      var oldDiv = getDivisionForState(state, state.player.divisionId);
      var worldTrophyAlreadyAwarded = isWorldSave(state) && state.season && state.season._worldPlayoffTrophyAwarded;
      if (summary.champion && oldDiv && !worldTrophyAlreadyAwarded) {
        state.player.careerStats.trophies += 1;
        state.player.trophyHistory.unshift({
          season: state.season.number,
          title: '🏆 ' + oldDiv.name,
          teamId: state.player.teamId
        });
      }

      var oldSeasonNumber = state.season.number;
      state.season.number += 1;
      state.player.age += 1;

      if (canUpgrade) {
        var targetWorldDiv = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
          ? NSB.data.getWorldDivision(deal.divisionId)
          : null;
        if (!targetWorldDiv) targetWorldDiv = getAllWorldDivisions()[0];
        if (!targetWorldDiv) return;

        var desiredTeamId = deal.teamId;
        var worldTeam = null;
        if (NSB.data && typeof NSB.data.getWorldClub === 'function' && desiredTeamId !== undefined && desiredTeamId !== null) {
          try { worldTeam = NSB.data.getWorldClub(desiredTeamId); } catch (e) { worldTeam = null; }
        }
        var candidateNames = [];
        if (worldTeam && worldTeam.name) candidateNames.push(worldTeam.name);
        var legacyTeamInfo = null;
        if (NSB.data && typeof NSB.data.getTeamById === 'function' && desiredTeamId !== undefined && desiredTeamId !== null) {
          try { legacyTeamInfo = NSB.data.getTeamById(desiredTeamId); } catch (e2) { legacyTeamInfo = null; }
          if (legacyTeamInfo && legacyTeamInfo.name) candidateNames.push(legacyTeamInfo.name);
        }
        ensureClubDivisionMap(state);
        var targetClubs = getClubsForWorldDivision(state, targetWorldDiv);
        var mappedId = worldTeam && worldTeam.id !== undefined && worldTeam.id !== null ? worldTeam.id : desiredTeamId;
        var matchedId = findMatchingClubId(targetClubs, mappedId, candidateNames);
        var newTeamId = matchedId !== null ? matchedId : (targetClubs[0] ? targetClubs[0].id : mappedId);

        state.player.divisionId = targetWorldDiv.id;
        state.player.countryId = deriveCountryId(targetWorldDiv);
        state.player.teamId = newTeamId;
        state.player.wage = typeof deal.wage === 'number' ? deal.wage : (state.player.wage || 0);
        state.player.contract = {
          seasonsLeft: deal.seasons || 1,
          totalSeasons: deal.seasons || 1,
          winBonus: typeof deal.winBonus === 'number' ? deal.winBonus : getDivisionWinBonus(targetWorldDiv),
          pointBonus: deal.pointBonus || 0,
          fibaReleaseClause: deal.fibaReleaseClause || 'free'
        };
        state.player.energy = 100;
        state.player.seasonStats = {
          games: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0, mvps: 0, ratingSum: 0
        };
        state.player.fatigueLoad = 0;
        if (deal.type !== 'stay') {
          if (state.player.relations) {
            state.player.relations.coach = 46;
            state.player.relations.team = 42;
          }
          if (Array.isArray(state.player.clubHistory)) {
            state.player.clubHistory.push({
              season: state.season.number,
              teamId: newTeamId,
              divisionId: targetWorldDiv.id
            });
          }
        }
        var worldTeamObj = getTeamForState({ version: 3, player: state.player, world: state.world }, newTeamId);
        NSB.core.addNews(
          state,
          '✍️',
          'Época ' + state.season.number + ': contrato assinado com ' + ((worldTeamObj && worldTeamObj.name) || newTeamId) + ' (' + targetWorldDiv.name + ') por €' + state.player.wage + '/jogo!'
        );
        upgradeLegacySaveToWorld(state, {
          divisionId: targetWorldDiv.id,
          teamId: newTeamId,
          wage: state.player.wage,
          winBonus: state.player.contract.winBonus,
          pointBonus: state.player.contract.pointBonus,
          seasons: state.player.contract.seasonsLeft,
          fibaReleaseClause: state.player.contract.fibaReleaseClause
        });
        return;
      }

      if (isWorldSave(state)) {
        applyWorldPromotionRelegation(state, oldSeasonNumber);
        var nextDivisionId = null;
        if (state.world && state.world.clubDivisionMap &&
            Object.prototype.hasOwnProperty.call(state.world.clubDivisionMap, deal.teamId)) {
          nextDivisionId = state.world.clubDivisionMap[deal.teamId];
        }
        if (nextDivisionId === null || typeof nextDivisionId === 'undefined' || nextDivisionId === '') {
          nextDivisionId = (deal.divisionId !== undefined && deal.divisionId !== null) ? deal.divisionId : state.player.divisionId;
        }
        var targetDivW = (NSB.data && typeof NSB.data.getWorldDivision === 'function')
          ? NSB.data.getWorldDivision(nextDivisionId)
          : null;
        if (!targetDivW) targetDivW = getDivisionForState(state, nextDivisionId);
        if (!targetDivW) targetDivW = getDivisionForState(state, deal.divisionId);
        var clubsW = targetDivW ? getDivisionClubs(state, targetDivW) : [];
        if (!clubsW.length && targetDivW && Array.isArray(targetDivW.teams)) clubsW = targetDivW.teams;
        var existsW = clubsW.some(function (t) { return String(t.id) === String(deal.teamId); });
        state.player.divisionId = targetDivW ? targetDivW.id : nextDivisionId;
        state.player.teamId = existsW ? deal.teamId : (clubsW[0] ? clubsW[0].id : deal.teamId);
        if (targetDivW) state.player.countryId = deriveCountryId(targetDivW);
        state.player.wage = typeof deal.wage === 'number' ? deal.wage : (state.player.wage || 0);
        state.player.contract = {
          seasonsLeft: deal.seasons || 1,
          totalSeasons: deal.seasons || 1,
          winBonus: typeof deal.winBonus === 'number' ? deal.winBonus : (targetDivW ? getDivisionWinBonus(targetDivW) : 0),
          pointBonus: deal.pointBonus || 0,
          fibaReleaseClause: deal.fibaReleaseClause || 'free'
        };
        state.player.energy = 100;
        state.player.seasonStats = {
          games: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0, mvps: 0, ratingSum: 0
        };
        state.player.fatigueLoad = 0;
        if (deal.type !== 'stay') {
          if (state.player.relations) {
            state.player.relations.coach = 46;
            state.player.relations.team = 42;
          }
          if (Array.isArray(state.player.clubHistory)) {
            state.player.clubHistory.push({
              season: state.season.number,
              teamId: state.player.teamId,
              divisionId: state.player.divisionId
            });
          }
        }
        var teamW = getTeamForState(state, state.player.teamId);
        NSB.core.addNews(
          state,
          '✍️',
          'Época ' + state.season.number + ': contrato assinado com ' + ((teamW && teamW.name) || state.player.teamId) + ' (' + ((targetDivW && targetDivW.name) || '') + ') por €' + deal.wage + '/jogo!'
        );
        this.initSeason(state, state.player.divisionId);
        return;
      }

      // Legacy v2 path (100% preserved behavior)
      state.player.divisionId = deal.divisionId;
      var targetDiv = NSB.data.getDivision(deal.divisionId);
      var existsInDiv = targetDiv.teams.some(function (t) { return t.id === deal.teamId; });
      state.player.teamId = existsInDiv ? deal.teamId : targetDiv.teams[0].id;

      state.player.wage = deal.wage;
      state.player.contract = {
        seasonsLeft: deal.seasons || 1,
        totalSeasons: deal.seasons || 1,
        winBonus: deal.winBonus || targetDiv.winBonus,
        pointBonus: deal.pointBonus || 0,
        fibaReleaseClause: deal.fibaReleaseClause || 'free'
      };
      state.player.energy = 100;
      state.player.seasonStats = {
        games: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0, mvps: 0, ratingSum: 0
      };
      state.player.fatigueLoad = 0;

      if (deal.type !== 'stay') {
        state.player.relations.coach = 46;
        state.player.relations.team = 42;
        state.player.clubHistory.push({
          season: state.season.number,
          teamId: state.player.teamId,
          divisionId: deal.divisionId
        });
      }

      var team = getTeamForState(state, state.player.teamId);
      NSB.core.addNews(
        state,
        '✍️',
        'Época ' + state.season.number + ': contrato assinado com ' + team.name + ' (' + targetDiv.name + ') por €' + deal.wage + '/jogo!'
      );

      this.initSeason(state, deal.divisionId);
    }
  };
  installEuropeOverlapGuard();
  ensureEuroOverlapDilemmaHook();
})(window.NSB);
