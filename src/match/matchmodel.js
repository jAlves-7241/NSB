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
    ratingDiffSlope: 0.0030,
    ratingAbsSlope: 0.0008,
    homeAdvantage: 0.0069,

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
    base2PtMakeProb: 0.532,       // at ratingRef
    base3PtMakeProb: 0.358,       // at ratingRef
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
    },

    // Stage 1.5 — Event-driven player attribution (pure, box-score-safe).
    // All tuning constants centralized here for Stage 1.6 calibration.
    attribution: {
      // Bounded key-moment performance factor
      kmRef: 0.50,
      kmBase: 0.54,
      kmOvrSlope: 0.006,
      kmMin: 0.38,
      kmMax: 0.72,
      kmBlendMoments: 3,

      // Volume / make / miss efficiency factors derived from kmEff
      volBase: 0.74,
      volSlope: 0.75,
      volMin: 0.68,
      volMax: 1.28,

      makeBase: 0.72,
      makeSlope: 0.90,
      makeOnFire: 0.08,
      makeMin: 0.65,
      makeMax: 1.32,

      missBase: 1.16,
      missSlope: 0.70,
      missOnFire: 0.06,
      missMin: 0.78,
      missMax: 1.32,

      // Effective background usage share
      usageRoleWeight: 0.73,
      usageSkillWeight: 0.06,
      ovrShareSlope: 0.0032,
      ovrShareMin: -0.05,
      ovrShareMax: 0.045,
      starUsageMult: 1.19,
      collectiveUsageMult: 0.84,
      benchUsageMult: 0.72,
      usageMin: 0.08,
      usageMax: 0.42,

      // Positional shot-type affinity
      threeFactorCBase: 0.25,
      threeFactorCSlope: 0.75,
      threeFactorSF: 1.15,
      threeFactorGuard: 1.02,
      twoFactorC: 1.12,
      twoFactorOther: 0.98,
      putbackC: 1.45,
      putbackSF: 1.05,
      putbackGuard: 0.55,

      // Offensive attribution bounds
      scoreMin: 0.03,
      scoreMax: 0.48,
      makeSumCap: 0.88,

      // Assist attribution
      astPgBase: 0.145,
      astPgSlope: 0.22,
      astSfBase: 0.055,
      astSfSlope: 0.11,
      astCBase: 0.040,
      astCSlope: 0.08,
      astCollectiveMult: 1.28,
      astStarMult: 0.74,
      astChemBase: 0.85,
      astChemDiv: 280,
      astMin: 0.02,
      astMax: 0.45,
      assistBuffDelta: 0.0045,

      // Free-throw trip attribution
      ftUsageMult: 1.05,
      ftMin: 0.04,
      ftMax: 0.46,

      // Missed FG attribution (chance bounds; effMiss bounds live above)
      missChanceMin: 0.03,
      missChanceMax: 0.48,

      // Turnover attribution (live-ball only)
      toDribbleW: 0.55,
      toPassW: 0.45,
      toPgMult: 1.15,
      toCMult: 0.80,
      toOtherMult: 0.98,
      toBase: 1.20,
      toBallSkillSlope: 0.48,
      toKmBase: 1.15,
      toKmSlope: 0.55,
      toKmMin: 0.80,
      toKmMax: 1.35,
      toMin: 0.03,
      toMax: 0.42,

      // Defensive steal attribution
      stlDefW: 0.60,
      stlSpeedW: 0.40,
      stlPgBase: 0.14,
      stlPgSlope: 0.14,
      stlSfBase: 0.11,
      stlSfSlope: 0.11,
      stlCBase: 0.06,
      stlCSlope: 0.08,
      stlHardMult: 1.15,
      stlEasyMult: 0.82,
      stlVolMin: 0.78,
      stlVolMax: 1.25,
      stlMin: 0.03,
      stlMax: 0.38,

      // Defensive block attribution
      blkCBase: 0.040,
      blkCSlope: 0.040,
      blkSfBase: 0.014,
      blkSfSlope: 0.020,
      blkPgBase: 0.004,
      blkPgSlope: 0.009,
      blkVolMin: 0.78,
      blkVolMax: 1.25,
      blkMin: 0.002,
      blkMax: 0.12,

      // Defensive rebound attribution
      rebDefW: 0.70,
      rebSpeedW: 0.30,
      // C rebounding nudged (0.265/0.15) so a ~28-min starter C lands ~6.7-7.5 REB/game
      rebCBase: 0.265,
      rebCSlope: 0.15,
      rebSfBase: 0.115,
      rebSfSlope: 0.095,
      rebPgBase: 0.070,
      rebPgSlope: 0.065,
      rebVolMin: 0.80,
      rebVolMax: 1.22,
      rebMin: 0.03,
      rebMax: 0.44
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
      putbackMade: Boolean(fields.putbackMade),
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

    // Missed clean FG: offensive rebound second-chance putback inside the SAME possession.
    // Team-level accounting records BOTH shots: the initial missed FGA (2PT or 3PT)
    // plus the 2PT putback attempt, so team FG2%/FG3% stay authentic.
    if (Math.random() < probs.orebRate) {
      var initAtt2 = is3 ? 0 : 1;
      var initAtt3 = is3 ? 1 : 0;
      var putbackMade = Math.random() < probs.putbackMakeProb;
      return buildPossessionEvent({
        points: putbackMade ? 2 : 0,
        shotType: '2PT',
        made: putbackMade,
        fga: 2,
        fgm: putbackMade ? 1 : 0,
        att2: initAtt2 + 1,
        made2: putbackMade ? 1 : 0,
        att3: initAtt3,
        made3: 0,
        isFT: false,
        andOne: false,
        foul: hadNonShootingFoul,
        foulType: hadNonShootingFoul ? 'non_shooting' : null,
        offensiveRebound: true,
        putbackMade: putbackMade,
        assistEligible: false,
        reboundEligible: !putbackMade,
        blockEligible: !putbackMade,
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

  // ---------------------------------------------------------------------------
  // Stage 1.5 — Event-driven player attribution
  // ---------------------------------------------------------------------------

  function numOr(v, fallback) {
    return (typeof v === 'number' && isFinite(v)) ? v : fallback;
  }

  function makeAttributionDelta() {
    return {
      points: 0,
      fgm: 0,
      fga: 0,
      made2: 0,
      made3: 0,
      att3: 0,
      ftm: 0,
      fta: 0,
      assists: 0,
      rebounds: 0,
      steals: 0,
      blocks: 0,
      turnovers: 0,
      playmakingBuffDelta: 0,
      noteKind: null,
      note: null
    };
  }

  /**
   * Pure (stochastic, side-effect-free) attribution of ONE background team
   * possession event to the on-court player. Returns a box-score delta object
   * or null when the player had no event on this possession.
   *
   * Strict basketball accounting:
   *  - Player points come ONLY from team points already generated by `ev`
   *    (never adds team points, never credits player + teammate on the same score).
   *  - Made FG / missed FG / FT deltas always reconcile with the event outcome:
   *    points === 2*made2 + 3*made3 + ftm, fgm === made2 + made3,
   *    fga === att2 + att3 (player-side att3 <= fga), made3 <= att3.
   */
  function attributePossession(ev, isMyOffense, playerCtx) {
    if (!ev || !playerCtx) return null;
    var A = CONFIG.attribution;
    var skills = playerCtx.skills || {};
    var s2 = numOr(skills.shooting2, 30);
    var s3 = numOr(skills.shooting3, 30);
    var passing = numOr(skills.passing, 30);
    var dribbling = numOr(skills.dribbling, 30);
    var defense = numOr(skills.defense, 30);
    var speed = numOr(skills.speed, 30);

    var pos = playerCtx.position || 'SF';
    var roleId = playerCtx.roleId || 'sixth_man';
    var usageRate = numOr(playerCtx.usageRate, 0.24);
    var posture = playerCtx.posture || 'balanced';
    var workRate = playerCtx.workRate || 'normal';
    var playerOvr = numOr(playerCtx.playerOvr, 52);
    var oppRating = numOr(playerCtx.oppRating, 52);
    var teamRating = numOr(playerCtx.teamRating, 52);
    var teamChem = numOr(playerCtx.teamChem, 50);
    var momentsTotal = Math.max(0, numOr(playerCtx.momentsTotal, 0));
    var momentsWon = Math.max(0, numOr(playerCtx.momentsWon, 0));
    var onFire = Boolean(playerCtx.onFire);

    // 1. Bounded key-moment performance factor (gentle prior blend early in the game)
    var kmPrior = clamp(
      A.kmBase + (playerOvr - oppRating) * A.kmOvrSlope,
      A.kmMin,
      A.kmMax
    );
    var kmEff;
    if (momentsTotal > 0) {
      var observed = clamp(momentsWon / momentsTotal, 0, 1);
      var w = Math.min(1, momentsTotal / A.kmBlendMoments);
      kmEff = observed * w + kmPrior * (1 - w);
    } else if (typeof playerCtx.kmEff === 'number' && isFinite(playerCtx.kmEff)) {
      kmEff = clamp(playerCtx.kmEff, A.kmMin, A.kmMax);
    } else {
      kmEff = kmPrior;
    }

    var effVolume = clamp(
      A.volBase + (kmEff - A.kmRef) * A.volSlope,
      A.volMin,
      A.volMax
    );
    var effMake = clamp(
      A.makeBase + (kmEff - A.kmRef) * A.makeSlope + (onFire ? A.makeOnFire : 0),
      A.makeMin,
      A.makeMax
    );
    var effMiss = clamp(
      A.missBase - (kmEff - A.kmRef) * A.missSlope - (onFire ? A.missOnFire : 0),
      A.missMin,
      A.missMax
    );

    // 2. Effective background offensive usage share
    var scoreSkill = Math.max(s2, s3, dribbling) / 99;
    var ovrShareBoost = clamp(
      (playerOvr - teamRating) * A.ovrShareSlope,
      A.ovrShareMin,
      A.ovrShareMax
    );
    var bgUsage = usageRate * A.usageRoleWeight + scoreSkill * A.usageSkillWeight + ovrShareBoost;
    if (posture === 'star') bgUsage *= A.starUsageMult;
    else if (posture === 'collective') bgUsage *= A.collectiveUsageMult;
    if (roleId === 'deep_bench' || playerCtx.garbageTimeOnly) bgUsage *= A.benchUsageMult;
    bgUsage = clamp(bgUsage, A.usageMin, A.usageMax);

    // Positional shot-type affinity
    var threeFactor = pos === 'C'
      ? (A.threeFactorCBase + (s3 / 99) * A.threeFactorCSlope)
      : (pos === 'SF' ? A.threeFactorSF : A.threeFactorGuard);
    var twoFactor = pos === 'C' ? A.twoFactorC : A.twoFactorOther;
    var putbackFactor = pos === 'C' ? A.putbackC : (pos === 'SF' ? A.putbackSF : A.putbackGuard);

    // -------------------------------------------------------------------------
    // PLAYER TEAM OFFENSE
    // -------------------------------------------------------------------------
    if (isMyOffense) {
      // Case 1: Made FG (including and-one and OREB putback)
      if ((ev.fgm || 0) > 0) {
        var isPutback = Boolean(ev.offensiveRebound);
        var shotPosFactor;
        if (isPutback) shotPosFactor = putbackFactor;
        else if ((ev.made3 || 0) > 0) shotPosFactor = threeFactor;
        else shotPosFactor = twoFactor;

        var scoreChance = clamp(bgUsage * shotPosFactor * effMake, A.scoreMin, A.scoreMax);

        // Assist chance is mutually exclusive with player scoring
        var astChance = 0;
        if (ev.assistEligible) {
          var passRatio = passing / 99;
          var astBase;
          if (pos === 'PG') astBase = A.astPgBase + passRatio * A.astPgSlope;
          else if (pos === 'SF') astBase = A.astSfBase + passRatio * A.astSfSlope;
          else astBase = A.astCBase + passRatio * A.astCSlope;
          if (posture === 'collective') astBase *= A.astCollectiveMult;
          else if (posture === 'star') astBase *= A.astStarMult;
          astChance = clamp(
            astBase * effVolume * (A.astChemBase + teamChem / A.astChemDiv),
            A.astMin,
            A.astMax
          );
        }
        if (scoreChance + astChance > A.makeSumCap) {
          var sumScale = A.makeSumCap / (scoreChance + astChance);
          scoreChance *= sumScale;
          astChance *= sumScale;
        }

        var r = Math.random();
        if (r < scoreChance) {
          var d = makeAttributionDelta();
          if (isPutback) {
            // Credit ONLY the player's own putback (never a teammate's missed 3PT)
            d.points = 2;
            d.fgm = 1;
            d.fga = 1;
            d.made2 = 1;
            d.made3 = 0;
            d.att3 = 0;
            d.rebounds = 1;
            d.noteKind = 'score_putback';
            d.note = '💪 Ressalto ofensivo! Segundas chances e finalizas no garrafão (+2 PTS)!';
            return d;
          }
          if (ev.andOne) {
            d.points = ev.points || 0;
            d.fgm = 1;
            d.fga = 1;
            d.made2 = ev.made2 || 0;
            d.made3 = ev.made3 || 0;
            d.att3 = ev.att3 || 0;
            d.fta = ev.fta || 0;
            d.ftm = ev.ftm || 0;
            if ((ev.made3 || 0) > 0) {
              d.noteKind = 'score_and_one_3';
              d.note = '🔥 TRIPLO COM FALTA (4 PTS)! Convertes o lance livre do and-one (+' + d.points + ' PTS)!';
            } else {
              d.noteKind = 'score_and_one';
              d.note = '💪 AND-ONE! Cesto convertido com falta — lance livre dentro (+' + d.points + ' PTS)!';
            }
            return d;
          }
          d.points = ev.points || 0;
          d.fgm = 1;
          d.fga = 1;
          d.made2 = ev.made2 || 0;
          d.made3 = ev.made3 || 0;
          d.att3 = ev.att3 || 0;
          if ((ev.made3 || 0) > 0) {
            d.noteKind = 'score_3';
            d.note = '🔥 Recebes no canto e cravas um triplo em ritmo (+' + d.points + ' PTS)!';
          } else {
            d.noteKind = 'score_2';
            d.note = '⚡ Movimento sem bola perfeito — finalizas fácil no garrafão (+' + d.points + ' PTS)!';
          }
          return d;
        }
        if (ev.assistEligible && r < scoreChance + astChance) {
          var da = makeAttributionDelta();
          da.assists = 1;
          da.playmakingBuffDelta = A.assistBuffDelta;
          da.noteKind = 'assist';
          da.note = '🤝 Circulação perfeita! Assistes o colega para +' + (ev.points || 2) + ' PTS (+1 AST).';
          return da;
        }
        return null;
      }

      // Case 2: Team FT trip (including 0/2 or 0/3 misses)
      if (ev.isFT && (ev.fta || 0) > 0) {
        var ftChance = clamp(bgUsage * A.ftUsageMult * effVolume, A.ftMin, A.ftMax);
        if (Math.random() < ftChance) {
          var df = makeAttributionDelta();
          df.points = ev.points || 0;
          df.fta = ev.fta || 0;
          df.ftm = ev.ftm || 0;
          if (df.points > 0) {
            if ((ev.fta || 0) >= 3) {
              df.noteKind = 'ft_3';
              df.note = '🎯 Falta no triplo! Convertes ' + ev.ftm + '/' + ev.fta + ' lances livres (+' + df.points + ' PTS).';
            } else if (ev.bonusFT) {
              df.noteKind = 'ft_bonus';
              df.note = '🎯 BÓNUS! Sofres falta sem lançamento e convertes ' + ev.ftm + '/' + ev.fta + ' lances livres (+' + df.points + ' PTS).';
            } else {
              df.noteKind = 'ft';
              df.note = '🎯 Sofres falta na penetração e convertes ' + ev.ftm + '/' + ev.fta + ' lances livres (+' + df.points + ' PTS).';
            }
          } else {
            df.noteKind = 'ft_miss';
            df.note = null;
          }
          return df;
        }
        return null;
      }

      // Case 3: Missed team FG (charge at most ONE missed FGA to the player)
      if ((ev.fga || 0) > 0 && (ev.fgm || 0) === 0) {
        var missed3 = (ev.att3 || 0) > 0;
        var missFactor = missed3 ? threeFactor : twoFactor;
        var missChance = clamp(bgUsage * missFactor * effMiss, A.missChanceMin, A.missChanceMax);
        if (Math.random() < missChance) {
          var dm = makeAttributionDelta();
          dm.fga = 1;
          dm.fgm = 0;
          dm.att3 = missed3 ? 1 : 0;
          return dm;
        }
        return null;
      }

      // Case 4: Team live-ball turnover (offensive fouls handled by matchengine.js)
      if (ev.turnover && (ev.offFoulsCommitted || 0) === 0) {
        var ballSkill = (dribbling * A.toDribbleW + passing * A.toPassW) / 99;
        var posToMult = pos === 'PG' ? A.toPgMult : (pos === 'C' ? A.toCMult : A.toOtherMult);
        var kmToAdj = clamp(
          A.toKmBase - (kmEff - A.kmRef) * A.toKmSlope,
          A.toKmMin,
          A.toKmMax
        );
        var toChance = clamp(
          bgUsage * posToMult * (A.toBase - ballSkill * A.toBallSkillSlope) * kmToAdj,
          A.toMin,
          A.toMax
        );
        if (Math.random() < toChance) {
          var dt = makeAttributionDelta();
          dt.turnovers = 1;
          dt.noteKind = 'turnover';
          dt.note = null;
          return dt;
        }
        return null;
      }

      return null;
    }

    // -------------------------------------------------------------------------
    // OPPONENT OFFENSE — defensive attribution (independent rolls)
    // -------------------------------------------------------------------------
    var dd = null;

    // Defensive steal
    if (ev.stealEligible) {
      var defSpd = (defense * A.stlDefW + speed * A.stlSpeedW) / 99;
      var stlBase = pos === 'PG'
        ? (A.stlPgBase + defSpd * A.stlPgSlope)
        : (pos === 'SF'
          ? (A.stlSfBase + defSpd * A.stlSfSlope)
          : (A.stlCBase + defSpd * A.stlCSlope));
      if (workRate === 'hard') stlBase *= A.stlHardMult;
      else if (workRate === 'easy') stlBase *= A.stlEasyMult;
      var stlChance = clamp(
        stlBase * clamp(effVolume, A.stlVolMin, A.stlVolMax),
        A.stlMin,
        A.stlMax
      );
      if (Math.random() < stlChance) {
        dd = dd || makeAttributionDelta();
        dd.steals += 1;
        dd.noteKind = 'steal';
        dd.note = '🛡️ Leitura antecipada! Roubas a bola no ataque rival (+1 STL).';
      }
    }

    // Defensive block
    if (ev.blockEligible) {
      var defRatio = defense / 99;
      var blkBase = pos === 'C'
        ? (A.blkCBase + defRatio * A.blkCSlope)
        : (pos === 'SF'
          ? (A.blkSfBase + defRatio * A.blkSfSlope)
          : (A.blkPgBase + defRatio * A.blkPgSlope));
      var blkChance = clamp(
        blkBase * clamp(effVolume, A.blkVolMin, A.blkVolMax),
        A.blkMin,
        A.blkMax
      );
      if (Math.random() < blkChance) {
        dd = dd || makeAttributionDelta();
        dd.blocks += 1;
        if (!dd.note) {
          dd.noteKind = 'block';
          dd.note = '🚫 ABAFÃO!! Fechas o cesto e rejeitas o lançamento rival (+1 BLK)!';
        }
      }
    }

    // Defensive rebound (independent of block: block + rebound is possible)
    if (ev.reboundEligible) {
      var rebRatio = (defense * A.rebDefW + speed * A.rebSpeedW) / 99;
      var rebBase = pos === 'C'
        ? (A.rebCBase + rebRatio * A.rebCSlope)
        : (pos === 'SF'
          ? (A.rebSfBase + rebRatio * A.rebSfSlope)
          : (A.rebPgBase + rebRatio * A.rebPgSlope));
      var rebChance = clamp(
        rebBase * clamp(effVolume, A.rebVolMin, A.rebVolMax),
        A.rebMin,
        A.rebMax
      );
      if (Math.random() < rebChance) {
        dd = dd || makeAttributionDelta();
        dd.rebounds += 1;
        if (!dd.note) {
          dd.noteKind = 'rebound';
          dd.note = '💪 Ganhas posição na tabela e agarras o ressalto defensivo (+1 REB)!';
        } else if (dd.noteKind === 'block') {
          dd.noteKind = 'block_rebound';
          dd.note = '🚫 ABAFÃO E RESSALTO! Rejeitas o lançamento e agarras a bola (+1 BLK, +1 REB)!';
        }
      }
    }

    return dd;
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
    attributePossession: attributePossession,
    simulateGame: simulateGame
  };
})(window.NSB);
