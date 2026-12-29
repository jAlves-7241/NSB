(function (NSB) {
  'use strict';

  if (!NSB) return;
  NSB.systems = NSB.systems || {};

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function num(value, fallback) {
    return (typeof value === 'number' && isFinite(value)) ? value : fallback;
  }

  function isSummerFiba(comp) {
    return comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
  }

  function isIntlComp(comp) {
    return comp === 'intl' || comp === 'fiba_windows' || isSummerFiba(comp);
  }

  function cloneWithRating(team, rating) {
    var out = {};
    var k;
    if (team && typeof team === 'object') {
      for (k in team) {
        if (Object.prototype.hasOwnProperty.call(team, k)) out[k] = team[k];
      }
    }
    out.rating = rating;
    return out;
  }

  function getRules(state) {
    if (NSB.core && typeof NSB.core.getScheduleRules === 'function') {
      try {
        var rules = NSB.core.getScheduleRules(state);
        if (rules && typeof rules === 'object') return rules;
      } catch (e) { /* fall through to default policy */ }
    }
    return { quickSimPolicy: 'regular_only' };
  }

  // =========================================================================
  // Policy & key-match helpers
  // =========================================================================

  function isKnockoutFixture(state, fixture) {
    if (!fixture) return false;
    var comp = fixture.competition;
    if (comp === 'playoffs' || comp === 'supercup') return true;
    if (fixture.isElimination === true || fixture.isFinal === true) return true;
    if (comp === 'cup') {
      var isWorld = Boolean(NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state));
      if (!isWorld || (typeof fixture.stageIndex === 'number' && fixture.stageIndex >= 2)) return true;
    }
    if (isSummerFiba(comp) && (fixture.isElimination || fixture.isFinal)) return true;
    return false;
  }

  function canQuickSimFixture(state, fixture) {
    var rules = getRules(state);
    var policy = (rules && typeof rules.quickSimPolicy === 'string' && rules.quickSimPolicy)
      ? rules.quickSimPolicy
      : 'regular_only';

    if (policy === 'off') {
      return {
        allowed: false,
        lockedKnockout: false,
        warnKnockout: false,
        reason: 'Simulação desativada nas Opções.'
      };
    }

    if (policy === 'all') {
      return {
        allowed: true,
        lockedKnockout: false,
        warnKnockout: isKnockoutFixture(state, fixture),
        reason: ''
      };
    }

    // Default / 'regular_only'
    if (isKnockoutFixture(state, fixture)) {
      return {
        allowed: false,
        lockedKnockout: true,
        warnKnockout: false,
        reason: 'Playoffs e Eliminatórias são apenas jogáveis (desbloqueável em Opções).'
      };
    }
    return { allowed: true, lockedKnockout: false, warnKnockout: false, reason: '' };
  }

  function getImportanceSafe(state, fixture) {
    if (NSB.systems && NSB.systems.league && typeof NSB.systems.league.getMatchImportance === 'function') {
      try {
        var importance = NSB.systems.league.getMatchImportance(state, fixture);
        if (importance && typeof importance === 'object') return importance;
      } catch (e) { /* use neutral fallback */ }
    }
    return { level: 3, loadMgmtEligible: false };
  }

  function isKeyMatch(state, fixture) {
    if (!fixture) return false;
    if (isKnockoutFixture(state, fixture)) return true;
    var comp = fixture.competition;
    if (comp === 'fiba_windows' || comp === 'intl' || isSummerFiba(comp)) return true;
    var importance = getImportanceSafe(state, fixture);
    if (importance && typeof importance.level === 'number' && importance.level >= 4) return true;
    return false;
  }

  // =========================================================================
  // Team/player context resolution
  // =========================================================================

  function getTeamByIdSafe(id) {
    if (NSB.data && typeof NSB.data.getTeamById === 'function') {
      try {
        var team = NSB.data.getTeamById(id);
        if (team) return team;
      } catch (e) { /* fall through */ }
    }
    return null;
  }

  function getNationalTeamSafe(state) {
    var isWorld = NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state);
    if (isWorld && NSB.systems && NSB.systems.europe &&
        typeof NSB.systems.europe.getPlayerNationalTeam === 'function') {
      try {
        var national = NSB.systems.europe.getPlayerNationalTeam(state);
        if (national) return national;
      } catch (e) { /* fall back to data national team */ }
    }
    if (NSB.data && NSB.data.NATIONAL_TEAM) return NSB.data.NATIONAL_TEAM;
    return null;
  }

  function resolveRatingValue(value) {
    if (typeof value === 'number' && isFinite(value) && value > 0) return value;
    if (value && typeof value === 'object') {
      if (typeof value.rating === 'number' && isFinite(value.rating)) return value.rating;
      if (typeof value.overall === 'number' && isFinite(value.overall)) return value.overall;
      if (typeof value.value === 'number' && isFinite(value.value)) return value.value;
    }
    return null;
  }

  function getEffectiveRatingSafe(state, team, teamId) {
    var base = (team && typeof team.rating === 'number' && isFinite(team.rating)) ? team.rating : 65;
    if (!NSB.core || typeof NSB.core.getEffectiveClubRating !== 'function') return base;

    var candidates = [];
    if (teamId !== null && teamId !== undefined) candidates.push([state, teamId]);
    if (team && team.id !== null && team.id !== undefined && team.id !== teamId) {
      candidates.push([state, team.id]);
    }
    if (team) {
      candidates.push([state, team]);
      candidates.push([team, state]);
    }
    if (teamId !== null && teamId !== undefined) candidates.push([teamId]);

    for (var i = 0; i < candidates.length; i++) {
      try {
        var result = NSB.core.getEffectiveClubRating.apply(NSB.core, candidates[i]);
        var rating = resolveRatingValue(result);
        if (rating !== null) return rating;
      } catch (e) { /* try next signature */ }
    }
    return base;
  }

  function getSquadRoleSafe(state, myTeam) {
    if (NSB.core && typeof NSB.core.getSquadRole === 'function') {
      try {
        var role = NSB.core.getSquadRole(state, myTeam);
        if (role && typeof role === 'object') return role;
      } catch (e) { /* fall through */ }
    }
    return {
      id: 'starter',
      targetMinutes: 30,
      garbageTimeOnly: false,
      provingCameo: false,
      ovrGap: 0
    };
  }

  function getEffectiveSkillsSafe(state) {
    if (NSB.core && typeof NSB.core.getEffectiveSkills === 'function') {
      try {
        var skills = NSB.core.getEffectiveSkills(state);
        if (skills && typeof skills === 'object') return skills;
      } catch (e) { /* fall through */ }
    }
    var p = (state && state.player) || {};
    return p.skills || p.effectiveSkills || p.attributes || {};
  }

  function getPlayerOvrSafe(state, effSkills) {
    if (NSB.core && typeof NSB.core.getPlayerOvr === 'function') {
      try {
        var ovr = NSB.core.getPlayerOvr(state);
        if (typeof ovr === 'number' && isFinite(ovr)) return ovr;
      } catch (e) { /* fall through */ }
    }
    var p = (state && state.player) || {};
    if (typeof p.ovr === 'number' && isFinite(p.ovr)) return p.ovr;
    if (typeof p.overall === 'number' && isFinite(p.overall)) return p.overall;

    var keys = ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'];
    var sum = 0;
    var count = 0;
    for (var i = 0; i < keys.length; i++) {
      if (effSkills && typeof effSkills[keys[i]] === 'number' && isFinite(effSkills[keys[i]])) {
        sum += effSkills[keys[i]];
        count += 1;
      }
    }
    return count > 0 ? sum / count : 60;
  }

  function buildAttributionContext(state, role, effSkills, playerOvr, teamRating, oppRating,
                                  simKmEff, posture, workRate) {
    var p = (state && state.player) || {};
    var fallbackSkills = p.skills || p.attributes || {};
    var skillKeys = ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'];
    var skills = {};
    for (var i = 0; i < skillKeys.length; i++) {
      var key = skillKeys[i];
      var value = null;
      if (effSkills && typeof effSkills[key] === 'number' && isFinite(effSkills[key])) {
        value = effSkills[key];
      } else if (fallbackSkills && typeof fallbackSkills[key] === 'number' && isFinite(fallbackSkills[key])) {
        value = fallbackSkills[key];
      }
      skills[key] = value === null ? 50 : clamp(value, 1, 99);
    }

    var usageRate = 0.22;
    if (role && typeof role.usageRate === 'number' && isFinite(role.usageRate)) {
      usageRate = role.usageRate;
    } else if (role && typeof role.usageShare === 'number' && isFinite(role.usageShare)) {
      usageRate = role.usageShare;
    } else if (role && typeof role.usage === 'number' && isFinite(role.usage)) {
      usageRate = role.usage;
    }
    if (usageRate > 1) usageRate = usageRate / 100;
    if (!(usageRate > 0)) {
      if (role && role.id === 'star') usageRate = 0.30;
      else if (role && role.id === 'starter') usageRate = 0.25;
      else if (role && role.id === 'sixth_man') usageRate = 0.24;
      else if (role && role.id === 'deep_bench') usageRate = 0.18;
      else usageRate = 0.22;
    }
    // Keep quick-sim usage conservative (anti-exploit ceiling).
    usageRate = clamp(usageRate, 0.08, 0.30);

    var teamChem = 50;
    if (p.relations && typeof p.relations.team === 'number' && isFinite(p.relations.team)) {
      teamChem = p.relations.team;
    } else if (state && typeof state.teamChemistry === 'number' && isFinite(state.teamChemistry)) {
      teamChem = state.teamChemistry;
    } else if (state && state.team && typeof state.team.chemistry === 'number' && isFinite(state.team.chemistry)) {
      teamChem = state.team.chemistry;
    } else if (typeof p.chemistry === 'number' && isFinite(p.chemistry)) {
      teamChem = p.chemistry;
    }
    teamChem = clamp(teamChem, 0, 100);

    var position = p.position || p.pos || 'PG';
    return {
      skills: skills,
      effSkills: skills,
      position: position,
      pos: position,
      roleId: (role && role.id) ? role.id : 'starter',
      role: role,
      usageRate: usageRate,
      posture: posture,
      workRate: workRate,
      playerOvr: playerOvr,
      ovr: playerOvr,
      oppRating: oppRating,
      teamRating: teamRating,
      teamChem: teamChem,
      momentsTotal: 0,
      momentsWon: 0,
      onFire: false,
      kmEff: simKmEff,
      garbageTimeOnly: Boolean(role && role.garbageTimeOnly)
    };
  }

  function computeConservativeOnCourtDeltas(teamRating, liveRating, workRate, posture,
                                             energy, fatigueLoad) {
    var model = NSB.match && NSB.match.model;
    if (!model || typeof model.computePlayerModifiers !== 'function') {
      return { offDelta: 0, defDelta: 0 };
    }
    try {
      // Pass teamRating as playerOvr so the raw OVR-lift bonus cannot inflate
      // quick-sim team strength; only the conservative live rating form applies.
      var mods = model.computePlayerModifiers({
        onCourt: true,
        playerOvr: teamRating,
        teamRating: teamRating,
        rating: liveRating,
        playmakingBuff: 0,
        defenseBuff: 0,
        workRate: workRate,
        posture: posture,
        energy: energy,
        fatigueLoad: fatigueLoad
      });
      if (mods && typeof mods.offDelta === 'number' && typeof mods.defDelta === 'number' &&
          isFinite(mods.offDelta) && isFinite(mods.defDelta)) {
        return {
          offDelta: clamp(mods.offDelta, -0.012, 0.012),
          defDelta: clamp(mods.defDelta, -0.009, 0.009)
        };
      }
    } catch (e) { /* use neutral modifiers */ }
    return { offDelta: 0, defDelta: 0 };
  }

  function makeTeamContext(team, isHome) {
    var model = NSB.match && NSB.match.model;
    var rating = (team && typeof team.rating === 'number' && isFinite(team.rating)) ? team.rating : 65;
    if (model && typeof model.buildTeamContext === 'function') {
      try {
        var ctx = model.buildTeamContext(team || { rating: rating }, { isHome: Boolean(isHome) });
        if (ctx && typeof ctx.rating === 'number') {
          ctx.isHome = Boolean(isHome);
          return ctx;
        }
      } catch (e) { /* fallback context */ }
    }
    return {
      rating: rating,
      isHome: Boolean(isHome),
      offDelta: 0,
      defDelta: 0,
      teamFouls: 0
    };
  }

  function contextWithModifiers(baseCtx, teamFouls, offDelta, defDelta) {
    return {
      rating: baseCtx.rating,
      isHome: baseCtx.isHome,
      offDelta: offDelta || 0,
      defDelta: defDelta || 0,
      teamFouls: teamFouls || 0
    };
  }

  // =========================================================================
  // Energy drain
  // =========================================================================

  function pickNumber(obj, keys) {
    if (!obj || typeof obj !== 'object') return null;
    for (var i = 0; i < keys.length; i++) {
      var value = obj[keys[i]];
      if (typeof value === 'number' && isFinite(value)) return value;
    }
    return null;
  }

  function estimateEnergyOutcome(state, playedMinutes, workRate, loadManagement, effSkills) {
    var p = (state && state.player) || {};
    var startEnergy = num(p.energy, 100);
    var startLoad = num(p.fatigueLoad, 0);

    var rates = { easy: 1.35, normal: 1.95, hard: 2.50 };
    var rate = rates[workRate] || rates.normal;
    var speed = num(effSkills && effSkills.speed, 50);
    var freshBoost = Boolean(p.freshBoost);
    var physFactor = (1 - clamp(speed, 0, 99) / 250) *
      (freshBoost ? 0.60 : 1.0) *
      (loadManagement ? 0.85 : 1.0) *
      (1 + clamp(startLoad / 145, 0, 0.48));
    var fallbackDrain = playedMinutes * rate * physFactor;
    var fallbackLoad = playedMinutes * (workRate === 'hard' ? 1.25 : (workRate === 'easy' ? 0.70 : 0.95));

    var estimate = null;
    if (NSB.systems && NSB.systems.calendar &&
        typeof NSB.systems.calendar.estimateMatchEnergy === 'function') {
      try {
        estimate = NSB.systems.calendar.estimateMatchEnergy(state, {
          workRate: workRate,
          minutes: playedMinutes,
          loadManagement: Boolean(loadManagement)
        });
      } catch (e) { estimate = null; }
    }

    var endEnergy = null;
    var endLoad = null;
    var loadDelta = null;

    if (typeof estimate === 'number' && isFinite(estimate)) {
      if (estimate <= 0) endEnergy = startEnergy + estimate;
      else endEnergy = startEnergy - estimate;
    } else if (estimate && typeof estimate === 'object') {
      endEnergy = pickNumber(estimate, [
        'estEndEnergy', 'endEnergy', 'energyAfter', 'energyRemaining', 'remainingEnergy', 'finalEnergy', 'newEnergy'
      ]);
      if (endEnergy === null) {
        var signedDelta = pickNumber(estimate, [
          'energyDelta', 'matchEnergyDelta', 'energyChange', 'matchDelta', 'energyDrainDelta'
        ]);
        if (signedDelta !== null) {
          // Energy cannot rise during a match; tolerate either signed or cost-style values.
          endEnergy = signedDelta <= 0 ? startEnergy + signedDelta : startEnergy - signedDelta;
        }
      }
      if (endEnergy === null) {
        var cost = pickNumber(estimate, [
          'netDrain', 'energyCost', 'estimatedEnergyCost', 'energyDrain', 'estimatedEnergyDrain', 'drain',
          'energyLoss', 'matchEnergyCost', 'cost', 'totalDrain', 'totalCost', 'drainAmount', 'estimatedEnergy'
        ]);
        if (cost !== null) endEnergy = startEnergy - Math.abs(cost);
      }

      endLoad = pickNumber(estimate, [
        'endFatigueLoad', 'fatigueLoadAfter', 'loadAfter', 'finalFatigueLoad', 'finalLoad', 'newFatigueLoad'
      ]);
      loadDelta = pickNumber(estimate, [
        'fatigueLoadDelta', 'estimatedFatigueLoad', 'loadDelta', 'matchLoadDelta', 'fatigueDelta',
        'loadGain', 'estimatedLoadGain', 'fatigueLoadGain', 'fatigueGain', 'matchFatigueDelta',
        'loadAdded', 'fatigueLoadAdded'
      ]);
    }

    if (endEnergy === null) endEnergy = startEnergy - fallbackDrain;
    if (endLoad === null) {
      if (loadDelta !== null) endLoad = startLoad + Math.abs(loadDelta);
      else endLoad = startLoad + fallbackLoad;
    } else if (loadDelta === null) {
      loadDelta = endLoad - startLoad;
    }

    endEnergy = Math.round(clamp(endEnergy, 0, 100));
    endLoad = Math.max(0, Math.round(endLoad));
    return {
      endEnergy: endEnergy,
      endFatigueLoad: endLoad,
      matchEnergyDelta: endEnergy - Math.round(startEnergy),
      matchLoadDelta: endLoad - Math.round(startLoad)
    };
  }

  function createEmptyStats() {
    return {
      minutes: 0,
      points: 0,
      fgm: 0,
      fga: 0,
      made2: 0,
      made3: 0,
      att2: 0,
      att3: 0,
      ftm: 0,
      fta: 0,
      assists: 0,
      rebounds: 0,
      steals: 0,
      blocks: 0,
      turnovers: 0,
      fouls: 0,
      drives: 0,
      plusMinus: 0
    };
  }

  function reconcileStats(stats, teamScore) {
    var keys = ['made2', 'made3', 'att3', 'ftm', 'fta', 'assists', 'rebounds',
      'steals', 'blocks', 'turnovers', 'fouls', 'drives'];
    for (var k = 0; k < keys.length; k++) {
      stats[keys[k]] = Math.max(0, Math.round(num(stats[keys[k]], 0)));
    }

    if (stats.made3 > stats.att3) stats.att3 = stats.made3;
    if (stats.fga < stats.att3 + stats.made2) stats.fga = stats.att3 + stats.made2;
    stats.fgm = stats.made2 + stats.made3;
    if (stats.fga < stats.fgm) stats.fga = stats.fgm;
    stats.att2 = Math.max(0, stats.fga - stats.att3);
    if (stats.att2 < stats.made2) {
      stats.att2 = stats.made2;
      stats.fga = stats.att2 + stats.att3;
    }
    if (stats.ftm > stats.fta) stats.fta = stats.ftm;
    stats.points = 2 * stats.made2 + 3 * stats.made3 + stats.ftm;

    // Final invariant guard: player points can never exceed team points.
    var guard = 0;
    while (stats.points > teamScore && guard < 1000) {
      if (stats.ftm > 0) {
        stats.ftm -= 1;
        stats.fta = Math.max(stats.fta, stats.ftm);
      } else if (stats.made2 > 0) {
        stats.made2 -= 1;
      } else if (stats.made3 > 0) {
        stats.made3 -= 1;
      } else {
        break;
      }
      guard += 1;
      if (stats.made3 > stats.att3) stats.att3 = stats.made3;
      if (stats.fga < stats.att3 + stats.made2) stats.fga = stats.att3 + stats.made2;
      stats.fgm = stats.made2 + stats.made3;
      if (stats.fga < stats.fgm) stats.fga = stats.fgm;
      stats.att2 = Math.max(0, stats.fga - stats.att3);
      if (stats.att2 < stats.made2) {
        stats.att2 = stats.made2;
        stats.fga = stats.att2 + stats.att3;
      }
      stats.points = 2 * stats.made2 + 3 * stats.made3 + stats.ftm;
    }
  }

  function computeConservativeRating(stats, won, plusMinus) {
    var rating = 5.4 +
      stats.points * 0.065 +
      stats.assists * 0.095 +
      stats.rebounds * 0.055 +
      (stats.steals + stats.blocks) * 0.11 -
      stats.turnovers * 0.11 -
      stats.fouls * 0.05 +
      (won ? 0.25 : -0.25) +
      clamp(plusMinus * 0.015, -0.35, 0.35);
    rating = clamp(rating, 4.2, 8.2);
    rating = Math.round(rating * 10) / 10;
    return clamp(rating, 4.2, 8.2);
  }

  // =========================================================================
  // Core possession-based quick simulation (pure: does not mutate state)
  // =========================================================================

  function simulateMatchCore(state, fixture, opts) {
    opts = opts || {};
    fixture = fixture || {};

    var model = NSB.match && NSB.match.model;
    var competition = fixture.competition || 'league';
    var workRate = opts.workRate || 'normal';
    var posture = opts.posture || 'balanced';
    var requestedLoadManagement = Boolean(opts.loadManagement);

    var myTeam = null;
    if (isIntlComp(competition)) {
      myTeam = getNationalTeamSafe(state);
      if (!myTeam) myTeam = getTeamByIdSafe(state && state.player ? state.player.teamId : null);
    } else {
      myTeam = getTeamByIdSafe(state && state.player ? state.player.teamId : null);
    }
    if (!myTeam && state && state.player && state.player.team && typeof state.player.team === 'object') {
      myTeam = state.player.team;
    }
    if (!myTeam) {
      myTeam = { id: state && state.player ? state.player.teamId : 'MY', rating: 65 };
    }

    var oppTeam = getTeamByIdSafe(fixture.opponentId);
    if (!oppTeam && fixture.opponent && typeof fixture.opponent === 'object') {
      oppTeam = fixture.opponent;
    }
    if (!oppTeam) {
      oppTeam = { id: fixture.opponentId, rating: num(fixture.opponentRating, 65) };
    }

    var oppRating = getEffectiveRatingSafe(state, oppTeam, fixture.opponentId);
    var myRating = isIntlComp(competition)
      ? ((typeof myTeam.rating === 'number' && isFinite(myTeam.rating)) ? myTeam.rating : 65)
      : getEffectiveRatingSafe(state, myTeam, myTeam.id);
    var myTeamForCtx = (myRating !== (typeof myTeam.rating === 'number' ? myTeam.rating : null))
      ? cloneWithRating(myTeam, myRating)
      : myTeam;
    var oppTeamForCtx = (oppRating !== (typeof oppTeam.rating === 'number' ? oppTeam.rating : null))
      ? cloneWithRating(oppTeam, oppRating)
      : oppTeam;

    var role = getSquadRoleSafe(state, myTeam);
    var importance = getImportanceSafe(state, fixture);
    var importanceLevel = (importance && typeof importance.level === 'number') ? importance.level : 3;
    var loadMgmtEligible = Boolean(importance && importance.loadMgmtEligible);
    var loadManagement = requestedLoadManagement && loadMgmtEligible;

    var effSkills = getEffectiveSkillsSafe(state);
    var playerOvr = getPlayerOvrSafe(state, effSkills);

    // Target minutes: exact role/importance/load-management logic from matchengine.
    var roleTarget = (role && typeof role.targetMinutes === 'number' && isFinite(role.targetMinutes))
      ? role.targetMinutes
      : 30;
    var targetMinutes = roleTarget;
    if (role && role.garbageTimeOnly) {
      if (role.provingCameo) {
        targetMinutes = 6;
      } else if (importanceLevel <= 2 && role.ovrGap > -18) {
        targetMinutes = 5;
      } else {
        targetMinutes = 0;
      }
    } else if (loadManagement && loadMgmtEligible) {
      targetMinutes = clamp(roleTarget - 10, 18, 25);
    } else if (role && role.id === 'deep_bench') {
      if (importanceLevel <= 2) targetMinutes += 5;
      else if (importanceLevel >= 4) targetMinutes = Math.max(4, targetMinutes - 4);
    } else if (role && role.id === 'sixth_man') {
      if (importanceLevel <= 2) targetMinutes += 3;
      else if (importanceLevel >= 4) targetMinutes = Math.max(14, targetMinutes - 2);
    } else {
      if (importanceLevel >= 4) targetMinutes = clamp(targetMinutes + 3, 26, 38);
      else if (importanceLevel <= 2) targetMinutes = Math.max(22, targetMinutes - 3);
    }

    var didNotPlay = targetMinutes <= 0;
    var playerIsHome = true;
    if (typeof fixture.isHome === 'boolean') {
      playerIsHome = fixture.isHome;
    } else if (fixture.homeId !== null && fixture.homeId !== undefined && myTeam && myTeam.id === fixture.homeId) {
      playerIsHome = true;
    } else if (fixture.awayId !== null && fixture.awayId !== undefined && myTeam && myTeam.id === fixture.awayId) {
      playerIsHome = false;
    }

    var p = (state && state.player) || {};
    var startEnergyRaw = num(p.energy, 100);
    var fatigueStart = num(p.fatigueLoad, 0);

    // Conservative anti-exploit player efficiency factor.
    var simKmEff = 0.45 + clamp((playerOvr - oppRating) * 0.0020, -0.05, 0.05);
    if (startEnergyRaw < 50) simKmEff -= (50 - startEnergyRaw) * 0.0018;
    if (fatigueStart >= 55) simKmEff -= (fatigueStart - 55) * 0.0012;
    simKmEff += (Math.random() - 0.52) * 0.14;
    simKmEff = clamp(simKmEff, 0.34, 0.56);

    var liveRating = clamp(5.7 + ((simKmEff - 0.34) / 0.22) * 0.7, 5.7, 6.4);
    var onCourtMods = computeConservativeOnCourtDeltas(
      myRating, liveRating, workRate, posture, startEnergyRaw, fatigueStart
    );
    var zeroMods = { offDelta: 0, defDelta: 0 };

    var myCtx = makeTeamContext(myTeamForCtx, playerIsHome);
    var oppCtx = makeTeamContext(oppTeamForCtx, !playerIsHome);
    var playerCtx = buildAttributionContext(
      state, role, effSkills, playerOvr, myRating, oppRating, simKmEff, posture, workRate
    );

    var stats = createEmptyStats();
    var myScore = 0;
    var oppScore = 0;
    var quarterScores = { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
    var myTeamFouls = 0;
    var oppTeamFouls = 0;
    var plusMinus = 0;
    var fouledOut = false;
    var playedMinutesRaw = 0;
    var rotationAccumulator = 0.5;
    var onCourtShare = didNotPlay ? 0 : clamp(targetMinutes / 40, 0, 1);
    var lastPairOnCourt = false;
    var overtimePeriods = 0;
    var wentToOvertime = false;

    var posUpper = String(playerCtx.position || 'PG').toUpperCase();
    var foulShare = posUpper === 'C' ? 0.24 :
      posUpper === 'PF' ? 0.22 :
      posUpper === 'SF' ? 0.20 :
      posUpper === 'SG' ? 0.18 : 0.17;

    function addQuarterScore(periodIndex, periodMy, periodOpp) {
      var homePts = playerIsHome ? periodMy : periodOpp;
      var awayPts = playerIsHome ? periodOpp : periodMy;
      if (periodIndex < 4) {
        quarterScores.home[periodIndex] = homePts;
        quarterScores.away[periodIndex] = awayPts;
      } else {
        quarterScores.home.push(homePts);
        quarterScores.away.push(awayPts);
      }
    }

    function trackTeamFouls(ev, isMyOffense) {
      if (!ev) return;
      var defFouls = Math.max(0, Math.floor(num(ev.defFoulsCommitted, 0)));
      var offFouls = Math.max(0, Math.floor(num(ev.offFoulsCommitted, 0)));
      if (isMyOffense) {
        myTeamFouls += offFouls;
        oppTeamFouls += defFouls;
      } else {
        oppTeamFouls += offFouls;
        myTeamFouls += defFouls;
      }
    }

    function addPersonalFoul() {
      if (fouledOut) return;
      stats.fouls += 1;
      if (stats.fouls >= 5) {
        stats.fouls = 5;
        fouledOut = true;
      }
    }

    function handleOnCourtEvent(ev, isMyOffense) {
      if (didNotPlay || fouledOut) return;
      var event = ev || {};
      var eventPoints = Math.max(0, num(event.points, 0));

      // Plus-minus counts team points for/against while the player is on court.
      if (isMyOffense) plusMinus += eventPoints;
      else plusMinus -= eventPoints;

      var delta = null;
      if (model && typeof model.attributePossession === 'function') {
        try {
          delta = model.attributePossession(event, Boolean(isMyOffense), playerCtx);
        } catch (e) { delta = null; }
      }

      if (delta) {
        stats.made2 += num(delta.made2, 0);
        stats.made3 += num(delta.made3, 0);
        stats.fgm += num(delta.fgm, 0);
        stats.fga += num(delta.fga, 0);
        stats.att3 += num(delta.att3, 0);
        stats.ftm += num(delta.ftm, 0);
        stats.fta += num(delta.fta, 0);
        stats.assists += num(delta.assists, 0);
        stats.rebounds += num(delta.rebounds, 0);
        stats.steals += num(delta.steals, 0);
        stats.blocks += num(delta.blocks, 0);
        stats.turnovers += num(delta.turnovers, 0);
        if (typeof delta.drives === 'number' && isFinite(delta.drives)) {
          stats.drives += Math.max(0, delta.drives);
        }
      }

      if (isMyOffense) {
        if (num(event.offFoulsCommitted, 0) > 0 && delta && num(delta.turnovers, 0) > 0) {
          addPersonalFoul();
        }
      } else {
        var defensiveFouls = Math.max(0, Math.floor(num(event.defFoulsCommitted, 0)));
        for (var f = 0; f < defensiveFouls && !fouledOut; f++) {
          if (Math.random() < foulShare) addPersonalFoul();
        }
      }
    }

    function pickOnCourt() {
      if (didNotPlay || fouledOut) return false;
      if (onCourtShare >= 0.999) return true;
      if (onCourtShare <= 0) return false;
      rotationAccumulator += onCourtShare;
      if (rotationAccumulator >= 1 - 1e-9) {
        rotationAccumulator -= 1;
        return true;
      }
      return false;
    }

    function playPeriod(periodIndex, basePossessions, periodMinutes, resetFouls) {
      if (resetFouls) {
        myTeamFouls = 0;
        oppTeamFouls = 0;
      }
      var base = Math.max(0, num(basePossessions, 18.5));
      var count = Math.floor(base) + (Math.random() < (base % 1) ? 1 : 0);
      var periodMy = 0;
      var periodOpp = 0;
      var minutesPerPair = count > 0 ? periodMinutes / count : 0;

      for (var i = 0; i < count; i++) {
        var onCourtPair = pickOnCourt();
        if (onCourtPair) playedMinutesRaw += minutesPerPair;
        var mods = onCourtPair ? onCourtMods : zeroMods;

        // MY offensive possession
        var evMy = model.simulatePossession(
          contextWithModifiers(myCtx, 0, mods.offDelta, 0),
          contextWithModifiers(oppCtx, oppTeamFouls, 0, 0)
        );
        var ptsMy = Math.max(0, num(evMy && evMy.points, 0));
        myScore += ptsMy;
        periodMy += ptsMy;
        if (onCourtPair && !didNotPlay && !fouledOut) {
          handleOnCourtEvent(evMy, true);
        }
        trackTeamFouls(evMy, true);

        // OPP offensive possession
        var onCourtOpp = onCourtPair && !didNotPlay && !fouledOut;
        var defDelta = onCourtOpp ? mods.defDelta : 0;
        var evOpp = model.simulatePossession(
          contextWithModifiers(oppCtx, 0, 0, 0),
          contextWithModifiers(myCtx, myTeamFouls, 0, defDelta)
        );
        var ptsOpp = Math.max(0, num(evOpp && evOpp.points, 0));
        oppScore += ptsOpp;
        periodOpp += ptsOpp;
        if (onCourtOpp) {
          handleOnCourtEvent(evOpp, false);
        }
        trackTeamFouls(evOpp, false);
        lastPairOnCourt = onCourtOpp && !fouledOut;
      }

      addQuarterScore(periodIndex, periodMy, periodOpp);
    }

    if (!model || typeof model.simulatePossession !== 'function') {
      throw new Error('NSB.match.model.simulatePossession indisponível');
    }

    var cfg = model.CONFIG || {};
    var possessionsPerQuarter = num(cfg.possessionsPerQuarter, 18.5);
    var possessionsPerOT = num(cfg.possessionsPerOT, 9.25);
    var maxOvertimes = num(cfg.maxOvertimes, 2);

    // Regulation: 4 x 10-minute FIBA quarters, team fouls reset each quarter.
    for (var q = 0; q < 4; q++) {
      playPeriod(q, possessionsPerQuarter, 10, true);
    }

    // Overtime: 5 minutes, Q4 team fouls carry over into OT (FIBA rule).
    while (myScore === oppScore && overtimePeriods < maxOvertimes) {
      wentToOvertime = true;
      playPeriod(4 + overtimePeriods, possessionsPerOT, 5, false);
      overtimePeriods += 1;
    }

    // Guaranteed clean resolution after max overtimes: higher-rated side gets +2,
    // equal ratings resolve randomly. Never leaves a tied final score.
    if (myScore === oppScore) {
      var tiebreakMy;
      if (myRating > oppRating) tiebreakMy = true;
      else if (oppRating > myRating) tiebreakMy = false;
      else tiebreakMy = Math.random() < 0.5;

      if (tiebreakMy) myScore += 2;
      else oppScore += 2;

      var lastQuarterIdx = quarterScores.home.length - 1;
      if (tiebreakMy) {
        if (playerIsHome) quarterScores.home[lastQuarterIdx] += 2;
        else quarterScores.away[lastQuarterIdx] += 2;
      } else {
        if (playerIsHome) quarterScores.away[lastQuarterIdx] += 2;
        else quarterScores.home[lastQuarterIdx] += 2;
      }
      if (lastPairOnCourt && !didNotPlay && !fouledOut) {
        plusMinus += tiebreakMy ? 2 : -2;
      }
    }

    var playedMinutes = 0;
    if (!didNotPlay) {
      if (playedMinutesRaw > 0) playedMinutes = Math.max(1, Math.round(playedMinutesRaw));
      else playedMinutes = Math.max(1, Math.round(targetMinutes));
    }
    stats.minutes = playedMinutes;
    stats.plusMinus = Math.round(plusMinus);
    // Estimate conservative drives when attributePossession doesn't emit delta.drives
    if (!didNotPlay && stats.drives === 0 && playedMinutes > 0) {
      var dribbleSkill = (effSkills && typeof effSkills.dribbling === 'number') ? effSkills.dribbling : 40;
      var drivePosId = (state && state.player && state.player.position) || 'PG';
      var driveRate = (drivePosId === 'PG' || drivePosId === 'SG') ? 0.34 : (drivePosId === 'SF' ? 0.28 : 0.14);
      var estDrives = Math.round((stats.made2 * 0.55 + stats.assists * 0.20 + playedMinutes * 0.04) * (0.7 + driveRate) * (0.85 + dribbleSkill / 250));
      stats.drives = Math.max(playedMinutes >= 12 ? 1 : 0, Math.min(8, estDrives));
    }
    reconcileStats(stats, myScore);

    var won = myScore > oppScore;
    var rating = didNotPlay ? 6.0 : computeConservativeRating(stats, won, plusMinus);
    var efficiency = didNotPlay ? 0.55 : clamp((rating - 4.2) / 4.0, 0, 1);

    var ddCount = 0;
    if (stats.points >= 10) ddCount += 1;
    if (stats.assists >= 10) ddCount += 1;
    if (stats.rebounds >= 10) ddCount += 1;
    if (stats.steals >= 10) ddCount += 1;
    if (stats.blocks >= 10) ddCount += 1;

    var energyOutcome = estimateEnergyOutcome(
      state, playedMinutes, workRate, loadManagement, effSkills
    );

    var homeScore = playerIsHome ? myScore : oppScore;
    var awayScore = playerIsHome ? oppScore : myScore;

    return {
      fixture: fixture,
      competition: competition,
      homeScore: homeScore,
      awayScore: awayScore,
      playerScore: myScore,
      oppScore: oppScore,
      won: won,
      wentToOvertime: wentToOvertime,
      overtimePeriods: overtimePeriods,
      quarterScores: quarterScores,
      didNotPlay: didNotPlay,
      fouledOut: fouledOut,
      loadManagement: loadManagement,
      workRate: workRate,
      posture: posture,
      role: role,
      importance: importance,
      endEnergy: energyOutcome.endEnergy,
      matchEnergyDelta: energyOutcome.matchEnergyDelta,
      rating: rating,
      efficiency: efficiency,
      doubleDouble: ddCount >= 2,
      tripleDouble: ddCount >= 3,
      isQuickSim: true,
      stats: stats
    };
  }

  // =========================================================================
  // Career/post-match integration
  // =========================================================================

  function pickOutcomeCash(outcome) {
    if (!outcome || typeof outcome !== 'object') return null;
    var containers = [outcome];
    var nestedKeys = ['financials', 'finance', 'breakdown', 'report', 'economy', 'energyReport', 'summary'];
    for (var n = 0; n < nestedKeys.length; n++) {
      if (outcome[nestedKeys[n]] && typeof outcome[nestedKeys[n]] === 'object') {
        containers.push(outcome[nestedKeys[n]]);
      }
    }
    var primaryKeys = ['cashEarned', 'netCash', 'cashDelta', 'matchCash', 'netIncome', 'earned', 'net', 'total'];
    var secondaryKeys = ['grossCash', 'totalCash', 'cash'];
    var c, keys, i, value;
    for (c = 0; c < containers.length; c++) {
      keys = primaryKeys;
      for (i = 0; i < keys.length; i++) {
        value = containers[c][keys[i]];
        if (typeof value === 'number' && isFinite(value)) return value;
      }
    }
    for (c = 0; c < containers.length; c++) {
      keys = secondaryKeys;
      for (i = 0; i < keys.length; i++) {
        value = containers[c][keys[i]];
        if (typeof value === 'number' && isFinite(value)) return value;
      }
    }
    return null;
  }

  function extractCashEarned(careerOutcome, state, cashBefore) {
    if (typeof careerOutcome === 'number' && isFinite(careerOutcome)) return careerOutcome;
    var cash = pickOutcomeCash(careerOutcome);
    if (cash !== null) return cash;
    if (cashBefore !== null && state && state.player &&
        typeof state.player.cash === 'number' && isFinite(state.player.cash)) {
      var diff = state.player.cash - cashBefore;
      if (isFinite(diff)) return diff;
    }
    return 0;
  }

  function buildSummary(result, cashEarned, careerOutcome) {
    var st = result.stats;
    var summary = {
      fixture: result.fixture,
      competition: result.competition,
      homeScore: result.homeScore,
      awayScore: result.awayScore,
      playerScore: result.playerScore,
      oppScore: result.oppScore,
      won: result.won,
      wentToOvertime: result.wentToOvertime,
      overtimePeriods: result.overtimePeriods,
      didNotPlay: result.didNotPlay,
      fouledOut: result.fouledOut,
      rating: result.rating,
      efficiency: result.efficiency,
      doubleDouble: result.doubleDouble,
      tripleDouble: result.tripleDouble,
      minutes: st.minutes,
      points: st.points,
      assists: st.assists,
      rebounds: st.rebounds,
      steals: st.steals,
      blocks: st.blocks,
      turnovers: st.turnovers,
      fouls: st.fouls,
      fgm: st.fgm,
      fga: st.fga,
      made2: st.made2,
      made3: st.made3,
      att2: st.att2,
      att3: st.att3,
      ftm: st.ftm,
      fta: st.fta,
      plusMinus: st.plusMinus,
      endEnergy: result.endEnergy,
      endFatigueLoad: result.endFatigueLoad,
      cashEarned: cashEarned,
      isQuickSim: true
    };
    if (careerOutcome && typeof careerOutcome === 'object') {
      if (typeof careerOutcome.headline === 'string') summary.headline = careerOutcome.headline;
      else if (typeof careerOutcome.news === 'string') summary.headline = careerOutcome.news;
    }
    return summary;
  }

  function simulatePlayerMatch(state, fixture, opts) {
    opts = opts || {};
    if (!fixture) {
      return { ok: false, reason: 'fixture_invalid', result: null, summary: null };
    }

    if (!opts.bypassPolicy) {
      var can = canQuickSimFixture(state, fixture);
      if (!can.allowed) {
        return {
          ok: false,
          reason: can.reason,
          lockedKnockout: Boolean(can.lockedKnockout),
          warnKnockout: Boolean(can.warnKnockout),
          result: null,
          summary: null
        };
      }
    }

    var result = simulateMatchCore(state, fixture, opts);
    var cashBefore = null;
    if (state && state.player && typeof state.player.cash === 'number' && isFinite(state.player.cash)) {
      cashBefore = state.player.cash;
    }

    var careerOutcome = null;
    if (NSB.systems && NSB.systems.career &&
        typeof NSB.systems.career.applyPostMatchCareer === 'function') {
      careerOutcome = NSB.systems.career.applyPostMatchCareer(state, result);
    }

    var cashEarned = extractCashEarned(careerOutcome, state, cashBefore);
    var summary = buildSummary(result, cashEarned, careerOutcome);
    return { ok: true, result: result, summary: summary };
  }

  function simToNextKeyMatch(state, opts) {
    opts = opts || {};
    var maxGames = (typeof opts.maxGames === 'number' && isFinite(opts.maxGames))
      ? Math.max(0, Math.floor(opts.maxGames)) : 20;
    var minEnergy = (typeof opts.minEnergy === 'number' && isFinite(opts.minEnergy))
      ? opts.minEnergy : 35;
    var maxFatigueLoad = (typeof opts.maxFatigueLoad === 'number' && isFinite(opts.maxFatigueLoad))
      ? opts.maxFatigueLoad : 75;

    var startEnergy = (state && state.player && typeof state.player.energy === 'number')
      ? state.player.energy : 0;

    var gamesSimmed = 0;
    var wins = 0;
    var losses = 0;
    var totalPts = 0;
    var totalAst = 0;
    var totalReb = 0;
    var ratingSum = 0;
    var cashEarned = 0;
    var matches = [];
    var stopReason = '';
    var nextFixture = null;

    while (gamesSimmed < maxGames) {
      if (state && state.season && state.season.finished) {
        stopReason = 'season_finished';
        break;
      }
      var pendingDilemma = (NSB.systems.event && typeof NSB.systems.event.getPendingDilemma === 'function')
        ? NSB.systems.event.getPendingDilemma(state)
        : (state && state.pendingEvent);
      if (pendingDilemma) {
        stopReason = 'pending_event';
        break;
      }
      if (!state || !state.player || state.player.energy < minEnergy) {
        stopReason = 'low_energy';
        break;
      }
      if ((state.player.fatigueLoad || 0) >= maxFatigueLoad) {
        stopReason = 'high_fatigue';
        break;
      }

      var fix = null;
      if (NSB.systems && NSB.systems.league &&
          typeof NSB.systems.league.getPlayerNextFixture === 'function') {
        fix = NSB.systems.league.getPlayerNextFixture(state);
      }
      if (!fix) {
        stopReason = 'no_fixture';
        break;
      }

      var can = canQuickSimFixture(state, fix);
      if (!can.allowed) {
        stopReason = can.lockedKnockout ? 'knockout_locked' : 'policy_disabled';
        nextFixture = fix;
        break;
      }

      if (isKeyMatch(state, fix)) {
        stopReason = 'key_match';
        nextFixture = fix;
        break;
      }

      var sim = simulatePlayerMatch(state, fix, opts);
      if (!sim || !sim.ok) {
        stopReason = (sim && sim.reason) ? sim.reason : 'sim_failed';
        nextFixture = fix;
        break;
      }

      var result = sim.result;
      var summary = sim.summary;
      gamesSimmed += 1;
      if (result.won) wins += 1;
      else losses += 1;
      totalPts += summary.points || 0;
      totalAst += summary.assists || 0;
      totalReb += summary.rebounds || 0;
      ratingSum += (typeof result.rating === 'number' && isFinite(result.rating)) ? result.rating : 0;
      cashEarned += (typeof summary.cashEarned === 'number' && isFinite(summary.cashEarned))
        ? summary.cashEarned : 0;
      matches.push(summary);
    }

    if (!stopReason) stopReason = 'max_games';

    var endEnergyRaw = (state && state.player && typeof state.player.energy === 'number')
      ? state.player.energy : startEnergy;
    var endFatigueRaw = (state && state.player && typeof state.player.fatigueLoad === 'number')
      ? state.player.fatigueLoad : 0;

    return {
      ok: true,
      gamesSimmed: gamesSimmed,
      wins: wins,
      losses: losses,
      totalPts: totalPts,
      totalAst: totalAst,
      totalReb: totalReb,
      ratingSum: ratingSum,
      avgPts: gamesSimmed > 0 ? totalPts / gamesSimmed : 0,
      avgAst: gamesSimmed > 0 ? totalAst / gamesSimmed : 0,
      avgReb: gamesSimmed > 0 ? totalReb / gamesSimmed : 0,
      avgRating: gamesSimmed > 0 ? ratingSum / gamesSimmed : 0,
      cashEarned: cashEarned,
      startEnergy: Math.round(startEnergy),
      endEnergy: Math.round(endEnergyRaw),
      endFatigueLoad: Math.round(endFatigueRaw),
      stopReason: stopReason,
      nextFixture: nextFixture,
      matches: matches
    };
  }

  NSB.systems.quickSim = {
    isKnockoutFixture: isKnockoutFixture,
    canQuickSimFixture: canQuickSimFixture,
    isKeyMatch: isKeyMatch,
    simulateMatchCore: simulateMatchCore,
    simulatePlayerMatch: simulatePlayerMatch,
    simToNextKeyMatch: simToNextKeyMatch
  };
})(window.NSB);
