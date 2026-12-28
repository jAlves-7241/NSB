(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * SHARED MATCH MODEL (Stage 1.4 — FIBA Fouls, Free Throws, Bonus & And-Ones)
   * =========================================================================
   * Pure, zero-DOM possession and quick-sim model shared by the interactive
   * match engine and the league AI quick-sim. All probabilities and pacing
   * constants live here so both worlds stay aligned.
   */

  var CONFIG = {
    possessionsPerQuarter: 18.5,
    possessionsPerOT: 9.25,
    maxOvertimes: 2,

    ratingRef: 65,
    ratingDiffSlope: 0.0044,
    ratingAbsSlope: 0.0011,
    homeAdvantage: 0.009,

    // FIBA fouls, free throws & bonus
    teamFoulBonusLimit: 4,        // 5th+ non-shooting defensive foul in a quarter = 2 bonus FTs
    nonShootingFoulRate: 0.085,   // chance of a non-shooting defensive foul on a possession
    turnoverRate: 0.150,          // base turnover rate on live possessions
    offensiveFoulShare: 0.12,     // share of turnovers that are offensive fouls
    threePtAttemptShare: 0.33,    // share of field goal attempts that are 3PT
    foulOn2Rate: 0.145,           // shooting foul probability on 2PT attempts
    foulOn3Rate: 0.025,           // shooting foul probability on 3PT attempts
    andOne2Share: 0.22,           // given a 2PT shooting foul, chance the shot still drops (and-one + 1 FT)
    andOne3Share: 0.12,           // given a 3PT shooting foul, chance the shot still drops (4-pt play + 1 FT)
    base2PtMakeProb: 0.525,       // at ratingRef
    base3PtMakeProb: 0.355,       // at ratingRef
    orebRate: 0.20,               // offensive rebound on a missed clean FG (second-chance shot, same possession)
    orebPutbackMakeProb: 0.54,    // 2PT putback/reset make probability after OREB (scaled by edge)
    ftBaseProb: 0.745,
    ftRatingSlope: 0.0025,
    ftMinProb: 0.60,
    ftMaxProb: 0.88,

    minMakeProb: 0.18,
    maxMakeProb: 0.82,
    minTurnoverProb: 0.07,
    maxTurnoverProb: 0.26,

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
    }
    if (!isFinite(rating)) rating = CONFIG.ratingRef;

    var playerMod = opts.playerMod || { offDelta: 0, defDelta: 0 };
    var teamFouls = typeof opts.teamFouls === 'number' && isFinite(opts.teamFouls) && opts.teamFouls > 0
      ? opts.teamFouls
      : 0;
    return {
      rating: rating,
      isHome: Boolean(opts.isHome),
      offDelta: typeof playerMod.offDelta === 'number' ? playerMod.offDelta : 0,
      defDelta: typeof playerMod.defDelta === 'number' ? playerMod.defDelta : 0,
      teamFouls: teamFouls
    };
  }

  /**
   * Shared free-throw percentage formula (used by simulatePossession and by
   * the physics defense mode for opponent free throws).
   */
  function computeFreeThrowProb(ratingOrSkill) {
    var r = (typeof ratingOrSkill === 'number' && isFinite(ratingOrSkill))
      ? ratingOrSkill
      : CONFIG.ratingRef;
    return clamp(
      CONFIG.ftBaseProb + (r - CONFIG.ratingRef) * CONFIG.ftRatingSlope,
      CONFIG.ftMinProb,
      CONFIG.ftMaxProb
    );
  }

  /**
   * Computes make / turnover / foul probabilities for one team context vs another.
   * `edge` combines rating difference, absolute rating lift, home court and the
   * on-court player modifiers (offDelta - opposing defDelta).
   */
  function computePossessionProbs(offenseCtx, defenseCtx) {
    var teamEdge = (offenseCtx.rating - defenseCtx.rating) * CONFIG.ratingDiffSlope;
    var absLift = (offenseCtx.rating - CONFIG.ratingRef) * CONFIG.ratingAbsSlope;
    var homeEdge = offenseCtx.isHome
      ? CONFIG.homeAdvantage
      : (defenseCtx.isHome ? -CONFIG.homeAdvantage : 0);
    var modEdge = (offenseCtx.offDelta || 0) - (defenseCtx.defDelta || 0);
    var edge = teamEdge + absLift + homeEdge + modEdge;

    var make2Prob = clamp(
      CONFIG.base2PtMakeProb + edge,
      CONFIG.minMakeProb,
      CONFIG.maxMakeProb
    );
    var make3Prob = clamp(
      CONFIG.base3PtMakeProb + edge,
      CONFIG.minMakeProb,
      CONFIG.maxMakeProb
    );
    var putbackMakeProb = clamp(
      CONFIG.orebPutbackMakeProb + edge,
      CONFIG.minMakeProb,
      CONFIG.maxMakeProb
    );
    var toProb = clamp(
      CONFIG.turnoverRate - edge * 0.25,
      CONFIG.minTurnoverProb,
      CONFIG.maxTurnoverProb
    );

    return {
      edge: edge,
      make2Prob: make2Prob,
      make3Prob: make3Prob,
      putbackMakeProb: putbackMakeProb,
      toProb: toProb,
      ftMakeProb: computeFreeThrowProb(offenseCtx.rating),
      threePtShare: CONFIG.threePtAttemptShare,
      threePtAttemptShare: CONFIG.threePtAttemptShare,
      nonShootingFoulRate: CONFIG.nonShootingFoulRate,
      orebRate: CONFIG.orebRate,
      teamFoulBonusLimit: CONFIG.teamFoulBonusLimit
    };
  }

  function rollFreeThrows(count, makeProb) {
    var made = 0;
    for (var i = 0; i < count; i++) {
      if (Math.random() < makeProb) made += 1;
    }
    return { attempts: count, made: made, points: made };
  }

  function buildPossessionEvent(fields) {
    return {
      points: fields.points || 0,
      shotType: fields.shotType || 'NONE',
      made: Boolean(fields.made),
      fga: fields.fga || 0,
      fgm: fields.fgm || 0,
      att2: fields.att2 || 0,
      made2: fields.made2 || 0,
      att3: fields.att3 || 0,
      made3: fields.made3 || 0,
      fta: fields.fta || 0,
      ftm: fields.ftm || 0,
      isFT: Boolean(fields.isFT),
      andOne: Boolean(fields.andOne),
      foul: Boolean(fields.foul),
      foulType: fields.foulType || null,
      bonusFT: Boolean(fields.bonusFT),
      turnover: Boolean(fields.turnover),
      offensiveRebound: Boolean(fields.offensiveRebound),
      assistEligible: Boolean(fields.assistEligible),
      reboundEligible: Boolean(fields.reboundEligible),
      blockEligible: Boolean(fields.blockEligible),
      stealEligible: Boolean(fields.stealEligible),
      defFoulsCommitted: fields.defFoulsCommitted || 0,
      offFoulsCommitted: fields.offFoulsCommitted || 0
    };
  }

  /**
   * Simulates a single possession with real FIBA foul events:
   *  - non-shooting defensive foul (sideout if outside the bonus, 2 FTs if in bonus)
   *  - live-ball turnover / offensive foul
   *  - 2PT/3PT attempt with shooting foul, and-one, or clean FG + OREB putback
   *
   * Invariants guaranteed on every returned event:
   *  - fta > 0 => foul === true and defFoulsCommitted >= 1
   *  - points === 2*made2 + 3*made3 + ftm
   *  - fgm === made2 + made3, fga === att2 + att3, fgm <= fga, ftm <= fta
   */
  function simulatePossession(offenseCtx, defenseCtx) {
    var probs = computePossessionProbs(offenseCtx, defenseCtx);
    var defFouls = defenseCtx.teamFouls || 0;
    var defFoulsCommitted = 0;
    var offFoulsCommitted = 0;
    var hadNonShootingFoul = false;
    var bonusFT = false;

    // 1. Non-shooting defensive foul check
    if (Math.random() < probs.nonShootingFoulRate) {
      defFoulsCommitted += 1;
      if (defFouls + defFoulsCommitted > CONFIG.teamFoulBonusLimit) {
        // 5th+ team foul in the period: FIBA BONUS -> 2 free throws
        bonusFT = true;
        var bonusRoll = rollFreeThrows(2, probs.ftMakeProb);
        return buildPossessionEvent({
          points: bonusRoll.points,
          shotType: 'FT',
          made: bonusRoll.made > 0,
          fta: 2,
          ftm: bonusRoll.made,
          isFT: true,
          foul: true,
          foulType: 'bonus',
          bonusFT: true,
          assistEligible: false,
          reboundEligible: bonusRoll.made < 2,
          defFoulsCommitted: defFoulsCommitted,
          offFoulsCommitted: offFoulsCommitted
        });
      }
      // Not in bonus yet: sideout, offense keeps the ball (same possession continues)
      hadNonShootingFoul = true;
    }

    // 2. Live-ball turnover / offensive foul check
    if (Math.random() < probs.toProb) {
      var isOffFoul = Math.random() < CONFIG.offensiveFoulShare;
      if (isOffFoul) offFoulsCommitted += 1;
      return buildPossessionEvent({
        points: 0,
        shotType: 'NONE',
        made: false,
        fta: 0,
        ftm: 0,
        isFT: false,
        foul: isOffFoul || hadNonShootingFoul,
        foulType: isOffFoul ? 'offensive' : (hadNonShootingFoul ? 'non_shooting' : null),
        bonusFT: bonusFT,
        turnover: true,
        assistEligible: false,
        reboundEligible: false,
        stealEligible: !isOffFoul,
        defFoulsCommitted: defFoulsCommitted,
        offFoulsCommitted: offFoulsCommitted
      });
    }

    // 3. Shot attempt (2PT vs 3PT) + shooting foul / and-one / clean FG + OREB
    var is3 = Math.random() < probs.threePtShare;
    var shootFoulProb = is3 ? CONFIG.foulOn3Rate : CONFIG.foulOn2Rate;

    if (Math.random() < shootFoulProb) {
      defFoulsCommitted += 1;
      var isAndOne = Math.random() < (is3 ? CONFIG.andOne3Share : CONFIG.andOne2Share);

      if (isAndOne) {
        var andOneFt = rollFreeThrows(1, probs.ftMakeProb);
        var basePts = is3 ? 3 : 2;
        return buildPossessionEvent({
          points: basePts + andOneFt.points,
          shotType: is3 ? '3PT' : '2PT',
          made: true,
          fga: 1,
          fgm: 1,
          att2: is3 ? 0 : 1,
          made2: is3 ? 0 : 1,
          att3: is3 ? 1 : 0,
          made3: is3 ? 1 : 0,
          fta: 1,
          ftm: andOneFt.made,
          isFT: false,
          andOne: true,
          foul: true,
          foulType: is3 ? 'and_one_3' : 'and_one_2',
          assistEligible: true,
          reboundEligible: andOneFt.made === 0,
          defFoulsCommitted: defFoulsCommitted,
          offFoulsCommitted: offFoulsCommitted
        });
      }

      // Missed shot due to shooting foul: does NOT count as an FGA in basketball
      var ftCount = is3 ? 3 : 2;
      var foulFts = rollFreeThrows(ftCount, probs.ftMakeProb);
      return buildPossessionEvent({
        points: foulFts.points,
        shotType: 'FT',
        made: foulFts.made > 0,
        isFT: true,
        andOne: false,
        fta: ftCount,
        ftm: foulFts.made,
        foul: true,
        foulType: is3 ? 'shooting_3' : 'shooting_2',
        assistEligible: false,
        reboundEligible: foulFts.made < ftCount,
        defFoulsCommitted: defFoulsCommitted,
        offFoulsCommitted: offFoulsCommitted
      });
    }

    // Clean FG attempt (no shooting foul)
    var makeProb = is3 ? probs.make3Prob : probs.make2Prob;
    if (Math.random() < makeProb) {
      return buildPossessionEvent({
        points: is3 ? 3 : 2,
        shotType: is3 ? '3PT' : '2PT',
        made: true,
        fga: 1,
        fgm: 1,
        att2: is3 ? 0 : 1,
        made2: is3 ? 0 : 1,
        att3: is3 ? 1 : 0,
        made3: is3 ? 1 : 0,
        isFT: false,
        andOne: false,
        foul: hadNonShootingFoul,
        foulType: hadNonShootingFoul ? 'non_shooting' : null,
        assistEligible: true,
        defFoulsCommitted: defFoulsCommitted,
        offFoulsCommitted: offFoulsCommitted
      });
    }

    // Missed clean FG: offensive rebound second-chance putback inside the SAME possession
    if (Math.random() < probs.orebRate) {
      if (Math.random() < probs.putbackMakeProb) {
        return buildPossessionEvent({
          points: 2,
          shotType: '2PT',
          made: true,
          fga: 1,
          fgm: 1,
          att2: 1,
          made2: 1,
          isFT: false,
          andOne: false,
          foul: hadNonShootingFoul,
          foulType: hadNonShootingFoul ? 'non_shooting' : null,
          offensiveRebound: true,
          assistEligible: false,
          defFoulsCommitted: defFoulsCommitted,
          offFoulsCommitted: offFoulsCommitted
        });
      }
      return buildPossessionEvent({
        points: 0,
        shotType: '2PT',
        made: false,
        fga: 1,
        fgm: 0,
        att2: 1,
        made2: 0,
        isFT: false,
        andOne: false,
        foul: hadNonShootingFoul,
        foulType: hadNonShootingFoul ? 'non_shooting' : null,
        offensiveRebound: true,
        assistEligible: false,
        reboundEligible: true,
        blockEligible: true,
        defFoulsCommitted: defFoulsCommitted,
        offFoulsCommitted: offFoulsCommitted
      });
    }

    return buildPossessionEvent({
      points: 0,
      shotType: is3 ? '3PT' : '2PT',
      made: false,
      fga: 1,
      fgm: 0,
      att2: is3 ? 0 : 1,
      made2: 0,
      att3: is3 ? 1 : 0,
      made3: 0,
      isFT: false,
      andOne: false,
      foul: hadNonShootingFoul,
      foulType: hadNonShootingFoul ? 'non_shooting' : null,
      offensiveRebound: false,
      assistEligible: false,
      reboundEligible: true,
      blockEligible: true,
      defFoulsCommitted: defFoulsCommitted,
      offFoulsCommitted: offFoulsCommitted
    });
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

  function contextWithTeamFouls(ctx, teamFouls) {
    return {
      rating: ctx.rating,
      isHome: ctx.isHome,
      offDelta: ctx.offDelta,
      defDelta: ctx.defDelta,
      teamFouls: teamFouls || 0
    };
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
    var teamFoulsHome = 0;
    var teamFoulsAway = 0;
    var fouls = { home: 0, away: 0 };
    var fta = { home: 0, away: 0 };
    var ftm = { home: 0, away: 0 };
    var bonusTrips = { home: 0, away: 0 };
    var andOnes = { home: 0, away: 0 };
    var ftWithoutFoulViolations = 0;

    function trackEvent(ev, isHomeOffense) {
      var defFouls = ev.defFoulsCommitted || 0;
      var offFouls = ev.offFoulsCommitted || 0;
      if (isHomeOffense) {
        teamFoulsHome += offFouls;
        teamFoulsAway += defFouls;
        fouls.home += offFouls;
        fouls.away += defFouls;
      } else {
        teamFoulsAway += offFouls;
        teamFoulsHome += defFouls;
        fouls.away += offFouls;
        fouls.home += defFouls;
      }
      if (ev.fta > 0) {
        if (!ev.foul) ftWithoutFoulViolations += 1;
        if (isHomeOffense) {
          fta.home += ev.fta;
          ftm.home += ev.ftm || 0;
          if (ev.bonusFT) bonusTrips.home += 1;
          if (ev.andOne) andOnes.home += 1;
        } else {
          fta.away += ev.fta;
          ftm.away += ev.ftm || 0;
          if (ev.bonusFT) bonusTrips.away += 1;
          if (ev.andOne) andOnes.away += 1;
        }
      }
    }

    function playPeriod(basePossessions, resetTeamFouls) {
      if (resetTeamFouls) {
        teamFoulsHome = 0;
        teamFoulsAway = 0;
      }
      var count = Math.floor(basePossessions) +
        (Math.random() < (basePossessions % 1) ? 1 : 0);
      var periodHome = 0;
      var periodAway = 0;

      // Alternate possessions within the period so both teams' team fouls build
      // up realistically across the quarter.
      for (var i = 0; i < count; i++) {
        var homeEv = simulatePossession(
          contextWithTeamFouls(homeCtx, 0),
          contextWithTeamFouls(awayCtx, teamFoulsAway)
        );
        trackEvent(homeEv, true);
        periodHome += homeEv.points;
        possessions.home += 1;

        var awayEv = simulatePossession(
          contextWithTeamFouls(awayCtx, 0),
          contextWithTeamFouls(homeCtx, teamFoulsHome)
        );
        trackEvent(awayEv, false);
        periodAway += awayEv.points;
        possessions.away += 1;
      }

      homeScore += periodHome;
      awayScore += periodAway;
      quarterScores.home.push(periodHome);
      quarterScores.away.push(periodAway);
    }

    // 4 regular quarters: team fouls reset to 0 at the start of every quarter
    for (var q = 0; q < 4; q++) {
      playPeriod(CONFIG.possessionsPerQuarter, true);
    }

    var wentToOvertime = false;
    var overtimePeriods = 0;

    // Overtime periods until a winner emerges or maxOvertimes is reached.
    // Authentic FIBA: Q4 team fouls CARRY OVER to OT (and OT1 -> OT2), so we
    // intentionally do NOT reset teamFouls here.
    while (homeScore === awayScore && overtimePeriods < CONFIG.maxOvertimes) {
      wentToOvertime = true;
      playPeriod(CONFIG.possessionsPerOT, false);
      overtimePeriods += 1;
    }

    // Sudden-death tiebreak after max overtimes (2-point possession)
    if (homeScore === awayScore) {
      var homeProbs = computePossessionProbs(homeCtx, awayCtx);
      var awayProbs = computePossessionProbs(awayCtx, homeCtx);
      // Use a scoring-possession estimate derived from clean FG make probs + FTs
      var twoShare = 1 - CONFIG.threePtAttemptShare;
      var threeShare = CONFIG.threePtAttemptShare;
      var homeScoreEst = homeProbs.make2Prob * twoShare + homeProbs.make3Prob * threeShare + homeProbs.ftMakeProb * 0.18;
      var awayScoreEst = awayProbs.make2Prob * twoShare + awayProbs.make3Prob * threeShare + awayProbs.ftMakeProb * 0.18;
      var totalProb = homeScoreEst + awayScoreEst;
      var homeTieProb = totalProb > 0 ? homeScoreEst / totalProb : 0.5;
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
      possessions: possessions,
      fouls: fouls,
      fta: fta,
      ftm: ftm,
      bonusTrips: bonusTrips,
      andOnes: andOnes,
      ftWithoutFoulViolations: ftWithoutFoulViolations
    };
  }

  NSB.match.model = {
    CONFIG: CONFIG,
    clamp: clamp,
    computePlayerModifiers: computePlayerModifiers,
    buildTeamContext: buildTeamContext,
    computeFreeThrowProb: computeFreeThrowProb,
    computePossessionProbs: computePossessionProbs,
    rollFreeThrows: rollFreeThrows,
    simulatePossession: simulatePossession,
    simulateGame: simulateGame
  };
})(window.NSB);
