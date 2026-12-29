(function (NSB) {
  'use strict';

  var WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  var MONTHS = [
    { name: 'Out', days: 31 },
    { name: 'Nov', days: 30 },
    { name: 'Dez', days: 31 },
    { name: 'Jan', days: 31 },
    { name: 'Fev', days: 28 },
    { name: 'Mar', days: 31 },
    { name: 'Abr', days: 30 },
    { name: 'Mai', days: 31 }
  ];

  var WORLD_MONTHS = [
    { name: 'Set', startDay: 18, days: 13 },
    { name: 'Out', startDay: 1, days: 31 },
    { name: 'Nov', startDay: 1, days: 30 },
    { name: 'Dez', startDay: 1, days: 31 },
    { name: 'Jan', startDay: 1, days: 31 },
    { name: 'Fev', startDay: 1, days: 28 },
    { name: 'Mar', startDay: 1, days: 31 },
    { name: 'Abr', startDay: 1, days: 30 },
    { name: 'Mai', startDay: 1, days: 31 },
    { name: 'Jun', startDay: 1, days: 30 },
    { name: 'Jul', startDay: 1, days: 31 }
  ];

  // Oct 1 = Saturday (index 6) so weekend games feel natural.
  // World timeline also starts on a Saturday: Day 1 = Sáb, 18 Set.
  var SEASON_START_WEEKDAY = 6;

  function clamp(v, min, max) {
    return NSB.core.clamp(v, min, max);
  }

  function isWorld(state) {
    if (NSB.core && typeof NSB.core.isWorldSave === 'function') return NSB.core.isWorldSave(state);
    return Boolean(state && (state.version >= 3 || (state.player && typeof state.player.divisionId === 'string')));
  }

  function formatDay(dayNum, isWorldMode) {
    var d = Math.max(1, Math.round(dayNum || 1));
    var rem = d - 1;
    var weekday = WEEKDAYS[(SEASON_START_WEEKDAY + rem) % 7];
    var months = isWorldMode ? WORLD_MONTHS : MONTHS;
    for (var i = 0; i < months.length; i++) {
      if (rem < months[i].days) {
        return weekday + ', ' + ((months[i].startDay || 1) + rem) + ' ' + months[i].name;
      }
      rem -= months[i].days;
    }
    var last = months[months.length - 1];
    return weekday + ', ' + ((last.startDay || 1) + rem) + ' ' + last.name;
  }

  function formatShortDate(dayNum, isWorldMode) {
    var d = Math.max(1, Math.round(dayNum || 1));
    var rem = d - 1;
    var months = isWorldMode ? WORLD_MONTHS : MONTHS;
    for (var i = 0; i < months.length; i++) {
      if (rem < months[i].days) {
        return ((months[i].startDay || 1) + rem) + ' ' + months[i].name;
      }
      rem -= months[i].days;
    }
    var last = months[months.length - 1];
    return ((last.startDay || 1) + rem) + ' ' + last.name;
  }

  function formatStateDay(state, dayNum) {
    return formatDay(dayNum, isWorld(state));
  }

  function formatStateShortDate(state, dayNum) {
    return formatShortDate(dayNum, isWorld(state));
  }

  /**
   * Single source of truth for in-match energy drain/recovery parameters.
   * Used by both matchEngine.js (live) and preMatchScreen.js (forecast).
   */
  function getMatchEnergyParams(state, opts) {
    opts = opts || {};
    var p = state.player;
    var eff = NSB.core.getEffectiveSkills(state);
    var effSpeed = typeof eff.speed === 'number' ? eff.speed : 30;
    var freshBoost = Boolean(opts.freshBoost !== undefined ? opts.freshBoost : p.freshBoost);
    var loadManagement = Boolean(opts.loadManagement);
    var fatigueLoad = typeof opts.fatigueLoad === 'number' ? opts.fatigueLoad : (p.fatigueLoad || 0);

    var speedFactor = 1 - (effSpeed / 250);
    var freshMult = freshBoost ? 0.60 : 1.0;
    var lmDrainMult = loadManagement ? 0.85 : 1.0;
    var fatigueLoadMult = 1 + clamp(fatigueLoad / 145, 0, 0.48);

    return {
      drainRates: {
        easy: 1.35,
        normal: 1.95,
        hard: 2.50
      },
      speedFactor: speedFactor,
      freshMult: freshMult,
      lmDrainMult: lmDrainMult,
      fatigueLoadMult: fatigueLoadMult,
      physFactor: speedFactor * freshMult * lmDrainMult * fatigueLoadMult,
      benchRecPerMin: freshBoost ? 0.45 : 0.30,
      halftimeRec: freshBoost ? 6 : 3,
      freshBoost: freshBoost,
      fatigueLoad: fatigueLoad
    };
  }

  function estimateMatchEnergy(state, opts) {
    opts = opts || {};
    var p = state.player;
    var workRate = opts.workRate || 'normal';
    var estMinutes = clamp(Math.round(typeof opts.minutes === 'number' ? opts.minutes : 28), 0, 40);
    var params = getMatchEnergyParams(state, opts);
    var startEnergy = Math.round(p.energy);

    if (estMinutes <= 0) {
      return {
        startEnergy: startEnergy,
        rawDrain: 0,
        benchRecovery: 0,
        halftimeRecovery: 0,
        netDrain: 0,
        estEndEnergy: startEnergy,
        params: params
      };
    }

    var rate = params.drainRates[workRate] || params.drainRates.normal;
    var rawDrain = estMinutes * rate * params.physFactor;
    var benchMins = Math.max(0, 40 - estMinutes);
    var benchRecovery = benchMins * params.benchRecPerMin;
    var halftimeRecovery = params.halftimeRec;
    // Match can never push energy above startEnergy
    var netDrain = Math.max(0, Math.round(rawDrain - benchRecovery - halftimeRecovery));
    var estEndEnergy = clamp(startEnergy - netDrain, 5, startEnergy);

    return {
      startEnergy: startEnergy,
      rawDrain: Math.round(rawDrain),
      benchRecovery: Math.round(benchRecovery),
      halftimeRecovery: halftimeRecovery,
      netDrain: netDrain,
      estEndEnergy: estEndEnergy,
      params: params
    };
  }

  function getRestBadgeMeta(restDays) {
    if (restDays <= 0) {
      return { label: 'BACK-TO-BACK (0d)', short: 'B2B 0d', cls: 'pill-red', severity: 'critical' };
    }
    if (restDays === 1) {
      return { label: '1 dia de descanso', short: '1d desc.', cls: 'pill-orange', severity: 'tight' };
    }
    if (restDays === 2) {
      return { label: '2 dias de descanso', short: '2d desc.', cls: 'pill-gold', severity: 'short' };
    }
    if (restDays <= 4) {
      return { label: restDays + ' dias de descanso', short: restDays + 'd desc.', cls: 'pill-cyan', severity: 'normal' };
    }
    return { label: restDays + ' dias de descanso', short: restDays + 'd desc.', cls: 'pill-green', severity: 'long' };
  }

  function getFatigueTier(load) {
    var v = clamp(Math.round(load || 0), 0, 100);
    if (v >= 75) return { value: v, label: 'SOBRECARGA', cls: 'pill-red', color: 'var(--red)', multPct: Math.round(clamp(v / 145, 0, 0.48) * 100) };
    if (v >= 50) return { value: v, label: 'CARGA ALTA', cls: 'pill-orange', color: 'var(--orange)', multPct: Math.round(clamp(v / 145, 0, 0.48) * 100) };
    if (v >= 25) return { value: v, label: 'MODERADA', cls: 'pill-gold', color: 'var(--gold-dark)', multPct: Math.round(clamp(v / 145, 0, 0.48) * 100) };
    return { value: v, label: 'FRESCO', cls: 'pill-green', color: 'var(--green)', multPct: Math.round(clamp(v / 145, 0, 0.48) * 100) };
  }

  /**
   * Computes natural + lifestyle + trainer recovery over `restDays` full days off.
   */
  function computeRestRecovery(state, restDays) {
    var rd = Math.max(0, Math.round(restDays || 0));
    var passiveEnergyFull = NSB.core.getPassiveEnergyRecovery ? NSB.core.getPassiveEnergyRecovery(state) : 0;
    var passiveLoadFull = NSB.core.getPassiveFatigueClear ? NSB.core.getPassiveFatigueClear(state) : 0;
    var hasJet = state.player.inventory &&
      Array.isArray(state.player.inventory.lifestyleOwned) &&
      state.player.inventory.lifestyleOwned.indexOf('private-jet') !== -1;

    // Diminishing-but-meaningful natural rest curve
    var baseEnergy = 0;
    var baseLoadClear = 0;
    var b2bLoadPenalty = 0;
    if (rd <= 0) {
      baseEnergy = 0;
      baseLoadClear = 0;
      b2bLoadPenalty = hasJet ? 2 : 8;
    } else if (rd === 1) {
      baseEnergy = 7;
      baseLoadClear = 4;
    } else if (rd === 2) {
      baseEnergy = 14;
      baseLoadClear = 9;
    } else if (rd === 3) {
      baseEnergy = 22;
      baseLoadClear = 15;
    } else if (rd === 4) {
      baseEnergy = 29;
      baseLoadClear = 21;
    } else if (rd === 5) {
      baseEnergy = 36;
      baseLoadClear = 27;
    } else {
      baseEnergy = Math.min(50, 42 + (rd - 6) * 4);
      baseLoadClear = Math.min(44, 33 + (rd - 6) * 5);
    }

    // Back-to-backs halve passive bonuses (still valuable!), normal breaks apply full bonus
    var passiveMult = rd <= 0 ? (hasJet ? 0.75 : 0.5) : 1.0;
    var passiveEnergy = Math.round(passiveEnergyFull * passiveMult);
    var passiveLoadClear = Math.round(passiveLoadFull * passiveMult);

    return {
      restDays: rd,
      baseEnergy: baseEnergy,
      passiveEnergy: passiveEnergy,
      totalEnergy: baseEnergy + passiveEnergy,
      baseLoadClear: baseLoadClear,
      passiveLoadClear: passiveLoadClear,
      totalLoadClear: baseLoadClear + passiveLoadClear,
      b2bLoadPenalty: b2bLoadPenalty,
      meta: getRestBadgeMeta(rd)
    };
  }

  /**
   * Generates a realistic season calendar (14 league rounds with natural variation:
   * midweek 3-day gaps, standard 4-5 day gaps, occasional 6-day full weeks and tight 2-day gaps).
   */
  function generateRoundDays(numRounds) {
    var days = [];
    var cur = 1; // Day 1 = Sáb, 1 Out
    for (var i = 0; i < numRounds; i++) {
      days.push(cur);
      if (i < numRounds - 1) {
        // Guaranteed realistic mix across the season
        var r = Math.random();
        var gap;
        if (r < 0.16) gap = 2;      // 1 rest day (tight turnaround!)
        else if (r < 0.34) gap = 3; // 2 rest days (midweek game)
        else if (r < 0.74) gap = 4; // 3 rest days (standard)
        else if (r < 0.90) gap = 5; // 4 rest days (comfortable week)
        else gap = 6;               // 5 rest days (long rest)
        cur += gap;
      }
    }
    return days;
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

  function isWeekendDay(dayNum) {
    var wd = (SEASON_START_WEEKDAY + (dayNum - 1)) % 7;
    return wd === 5 || wd === 6 || wd === 0; // Sex / Sáb / Dom
  }

  function snapGapToWeekend(curDay, gap) {
    if (isWeekendDay(curDay + gap)) return gap;
    var deltas = [-1, 1, -2, 2];
    for (var i = 0; i < deltas.length; i++) {
      var candidate = gap + deltas[i];
      if (candidate < 3 || candidate > 7) continue;
      if (isWeekendDay(curDay + candidate)) return candidate;
    }
    return gap;
  }

  /**
   * Deterministic Stage 2.2 world calendar generator (Sep 18 -> Jun 30 timeline).
   * Starts on Day 15 (Sáb, 2 Out) and never uses Math.random().
   */
  function generateWorldRoundDays(totalRounds, rules, seed) {
    var n = Math.max(1, Math.round(totalRounds || 14));
    var rand = mulberry32(seed || 2026);
    var days = [];
    var cur = 15; // Sáb, 2 Out
    var i;
    var gap;

    if (n <= 20) {
      // Compact 1x cadence: 4-7 day gaps, gently snapped toward Fri/Sat/Sun
      for (i = 0; i < n; i++) {
        days.push(cur);
        if (i < n - 1) {
          var r = rand();
          if (r < 0.15) gap = 4;
          else if (r < 0.40) gap = 5;
          else if (r < 0.75) gap = 6;
          else gap = 7;
          gap = snapGapToWeekend(cur, gap);
          if (gap < 3) gap = 3;
          if (gap > 7) gap = 7;
          cur += gap;
        }
      }
    } else {
      // Full 2x cadence: spread from Day 15 toward ~Day 220, never past Day 225
      var avgGap = Math.max(3, Math.min(6, Math.floor(205 / Math.max(1, n - 1))));
      var minGap = Math.max(3, avgGap - 1);
      var maxGap = Math.min(7, avgGap + 1);
      for (i = 0; i < n; i++) {
        days.push(cur);
        if (i < n - 1) {
          var gapsLeft = n - 1 - i;
          var maxAllowed = 225 - (gapsLeft - 1) * minGap - cur;
          var upper = Math.min(maxGap, maxAllowed);
          if (upper < minGap) upper = minGap;
          gap = minGap + Math.floor(rand() * (upper - minGap + 1));
          if (gap < 3) gap = 3;
          if (gap > 7) gap = 7;
          if (cur + gap > 225) {
            gap = Math.max(1, 225 - cur);
          }
          cur += gap;
        }
      }
    }
    return days;
  }

  function hashStr(str) {
    var s = String(str === null || typeof str === 'undefined' ? '' : str);
    var h = 0;
    for (var i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function getWorldSeed(state) {
    var seasonNumber = state && state.season && typeof state.season.number === 'number' ? state.season.number : 1;
    var divisionId = state && state.player ? state.player.divisionId : '';
    return seasonNumber * 7919 + hashStr(divisionId);
  }

  function matchLeagueId(league, leagueId) {
    if (!league || !leagueId) return false;
    return league.id === leagueId ||
      league.divisionId === leagueId ||
      league.leagueId === leagueId ||
      league.key === leagueId;
  }

  function resolveActiveLeague(state) {
    if (!state) return null;
    if (state.league && typeof state.league === 'object') return state.league;
    if (state.activeLeague && typeof state.activeLeague === 'object') return state.activeLeague;
    var player = state.player || {};
    var leagueId = player.divisionId || player.leagueId || state.activeLeagueId || null;
    var containers = [state.season, state.world, state];
    for (var c = 0; c < containers.length; c++) {
      var w = containers[c];
      if (!w || typeof w !== 'object') continue;
      var singles = [w.currentLeague, w.league, w.activeLeague];
      for (var s = 0; s < singles.length; s++) {
        var single = singles[s];
        if (single && typeof single === 'object' && (!leagueId || matchLeagueId(single, leagueId))) {
          return single;
        }
      }
      var coll = w.leagues || w.divisions;
      if (Array.isArray(coll)) {
        for (var i = 0; i < coll.length; i++) {
          var lg = coll[i];
          if (lg && typeof lg === 'object' && matchLeagueId(lg, leagueId)) return lg;
        }
      } else if (coll && typeof coll === 'object') {
        if (leagueId && coll[leagueId] && typeof coll[leagueId] === 'object') return coll[leagueId];
        var keys = Object.keys(coll);
        for (var k = 0; k < keys.length; k++) {
          var item = coll[keys[k]];
          if (item && typeof item === 'object' && (matchLeagueId(item, leagueId) || (!leagueId && keys.length === 1))) {
            return item;
          }
        }
      }
    }
    if (player.league && typeof player.league === 'object') return player.league;
    return null;
  }

  function resolveScheduleRules(state, league) {
    if (league && league.scheduleRules) return league.scheduleRules;
    if (state && state.scheduleRules) return state.scheduleRules;
    if (state && state.season && state.season.scheduleRules) return state.season.scheduleRules;
    if (state && state.world && state.world.scheduleRules) return state.world.scheduleRules;
    if (state && state.settings && state.settings.scheduleRules) return state.settings.scheduleRules;
    return null;
  }

  function pickIdFrom(obj, keys) {
    if (!obj || typeof obj !== 'object') return '';
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (typeof v === 'string' && v) return v;
      if (typeof v === 'number' && isFinite(v)) return String(v);
      if (v && typeof v === 'object' && v.id !== null && typeof v.id !== 'undefined') return String(v.id);
    }
    return '';
  }

  function getMatchTeamIds(match) {
    return {
      homeId: pickIdFrom(match, ['homeId', 'homeTeamId', 'home']),
      awayId: pickIdFrom(match, ['awayId', 'awayTeamId', 'away'])
    };
  }

  function findPlayerMatchInRound(round, pid) {
    if (!round) return null;
    var list = null;
    if (Array.isArray(round)) list = round;
    else if (Array.isArray(round.matches)) list = round.matches;
    else if (Array.isArray(round.games)) list = round.games;
    else if (Array.isArray(round.fixtures)) list = round.fixtures;
    if (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (!m) continue;
        var ids = getMatchTeamIds(m);
        if (ids.homeId === pid || ids.awayId === pid) return m;
      }
      return null;
    }
    var direct = getMatchTeamIds(round);
    if (direct.homeId === pid || direct.awayId === pid) return round;
    return null;
  }

  function normalizeCompetitionName(comp) {
    var s = comp ? String(comp).trim().toLowerCase() : '';
    return s || 'cup';
  }

  var SPECIAL_COMP_LABELS = {
    cup: 'TAÇA',
    intl: 'FIBA',
    supercup: 'SUPERCUP',
    euroleague: 'EUROLEAGUE',
    playoffs: 'PLAYOFFS'
  };

  function getPendingSpecialDetails(pending, pid) {
    var isStr = typeof pending === 'string';
    var src = pending;
    if (!isStr && pending && typeof pending === 'object' && pending.match && typeof pending.match === 'object') {
      src = pending.match;
    }
    var competition = normalizeCompetitionName(
      isStr ? pending :
        ((pending && (pending.competition || pending.type || pending.kind || pending.comp)) ||
          (src && src.competition) || 'cup')
    );
    var ids = getMatchTeamIds(src);
    if (!ids.homeId && !ids.awayId && pending && pending !== src) {
      ids = getMatchTeamIds(pending);
    }
    if (pending && typeof pending === 'object' && (!ids.homeId || !ids.awayId)) {
      var opp = pickIdFrom(pending, ['opponentId', 'opponent']);
      if (opp) {
        var isHome = pending.isHome === true || pending.home === true;
        if (isHome) {
          ids = { homeId: ids.homeId || pid || '', awayId: ids.awayId || opp };
        } else {
          ids = { homeId: ids.homeId || opp, awayId: ids.awayId || pid || '' };
        }
      }
    }
    var label = '';
    if (isStr) {
      label = SPECIAL_COMP_LABELS[competition] || competition.toUpperCase();
    } else if (pending && typeof pending === 'object') {
      if (typeof pending.label === 'string' && pending.label) label = pending.label;
      else if (typeof pending.title === 'string' && pending.title) label = pending.title;
      else if (typeof pending.name === 'string' && pending.name) label = pending.name;
      else if (typeof pending.roundLabel === 'string' && pending.roundLabel) label = pending.roundLabel;
      else if (typeof pending.stageLabel === 'string' && pending.stageLabel) label = pending.stageLabel;
      else {
        var base = SPECIAL_COMP_LABELS[competition] || competition.toUpperCase();
        var stage = pending.stage || pending.roundName || pending.round || pending.phase;
        label = (typeof stage === 'string' && stage)
          ? base + ' · ' + stage.toUpperCase()
          : base;
      }
    }
    return { competition: competition, label: String(label || ''), ids: ids };
  }

  NSB.systems.calendar = {
    formatDay: formatDay,
    formatShortDate: formatShortDate,
    formatStateDay: formatStateDay,
    formatStateShortDate: formatStateShortDate,
    generateWorldRoundDays: generateWorldRoundDays,
    getMatchEnergyParams: getMatchEnergyParams,
    estimateMatchEnergy: estimateMatchEnergy,
    getRestBadgeMeta: getRestBadgeMeta,
    getFatigueTier: getFatigueTier,
    computeRestRecovery: computeRestRecovery,

    initSeasonCalendar: function (state) {
      if (isWorld(state)) {
        var season = state.season;
        var league = resolveActiveLeague(state);
        var worldRounds = (season.fixtures && season.fixtures.length) || (league && league.totalRounds) || 14;
        var worldDays;
        if (league && Array.isArray(league.roundDays) && league.roundDays.length) {
          worldDays = league.roundDays.slice();
        } else {
          worldDays = generateWorldRoundDays(worldRounds, resolveScheduleRules(state, league), getWorldSeed(state));
          if (league) league.roundDays = worldDays.slice();
        }
        season.calendar = {
          isWorld: true,
          seasonStartDay: 1,
          currentDay: worldDays[0] || 15,
          lastMatchDay: null,
          lastRestDays: null,
          roundDays: worldDays,
          specialMatchDay: null
        };
        season.currentDay = season.calendar.currentDay;
        return season.calendar;
      }

      var numRounds = (state.season.fixtures && state.season.fixtures.length) || 14;
      var roundDays = generateRoundDays(numRounds);
      state.season.calendar = {
        currentDay: roundDays[0] || 1,
        lastMatchDay: null,
        lastRestDays: null,
        roundDays: roundDays,
        specialMatchDay: null
      };
      return state.season.calendar;
    },

    ensureCalendar: function (state) {
      if (!state.season) return null;
      if (!state.season.calendar || !Array.isArray(state.season.calendar.roundDays) || !state.season.calendar.roundDays.length) {
        this.initSeasonCalendar(state);
        // Align currentDay roughly to current round on migrated saves
        var cal = state.season.calendar;
        var rIdx = clamp(state.season.round || 0, 0, cal.roundDays.length - 1);
        cal.currentDay = cal.roundDays[rIdx];
        cal.lastMatchDay = rIdx > 0 ? cal.roundDays[rIdx - 1] : null;
        if (isWorld(state)) {
          state.season.currentDay = cal.currentDay;
        }
      } else if (isWorld(state)) {
        var existing = state.season.calendar;
        if (!existing.isWorld) existing.isWorld = true;
        if (typeof existing.seasonStartDay !== 'number') existing.seasonStartDay = 1;
        if (typeof existing.currentDay !== 'number') {
          var idx = clamp(state.season.round || 0, 0, existing.roundDays.length - 1);
          existing.currentDay = existing.roundDays[idx];
        }
        state.season.currentDay = existing.currentDay;
      }
      return state.season.calendar;
    },

    /**
     * Keeps the season calendar aligned after a mid-season transfer (even if the new
     * league has a different number of rounds or a Cup special match was cleared).
     */
    syncCalendarForLeague: function (state, league) {
      var cal = this.ensureCalendar(state);
      var world = isWorld(state);
      var totalRounds = (league && league.totalRounds) || (state.season.fixtures && state.season.fixtures.length) || 14;
      var curRound = clamp((league && typeof league.round === 'number' ? league.round : state.season.round) || 0, 0, Math.max(0, totalRounds - 1));

      if (world) {
        var wasWorld = Boolean(cal.isWorld);
        cal.isWorld = true;
        cal.seasonStartDay = 1;
        if (league && Array.isArray(league.roundDays) && league.roundDays.length === totalRounds) {
          cal.roundDays = league.roundDays.slice();
        } else if (!wasWorld || !Array.isArray(cal.roundDays) || cal.roundDays.length !== totalRounds) {
          var worldDays = generateWorldRoundDays(totalRounds, resolveScheduleRules(state, league), getWorldSeed(state));
          cal.roundDays = worldDays;
          if (league) league.roundDays = worldDays.slice();
        }
      } else if (!Array.isArray(cal.roundDays) || cal.roundDays.length !== totalRounds) {
        var anchorDay = typeof cal.currentDay === 'number' ? cal.currentDay : 1;
        var days = new Array(totalRounds);
        days[curRound] = Math.max(1, anchorDay);
        // Backfill earlier rounds cleanly (3-4 day spacing, min day 1)
        for (var b = curRound - 1; b >= 0; b--) {
          days[b] = Math.max(1, days[b + 1] - 4);
        }
        // Generate upcoming rounds forward from anchor
        var cur = days[curRound];
        for (var f = curRound + 1; f < totalRounds; f++) {
          var r = Math.random();
          var gap = r < 0.16 ? 2 : (r < 0.34 ? 3 : (r < 0.74 ? 4 : (r < 0.90 ? 5 : 6)));
          cur += gap;
          days[f] = cur;
        }
        cal.roundDays = days;
      }

      if (!state.season.pendingSpecialMatch) {
        cal.specialMatchDay = null;
        var nextLeagueDay = cal.roundDays[curRound] || cal.currentDay;
        if (typeof cal.lastMatchDay === 'number' && nextLeagueDay <= cal.lastMatchDay) {
          nextLeagueDay = cal.lastMatchDay + 1;
        }
        cal.currentDay = nextLeagueDay;
      }

      if (world) {
        state.season.currentDay = cal.currentDay;
      }

      return cal;
    },

    /**
     * Slots a Cup or International fixture into the congested midweek gap
     * between the round just completed and the upcoming league round.
     */
    scheduleSpecialMatchDay: function (state, competition) {
      var cal = this.ensureCalendar(state);
      var prevRoundIdx = Math.max(0, (state.season.round || 1) - 1);
      var nextRoundIdx = Math.min(cal.roundDays.length - 1, state.season.round || 0);
      var prevDay = cal.roundDays[prevRoundIdx] || cal.currentDay;
      var nextDay = cal.roundDays[nextRoundIdx] || (prevDay + 4);

      // Ensure at least a tight midweek slot exists (1 or 2 days after prev game)
      // If the gap was < 4 days, push subsequent league rounds minimally so dates never collide!
      var targetOffset = 2;
      var minAfter = 2; // 1 rest day between special match and next league game
      var desiredGap = targetOffset + minAfter;
      var currentGap = nextDay - prevDay;

      if (currentGap < desiredGap) {
        var shift = desiredGap - currentGap;
        for (var i = nextRoundIdx; i < cal.roundDays.length; i++) {
          cal.roundDays[i] += shift;
        }
        var activeLg = state.season && state.season.leagues ? state.season.leagues[String(state.player && state.player.divisionId)] : null;
        if (activeLg && Array.isArray(activeLg.roundDays)) {
          for (var j = nextRoundIdx; j < activeLg.roundDays.length; j++) {
            activeLg.roundDays[j] += shift;
          }
        }
        nextDay = cal.roundDays[nextRoundIdx];
      }

      // Authentic congested week: Cup/Intl sits tight between league games!
      cal.specialMatchDay = prevDay + Math.min(targetOffset, Math.floor((nextDay - prevDay) / 2));
      return cal.specialMatchDay;
    },

    getNextFixtureDay: function (state) {
      var cal = this.ensureCalendar(state);
      if (state.season.pendingSpecialMatch) {
        var pendingSpecial = state.season.pendingSpecialMatch;
        if (typeof pendingSpecial.day === 'number' && isFinite(pendingSpecial.day)) {
          return pendingSpecial.day;
        }
        if (typeof cal.specialMatchDay === 'number' && isFinite(cal.specialMatchDay)) {
          return cal.specialMatchDay;
        }
      }
      if (state.season.finished) return cal.currentDay;
      var idx = clamp(state.season.round || 0, 0, cal.roundDays.length - 1);
      return cal.roundDays[idx];
    },

    /**
     * Unified upcoming player fixtures preview in strict chronological order.
     * Works for both World v3 and legacy v2 saves.
     */
    getUpcomingSchedule: function (state, limit) {
      var cal = this.ensureCalendar(state);
      if (!cal || !state || !state.season) return [];
      var world = isWorld(state);
      var lim = Math.round(typeof limit === 'number' && isFinite(limit) ? limit : 4);
      lim = clamp(lim, 1, 12);
      var entries = [];
      var p = state.player || {};
      var pid = typeof p.teamId !== 'undefined' && p.teamId !== null ? String(p.teamId) : '';
      var prevDay = typeof cal.lastMatchDay === 'number' ? cal.lastMatchDay : null;

      function addEntry(day, competition, label, ids, roundIndex, explicitIsHome) {
        if (entries.length >= lim) return;
        var d = typeof day === 'number' ? day : 15;
        var isHome = typeof explicitIsHome === 'boolean' ? explicitIsHome : (ids.homeId === pid);
        var restDays = prevDay === null ? null : Math.max(0, d - prevDay - 1);
        var restMeta = restDays === null ? null : getRestBadgeMeta(restDays);
        entries.push({
          day: d,
          dateLabel: formatDay(d, world),
          shortDate: formatShortDate(d, world),
          restDays: restDays,
          restMeta: restMeta,
          competition: competition,
          label: label,
          homeId: ids.homeId,
          awayId: ids.awayId,
          isHome: isHome,
          opponentId: isHome ? ids.awayId : ids.homeId,
          roundIndex: roundIndex,
          isNext: entries.length === 0
        });
        prevDay = d;
      }

      function formatPendingSpecialLabel(comp, pending, fallback) {
        if (comp === 'supercup') {
          var scStage = pending.stageName || (pending.isFinal ? 'FINAL' : 'Meias-Finais');
          return 'Supertaça · ' + scStage;
        }
        if (comp === 'playoffs') {
          var poStage = pending.stageName || 'Playoffs';
          var poLabel = 'Playoffs · ' + poStage;
          if (pending.bestOf > 1 && pending.gameNum) poLabel += ' · Jogo ' + pending.gameNum;
          return poLabel;
        }
        if (comp === 'cup' && world) {
          var seasonCup = state.season && state.season.cup;
          var isSixStage = Boolean(pending.stageName) || (pending.stageIndex >= 3) ||
            Boolean(seasonCup && seasonCup.stageNames && seasonCup.stageNames.length >= 6);
          if (isSixStage) {
            var cupStage = pending.stageName ||
              (seasonCup && seasonCup.stageNames && seasonCup.stageNames[pending.stageIndex]) || 'Taça';
            var cupName = pending.competitionName || (seasonCup && seasonCup.title) || 'Taça Nacional';
            return cupName + ' · ' + cupStage;
          }
        }
        return fallback || (pending && pending.label) || comp;
      }

      var candidates = [];
      var order = 0;

      if (state.season.pendingSpecialMatch) {
        var pending = state.season.pendingSpecialMatch;
        var special = null;
        try {
          special = getPendingSpecialDetails(pending, pid);
        } catch (e) {
          special = null;
        }
        if (!special) {
          special = {
            competition: pending.competition,
            label: pending.label || '',
            ids: { homeId: pending.homeId, awayId: pending.awayId }
          };
        }
        var pendingComp = pending.competition || special.competition || 'cup';
        var specialComp = pendingComp;
        if (pendingComp !== 'playoffs' && pendingComp !== 'supercup' && pendingComp !== 'cup' && special.competition) {
          specialComp = special.competition;
        }
        var specialDay = (typeof pending.day === 'number' && isFinite(pending.day))
          ? pending.day
          : (typeof cal.specialMatchDay === 'number' ? cal.specialMatchDay : cal.currentDay);
        var specialIsHome = (pending && typeof pending.isHome === 'boolean') ? pending.isHome : undefined;
        var specialIds = special && special.ids ? special.ids : { homeId: pending.homeId, awayId: pending.awayId };
        var specialLabel = formatPendingSpecialLabel(pendingComp, pending, special && special.label);
        candidates.push({
          day: specialDay,
          competition: specialComp,
          label: specialLabel,
          ids: specialIds,
          roundIndex: null,
          isHome: specialIsHome,
          priority: 0,
          order: order++
        });
      }

      // Interleave the next European club match chronologically with domestic league fixtures
      var euroMatch = null;
      if (world && state.season.europe && NSB.systems && NSB.systems.europe &&
          typeof NSB.systems.europe.getNextPlayerEuroMatch === 'function') {
        try {
          euroMatch = NSB.systems.europe.getNextPlayerEuroMatch(state, Infinity);
        } catch (eEuro) {
          euroMatch = null;
        }
      }
      if (euroMatch && typeof euroMatch.day === 'number' && isFinite(euroMatch.day)) {
        var euroIds = { homeId: euroMatch.homeId, awayId: euroMatch.awayId };
        var euroComp = normalizeCompetitionName(euroMatch.competition || 'euroleague');
        var euroLabel = formatPendingSpecialLabel(euroComp, euroMatch, euroMatch.label || euroMatch.compName || euroComp);
        var duplicateEuro = false;
        if (state.season.pendingSpecialMatch) {
          var pp = state.season.pendingSpecialMatch;
          if (pp && normalizeCompetitionName(pp.competition) === euroComp &&
              String(pp.homeId) === String(euroIds.homeId) &&
              String(pp.awayId) === String(euroIds.awayId) &&
              typeof pp.day === 'number' && isFinite(pp.day) && pp.day === euroMatch.day) {
            duplicateEuro = true;
          }
        }
        if (!duplicateEuro) {
          candidates.push({
            day: euroMatch.day,
            competition: euroComp,
            label: euroLabel,
            ids: euroIds,
            roundIndex: null,
            isHome: typeof euroMatch.isHome === 'boolean' ? euroMatch.isHome : undefined,
            priority: 1,
            order: order++
          });
        }
      }

      var fixtures = state.season.fixtures;
      if (Array.isArray(fixtures)) {
        var startRound = typeof state.season.round === 'number' ? Math.max(0, Math.round(state.season.round)) : 0;
        for (var r = startRound; r < fixtures.length; r++) {
          var match = findPlayerMatchInRound(fixtures[r], pid);
          if (!match) continue;
          var day = Array.isArray(cal.roundDays) ? cal.roundDays[r] : null;
          if (typeof day !== 'number') continue;
          var ids = getMatchTeamIds(match);
          var comp = match && match.competition ? normalizeCompetitionName(match.competition) : 'league';
          candidates.push({
            day: day,
            competition: comp,
            label: 'J' + (r + 1),
            ids: ids,
            roundIndex: r,
            isHome: undefined,
            priority: 2,
            order: order++
          });
        }
      }

      candidates.sort(function (a, b) {
        var da = typeof a.day === 'number' && isFinite(a.day) ? a.day : 15;
        var db = typeof b.day === 'number' && isFinite(b.day) ? b.day : 15;
        if (da !== db) return da - db;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.order - b.order;
      });

      for (var ci = 0; ci < candidates.length && entries.length < lim; ci++) {
        var c = candidates[ci];
        addEntry(c.day, c.competition, c.label, c.ids, c.roundIndex, c.isHome);
      }

      return entries;
    },

    /**
     * Gives UI screens complete context on current fixture date, rest since last match,
     * and the upcoming turnaround *after* the current fixture!
     */
    getScheduleInfo: function (state) {
      var cal = this.ensureCalendar(state);
      var world = isWorld(state);
      var curDay = this.getNextFixtureDay(state);
      var lastDay = typeof cal.lastMatchDay === 'number' ? cal.lastMatchDay : null;
      var restSinceLast = lastDay === null ? null : Math.max(0, curDay - lastDay - 1);

      // Peek at the match *after* the current one so players can plan Load Management / Physio!
      var afterDay = null;
      var afterRestDays = null;
      if (state.season.pendingSpecialMatch) {
        var rIdx = state.season.round || 0;
        if (rIdx < cal.roundDays.length) {
          afterDay = cal.roundDays[rIdx];
          afterRestDays = Math.max(0, afterDay - curDay - 1);
        }
      } else {
        var nextIdx = (state.season.round || 0) + 1;
        if (nextIdx < cal.roundDays.length) {
          afterDay = cal.roundDays[nextIdx];
          afterRestDays = Math.max(0, afterDay - curDay - 1);
        }
      }

      return {
        currentDay: curDay,
        dateLabel: formatDay(curDay, world),
        shortDate: formatShortDate(curDay, world),
        lastMatchDay: lastDay,
        restSinceLast: restSinceLast,
        restSinceLastMeta: restSinceLast === null ? null : getRestBadgeMeta(restSinceLast),
        afterDay: afterDay,
        afterDateLabel: afterDay === null ? null : formatDay(afterDay, world),
        afterShortDate: afterDay === null ? null : formatShortDate(afterDay, world),
        afterRestDays: afterRestDays,
        afterRestMeta: afterRestDays === null ? null : getRestBadgeMeta(afterRestDays),
        previewRecovery: afterRestDays === null ? null : computeRestRecovery(state, afterRestDays)
      };
    },

    /**
     * Called at the end of a match (AFTER recordRoundResults / recordSpecialMatchResult has
     * already incremented season.round or cleared pendingSpecialMatch / queued a special match!).
     * Advances currentDay to the next fixture and applies rest-day recovery transparently.
     */
    advanceToNextMatch: function (state, playedDay) {
      var cal = this.ensureCalendar(state);
      var world = isWorld(state);
      var p = state.player;
      var prevDay = typeof playedDay === 'number' ? playedDay : cal.currentDay;
      cal.lastMatchDay = prevDay;

      var isSeasonDone = Boolean(state.season.finished);
      var rawNextDay = isSeasonDone ? (prevDay + 3) : this.getNextFixtureDay(state);
      var isOutOfOrder = !isSeasonDone && rawNextDay <= prevDay;
      var nextDay = isOutOfOrder ? prevDay : rawNextDay;

      var restDays = Math.max(0, nextDay - prevDay - 1);
      cal.currentDay = nextDay;
      cal.lastRestDays = isOutOfOrder ? null : restDays;
      if (state.season) state.season.currentDay = cal.currentDay;

      var rec = isOutOfOrder
        ? {
          restDays: 0,
          baseEnergy: 0,
          passiveEnergy: 0,
          totalEnergy: 0,
          baseLoadClear: 0,
          passiveLoadClear: 0,
          totalLoadClear: 0,
          b2bLoadPenalty: 0,
          meta: { label: 'Sobreposição de calendário', short: 'Sobrep.', cls: 'pill-cyan', severity: 'normal' }
        }
        : computeRestRecovery(state, restDays);
      var energyBeforeRest = Math.round(p.energy);
      var loadBeforeRest = Math.round(p.fatigueLoad || 0);

      if (!isSeasonDone && !isOutOfOrder) {
        p.energy = clamp(p.energy + rec.totalEnergy, 5, 100);
        p.fatigueLoad = clamp((p.fatigueLoad || 0) - rec.totalLoadClear + rec.b2bLoadPenalty, 0, 100);
      }

      var energyAfterRest = Math.round(p.energy);
      var loadAfterRest = Math.round(p.fatigueLoad || 0);

      return {
        playedDay: prevDay,
        playedDateLabel: formatDay(prevDay, world),
        nextDay: nextDay,
        nextDateLabel: isSeasonDone ? 'Fim de Época' : formatDay(nextDay, world),
        isSeasonDone: isSeasonDone,
        restDays: restDays,
        restMeta: rec.meta,
        baseEnergy: rec.baseEnergy,
        passiveEnergy: rec.passiveEnergy,
        totalEnergyRec: rec.totalEnergy,
        actualEnergyGain: energyAfterRest - energyBeforeRest,
        baseLoadClear: rec.baseLoadClear,
        passiveLoadClear: rec.passiveLoadClear,
        b2bLoadPenalty: rec.b2bLoadPenalty,
        actualLoadDelta: loadAfterRest - loadBeforeRest,
        energyBeforeRest: energyBeforeRest,
        energyAfterRest: energyAfterRest,
        loadBeforeRest: loadBeforeRest,
        loadAfterRest: loadAfterRest
      };
    }
  };
})(window.NSB);
