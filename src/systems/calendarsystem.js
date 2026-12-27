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

  // Oct 1 = Saturday (index 6) so weekend games feel natural
  var SEASON_START_WEEKDAY = 6;

  function clamp(v, min, max) {
    return NSB.core.clamp(v, min, max);
  }

  function formatDay(dayNum) {
    var d = Math.max(1, Math.round(dayNum || 1));
    var rem = d - 1;
    var weekday = WEEKDAYS[(SEASON_START_WEEKDAY + rem) % 7];
    for (var i = 0; i < MONTHS.length; i++) {
      if (rem < MONTHS[i].days) {
        return weekday + ', ' + (rem + 1) + ' ' + MONTHS[i].name;
      }
      rem -= MONTHS[i].days;
    }
    var last = MONTHS[MONTHS.length - 1];
    return weekday + ', ' + (rem + 1) + ' ' + last.name;
  }

  function formatShortDate(dayNum) {
    var d = Math.max(1, Math.round(dayNum || 1));
    var rem = d - 1;
    for (var i = 0; i < MONTHS.length; i++) {
      if (rem < MONTHS[i].days) {
        return (rem + 1) + ' ' + MONTHS[i].name;
      }
      rem -= MONTHS[i].days;
    }
    var last = MONTHS[MONTHS.length - 1];
    return (rem + 1) + ' ' + last.name;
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

  NSB.systems.calendar = {
    formatDay: formatDay,
    formatShortDate: formatShortDate,
    getMatchEnergyParams: getMatchEnergyParams,
    estimateMatchEnergy: estimateMatchEnergy,
    getRestBadgeMeta: getRestBadgeMeta,
    getFatigueTier: getFatigueTier,
    computeRestRecovery: computeRestRecovery,

    initSeasonCalendar: function (state) {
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
      }
      return state.season.calendar;
    },

    /**
     * Keeps the season calendar aligned after a mid-season transfer (even if the new
     * league has a different number of rounds or a Cup special match was cleared).
     */
    syncCalendarForLeague: function (state, league) {
      var cal = this.ensureCalendar(state);
      var totalRounds = (league && league.totalRounds) || (state.season.fixtures && state.season.fixtures.length) || 14;
      var curRound = clamp((league && typeof league.round === 'number' ? league.round : state.season.round) || 0, 0, Math.max(0, totalRounds - 1));

      if (!Array.isArray(cal.roundDays) || cal.roundDays.length !== totalRounds) {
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
      var targetOffset = competition === 'intl' ? 2 : 2;
      var minAfter = 2; // 1 rest day between special match and next league game
      var desiredGap = targetOffset + minAfter;
      var currentGap = nextDay - prevDay;

      if (currentGap < desiredGap) {
        var shift = desiredGap - currentGap;
        for (var i = nextRoundIdx; i < cal.roundDays.length; i++) {
          cal.roundDays[i] += shift;
        }
        nextDay = cal.roundDays[nextRoundIdx];
      }

      // Authentic congested week: Cup/Intl sits tight between league games!
      cal.specialMatchDay = prevDay + Math.min(targetOffset, Math.floor((nextDay - prevDay) / 2));
      return cal.specialMatchDay;
    },

    getNextFixtureDay: function (state) {
      var cal = this.ensureCalendar(state);
      if (state.season.pendingSpecialMatch && typeof cal.specialMatchDay === 'number') {
        return cal.specialMatchDay;
      }
      if (state.season.finished) return cal.currentDay;
      var idx = clamp(state.season.round || 0, 0, cal.roundDays.length - 1);
      return cal.roundDays[idx];
    },

    /**
     * Gives UI screens complete context on current fixture date, rest since last match,
     * and the upcoming turnaround *after* the current fixture!
     */
    getScheduleInfo: function (state) {
      var cal = this.ensureCalendar(state);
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
        dateLabel: formatDay(curDay),
        shortDate: formatShortDate(curDay),
        lastMatchDay: lastDay,
        restSinceLast: restSinceLast,
        restSinceLastMeta: restSinceLast === null ? null : getRestBadgeMeta(restSinceLast),
        afterDay: afterDay,
        afterDateLabel: afterDay === null ? null : formatDay(afterDay),
        afterShortDate: afterDay === null ? null : formatShortDate(afterDay),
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
      var p = state.player;
      var prevDay = typeof playedDay === 'number' ? playedDay : cal.currentDay;
      cal.lastMatchDay = prevDay;

      var isSeasonDone = Boolean(state.season.finished);
      var nextDay = isSeasonDone ? (prevDay + 3) : this.getNextFixtureDay(state);
      if (nextDay <= prevDay) {
        nextDay = prevDay + 1;
      }

      var restDays = Math.max(0, nextDay - prevDay - 1);
      cal.currentDay = nextDay;
      cal.lastRestDays = restDays;

      var rec = computeRestRecovery(state, restDays);
      var energyBeforeRest = Math.round(p.energy);
      var loadBeforeRest = Math.round(p.fatigueLoad || 0);

      if (!isSeasonDone) {
        p.energy = clamp(p.energy + rec.totalEnergy, 5, 100);
        p.fatigueLoad = clamp((p.fatigueLoad || 0) - rec.totalLoadClear + rec.b2bLoadPenalty, 0, 100);
      }

      var energyAfterRest = Math.round(p.energy);
      var loadAfterRest = Math.round(p.fatigueLoad || 0);

      return {
        playedDay: prevDay,
        playedDateLabel: formatDay(prevDay),
        nextDay: nextDay,
        nextDateLabel: isSeasonDone ? 'Fim de Época' : formatDay(nextDay),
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
