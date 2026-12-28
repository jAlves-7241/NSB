(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * SHARED MATCH MODEL (Stage 1.2)
   * =========================================================================
   * Pure, zero-DOM possession and quick-sim model shared by the interactive
   * match engine and the league AI quick-sim. All probabilities and pacing
   * constants live here so both worlds stay aligned.
   */

  var CONFIG = {
    possessionsPerQuarter: 18.5,
    possessionsPerOT: 9.25,
    maxOvertimes: 2,
    baseScoreProb: 0.478,
    ratingRef: 65,
    ratingDiffSlope: 0.0055,
    ratingAbsSlope: 0.0012,
    homeAdvantage: 0.009,
    threePtShare: 0.30,
    ftTripRate: 0.11,
    ftBaseProb: 0.73,
    ftRatingSlope: 0.003,
    ftMinProb: 0.58,
    ftMaxProb: 0.86,
    minScoreProb: 0.28,
    maxScoreProb: 0.72,
    onCourt: {
      ovrLiftSlope: 0.0042,
      ovrLiftCap: 0.065,
      ovrDefRatio: 0.70,
      ovrColdThreshold: 5.6,
      ovrColdScale: 0.25,
      ovrOverperformStart: 6.2,
      ovrOverperformSpan: 1.5,
      ovrOverperformNeutralize: 0.88,

      perfBaseRating: 6.0,
      perfMinDelta: -3.0,
      perfMaxDelta: 4.0,
      perfNegBoost: 1.45,
      perfOffSlope: 0.017,
      perfDefSlope: 0.015,

      workRateHardOff: 0.012,
      workRateHardDef: 0.012,
      workRateEasyOff: -0.012,
      workRateEasyDef: -0.010,

      postureCollectiveOff: 0.015,
      postureStarColdThreshold: 5.7,
      postureStarColdPenalty: -0.022,

      lowEnergyCritical: 20,
      lowEnergyCriticalDelta: 0.038,
      lowEnergyWarn: 35,
      lowEnergyWarnDelta: 0.015,
      highFatigueLoad: 75,
      highFatigueDelta: 0.012
    }
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * Ports the exact on-court player modifiers from matchengine.js.
   * Positive offDelta boosts the player's team offense; positive defDelta
   * suppresses opponent offense (improves the player's team defense).
   */
  function computePlayerModifiers(playerState) {
    if (!playerState || !playerState.onCourt) {
      return { offDelta: 0, defDelta: 0 };
    }

    var c = CONFIG.onCourt;
    var offDelta = 0;
    var defDelta = 0;

    // 1. Player OVR vs Team Rating (playing well neutralizes negative OVR drag)
    var rawOvrLift = clamp(
      (playerState.playerOvr - playerState.teamRating) * c.ovrLiftSlope,
      -c.ovrLiftCap,
      c.ovrLiftCap
    );
    var ovrLift = rawOvrLift;
    if (rawOvrLift > 0 && playerState.rating < c.ovrColdThreshold) {
      ovrLift = rawOvrLift * c.ovrColdScale;
    } else if (rawOvrLift < 0 && playerState.rating >= c.ovrOverperformStart) {
      var overperform = clamp((playerState.rating - c.perfBaseRating) / c.ovrOverperformSpan, 0, 1);
      ovrLift = rawOvrLift * (1 - overperform * c.ovrOverperformNeutralize);
    }
    offDelta += ovrLift;
    defDelta += ovrLift * c.ovrDefRatio;

    // 2. Live In-Game Performance / Rating Swing (positive & negative)
    var perfDelta = clamp(
      playerState.rating - c.perfBaseRating,
      c.perfMinDelta,
      c.perfMaxDelta
    );
    var negBoost = perfDelta < 0 ? c.perfNegBoost : 1.0;
    offDelta += perfDelta * c.perfOffSlope * negBoost;
    defDelta += perfDelta * c.perfDefSlope * negBoost;

    // 3. Playmaking Buff (assists elevate teammates) & Defensive Lockdown Buff
    offDelta += playerState.playmakingBuff || 0;
    defDelta += playerState.defenseBuff || 0;

    // 4. Work Rate & Offensive Posture
    if (playerState.workRate === 'hard') {
      offDelta += c.workRateHardOff;
      defDelta += c.workRateHardDef;
    } else if (playerState.workRate === 'easy') {
      offDelta += c.workRateEasyOff;
      defDelta += c.workRateEasyDef;
    }

    if (playerState.posture === 'collective') {
      offDelta += c.postureCollectiveOff;
    } else if (playerState.posture === 'star' && playerState.rating < c.postureStarColdThreshold) {
      offDelta += c.postureStarColdPenalty;
    }

    // 5. Fatigue & accumulated load penalties
    if (playerState.energy < c.lowEnergyCritical) {
      offDelta -= c.lowEnergyCriticalDelta;
      defDelta -= c.lowEnergyCriticalDelta;
    } else if (playerState.energy < c.lowEnergyWarn) {
      offDelta -= c.lowEnergyWarnDelta;
      defDelta -= c.lowEnergyWarnDelta;
    }
    if ((playerState.fatigueLoad || 0) >= c.highFatigueLoad) {
      offDelta -= c.highFatigueDelta;
      defDelta -= c.highFatigueDelta;
    }

    return { offDelta: offDelta, defDelta: defDelta };
  }

  function buildTeamContext(teamOrRating, opts) {
    opts = opts || {};
    var rating;
    if (typeof teamOrRating === 'number') {
      rating = teamOrRating;
    } else if (teamOrRating && typeof teamOrRating.rating === 'number') {
      rating = teamOrRating.rating;
    } else {
      rating = 0;
    }
    if (!isFinite(rating)) rating = 0;

    var playerMod = opts.playerMod || { offDelta: 0, defDelta: 0 };
    return {
      rating: rating,
      isHome: Boolean(opts.isHome),
      offDelta: typeof playerMod.offDelta === 'number' ? playerMod.offDelta : 0,
      defDelta: typeof playerMod.defDelta === 'number' ? playerMod.defDelta : 0
    };
  }

  function computePossessionProbs(offenseCtx, defenseCtx) {
    var teamEdge = (offenseCtx.rating - defenseCtx.rating) * CONFIG.ratingDiffSlope;
    var absLift = (offenseCtx.rating - CONFIG.ratingRef) * CONFIG.ratingAbsSlope;
    var homeEdge = offenseCtx.isHome
      ? CONFIG.homeAdvantage
      : (defenseCtx.isHome ? -CONFIG.homeAdvantage : 0);
    var scoreProb = clamp(
      CONFIG.baseScoreProb +
        teamEdge +
        absLift +
        homeEdge +
        (offenseCtx.offDelta || 0) -
        (defenseCtx.defDelta || 0),
      CONFIG.minScoreProb,
      CONFIG.maxScoreProb
    );
    var ftMakeProb = clamp(
      CONFIG.ftBaseProb + (offenseCtx.rating - CONFIG.ratingRef) * CONFIG.ftRatingSlope,
      CONFIG.ftMinProb,
      CONFIG.ftMaxProb
    );
    return {
      scoreProb: scoreProb,
      ftTripProb: CONFIG.ftTripRate,
      ftMakeProb: ftMakeProb,
      threePtShare: CONFIG.threePtShare
    };
  }

  function rollFreeThrows(count, makeProb) {
    var made = 0;
    for (var i = 0; i < count; i++) {
      if (Math.random() < makeProb) made += 1;
    }
    return { attempts: count, made: made, points: made };
  }

  function simulatePossession(offenseCtx, defenseCtx) {
    var probs = computePossessionProbs(offenseCtx, defenseCtx);

    if (Math.random() < probs.ftTripProb) {
      var ft = rollFreeThrows(2, probs.ftMakeProb);
      return {
        points: ft.points,
        shotType: 'FT',
        made: ft.made > 0,
        fga: 0,
        fgm: 0,
        att3: 0,
        made3: 0,
        fta: ft.attempts,
        ftm: ft.made,
        isFT: true,
        foul: true,
        foulType: 'shooting',
        turnover: false,
        offensiveRebound: false,
        assistEligible: false
      };
    }

    if (Math.random() < probs.scoreProb) {
      var is3 = Math.random() < probs.threePtShare;
      var pts = is3 ? 3 : 2;
      return {
        points: pts,
        shotType: is3 ? '3PT' : '2PT',
        made: true,
        fga: 1,
        fgm: 1,
        att3: is3 ? 1 : 0,
        made3: is3 ? 1 : 0,
        fta: 0,
        ftm: 0,
        isFT: false,
        foul: false,
        foulType: null,
        turnover: false,
        offensiveRebound: false,
        assistEligible: true
      };
    }

    var missed3 = Math.random() < probs.threePtShare;
    return {
      points: 0,
      shotType: missed3 ? '3PT' : '2PT',
      made: false,
      fga: 1,
      fgm: 0,
      att3: missed3 ? 1 : 0,
      made3: 0,
      fta: 0,
      ftm: 0,
      isFT: false,
      foul: false,
      foulType: null,
      turnover: false,
      offensiveRebound: false,
      assistEligible: false
    };
  }

  function isTeamContext(value) {
    return Boolean(
      value &&
      typeof value === 'object' &&
      typeof value.rating === 'number' &&
      typeof value.isHome === 'boolean' &&
      typeof value.offDelta === 'number' &&
      typeof value.defDelta === 'number'
    );
  }

  function simulateGame(homeTeamOrCtx, awayTeamOrCtx) {
    var homeCtx = isTeamContext(homeTeamOrCtx)
      ? homeTeamOrCtx
      : buildTeamContext(homeTeamOrCtx, { isHome: true });
    var awayCtx = isTeamContext(awayTeamOrCtx)
      ? awayTeamOrCtx
      : buildTeamContext(awayTeamOrCtx, { isHome: false });

    var homeScore = 0;
    var awayScore = 0;
    var possessions = { home: 0, away: 0 };
    var quarterScores = { home: [], away: [] };

    function playPeriod(basePossessions) {
      var count = Math.floor(basePossessions) +
        (Math.random() < (basePossessions % 1) ? 1 : 0);
      var periodHome = 0;
      var periodAway = 0;
      var i;

      for (i = 0; i < count; i++) {
        var homeEv = simulatePossession(homeCtx, awayCtx);
        periodHome += homeEv.points;
        possessions.home += 1;
      }
      for (i = 0; i < count; i++) {
        var awayEv = simulatePossession(awayCtx, homeCtx);
        periodAway += awayEv.points;
        possessions.away += 1;
      }

      homeScore += periodHome;
      awayScore += periodAway;
      quarterScores.home.push(periodHome);
      quarterScores.away.push(periodAway);
    }

    // 4 regular quarters
    for (var q = 0; q < 4; q++) {
      playPeriod(CONFIG.possessionsPerQuarter);
    }

    var wentToOvertime = false;
    var overtimePeriods = 0;

    // Overtime periods until a winner emerges or maxOvertimes is reached
    while (homeScore === awayScore && overtimePeriods < CONFIG.maxOvertimes) {
      wentToOvertime = true;
      playPeriod(CONFIG.possessionsPerOT);
      overtimePeriods += 1;
    }

    // Sudden-death tiebreak after max overtimes (2-point possession)
    if (homeScore === awayScore) {
      var homeProbs = computePossessionProbs(homeCtx, awayCtx);
      var awayProbs = computePossessionProbs(awayCtx, homeCtx);
      var totalProb = homeProbs.scoreProb + awayProbs.scoreProb;
      var homeTieProb = totalProb > 0 ? homeProbs.scoreProb / totalProb : 0.5;
      var lastIdx = quarterScores.home.length - 1;
      if (Math.random() < homeTieProb) {
        homeScore += 2;
        quarterScores.home[lastIdx] += 2;
      } else {
        awayScore += 2;
        quarterScores.away[lastIdx] += 2;
      }
    }

    return {
      homeScore: homeScore,
      awayScore: awayScore,
      quarterScores: quarterScores,
      wentToOvertime: wentToOvertime,
      overtimePeriods: overtimePeriods,
      possessions: possessions
    };
  }

  NSB.match.model = {
    CONFIG: CONFIG,
    clamp: clamp,
    computePlayerModifiers: computePlayerModifiers,
    buildTeamContext: buildTeamContext,
    computePossessionProbs: computePossessionProbs,
    rollFreeThrows: rollFreeThrows,
    simulatePossession: simulatePossession,
    simulateGame: simulateGame
  };
})(window.NSB);
