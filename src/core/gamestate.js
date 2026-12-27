(function (NSB) {
  'use strict';

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  NSB.core.clamp = clamp;

  NSB.core.createCareerState = function (config) {
    var pos = NSB.data.POSITIONS.find(function (p) { return p.id === config.position; }) || NSB.data.POSITIONS[0];
    var division = NSB.data.getDivision(3);
    var starterTeam = division.teams.find(function (t) { return t.id === config.teamId; }) || division.teams[0];

    var state = {
      version: 2,
      createdAt: Date.now(),
      player: {
        name: (config.name || 'Alex Silva').trim(),
        age: 18,
        number: Number(config.number) || 10,
        position: pos.id,
        avatar: {
          skin: config.skin || '#E8B892',
          hair: config.hair || '#2C1B18',
          band: config.band || '#F26419'
        },
        teamId: starterTeam.id,
        divisionId: division.id,
        cash: 140,
        energy: 95,
        freshBoost: false,
        fatigueLoad: 0,
        consecutiveDnps: 0,
        recentForm: [], // last 5 matches: { rating, efficiency, points, assists, minutes, plusMinus }
        wage: division.baseWage,
        contract: {
          seasonsLeft: 1,
          winBonus: division.winBonus,
          pointBonus: 0
        },
        skills: {
          shooting2: pos.baseSkills.shooting2,
          shooting3: pos.baseSkills.shooting3,
          passing: pos.baseSkills.passing,
          dribbling: pos.baseSkills.dribbling,
          defense: pos.baseSkills.defense,
          speed: pos.baseSkills.speed
        },
        skillXp: {
          shooting2: 0,
          shooting3: 0,
          passing: 0,
          dribbling: 0,
          defense: 0,
          speed: 0
        },
        skillLastUsed: {
          shooting2: 0,
          shooting3: 0,
          passing: 0,
          dribbling: 0,
          defense: 0,
          speed: 0
        },
        relations: {
          coach: 44,
          team: 46,
          fans: 22,
          personal: 62
        },
        partner: {
          active: false,
          name: null,
          metRound: 0
        },
        staff: {
          agentId: null,
          trainerId: null
        },
        inventory: {
          consumables: { 'nrg-can': 2 },
          gearOwned: [],
          gearEquipped: {
            shoes: null,
            sleeve: null,
            headband: null,
            brace: null
          },
          lifestyleOwned: []
        },
        sponsor: null, // { id, gamesLeft }
        trainedThisRound: false,
        interactedThisRound: false,
        restedThisRound: false,
        careerStats: {
          games: 0,
          wins: 0,
          minutes: 0,
          points: 0,
          assists: 0,
          steals: 0,
          rebounds: 0,
          made3: 0,
          doubleDoubles: 0,
          tripleDoubles: 0,
          mvps: 0,
          trophies: 0,
          cupTrophies: 0,
          intlCaps: 0,
          intlPoints: 0,
          ratingSum: 0,
          bestMatchPoints: 0,
          bestMatchAssists: 0,
          bestMatchRating: 0,
          winStreak: 0,
          bestWinStreak: 0
        },
        trophyHistory: [],
        clubHistory: [
          { season: 1, teamId: starterTeam.id, divisionId: division.id }
        ],
        seasonStats: {
          games: 0,
          minutes: 0,
          points: 0,
          assists: 0,
          steals: 0,
          rebounds: 0,
          mvps: 0,
          ratingSum: 0
        }
      },
      season: {
        number: 1,
        round: 0,
        leagues: {},
        fixtures: [],
        standings: [],
        topScorers: [],
        finished: false,
        cup: null,
        pendingSpecialMatch: null, // { competition: 'cup' | 'intl', ... }
        calendar: null
      },
      casinoStats: {
        netProfit: 0,
        handsPlayed: 0
      },
      news: [
        {
          id: 'welcome-1',
          round: 1,
          icon: '📰',
          text: 'Bem-vindo ao ' + starterTeam.name + '! Mostra serviço nos treinos e nas Jogadas Chave 2D!'
        },
        {
          id: 'welcome-2',
          round: 1,
          icon: '⚡',
          text: 'Dica NSS: arrasta para apontar os lançamentos, ajusta o efeito na bola, contrata Staff e tenta a sorte no Casino!'
        }
      ],
      modules: {
        enabled: {
          romance: true
        }
      },
      eventHistory: [],
      pendingEvent: null,
      lastMatchSummary: null
    };

    NSB.systems.league.initSeason(state, division.id);
    return state;
  };

  function safeNum(val, fallback) {
    var n = Number(val);
    return isFinite(n) ? n : fallback;
  }

  // Seamless migration & repair for older or partially corrupted saves
  NSB.core.migrateState = function (state) {
    if (!state || !state.player) return state;
    var p = state.player;
    var div = (NSB.data.hasDivision && NSB.data.hasDivision(p.divisionId))
      ? NSB.data.getDivision(p.divisionId)
      : NSB.data.getDivision(3);
    p.divisionId = div.id;
    if (!p.teamId || !div.teams.some(function (t) { return t.id === p.teamId; })) {
      p.teamId = div.teams[0].id;
    }
    if (!p.name || typeof p.name !== 'string') p.name = 'Alex Silva';
    p.age = clamp(Math.round(safeNum(p.age, 18)), 16, 48);
    p.number = clamp(Math.round(safeNum(p.number, 10)), 0, 99);
    if (!NSB.data.POSITIONS.some(function (pos) { return pos.id === p.position; })) {
      p.position = NSB.data.POSITIONS[0].id;
    }
    if (!p.avatar || typeof p.avatar !== 'object') {
      p.avatar = { skin: '#E8B892', hair: '#2C1B18', band: '#F26419' };
    }
    p.cash = Math.max(0, Math.round(safeNum(p.cash, 140)));
    p.energy = clamp(safeNum(p.energy, 95), 5, 100);
    p.fatigueLoad = clamp(safeNum(p.fatigueLoad, 0), 0, 100);
    p.consecutiveDnps = Math.max(0, Math.round(safeNum(p.consecutiveDnps, 0)));
    p.wage = Math.max(15, Math.round(safeNum(p.wage, div.baseWage)));

    if (!p.contract || typeof p.contract !== 'object') {
      p.contract = { seasonsLeft: 1, winBonus: div.winBonus, pointBonus: 0 };
    } else {
      p.contract.seasonsLeft = Math.max(1, Math.round(safeNum(p.contract.seasonsLeft, 1)));
      p.contract.winBonus = Math.max(0, Math.round(safeNum(p.contract.winBonus, div.winBonus)));
      p.contract.pointBonus = Math.max(0, Math.round(safeNum(p.contract.pointBonus, 0)));
    }

    var basePos = NSB.data.POSITIONS.find(function (pos) { return pos.id === p.position; }) || NSB.data.POSITIONS[0];
    if (!p.skills || typeof p.skills !== 'object') {
      p.skills = Object.assign({}, basePos.baseSkills);
    }
    if (!isFinite(Number(p.skills.speed))) {
      p.skills.speed = isFinite(Number(p.skills.physical)) ? Number(p.skills.physical) : basePos.baseSkills.speed;
      delete p.skills.physical;
    }
    ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'].forEach(function (k) {
      p.skills[k] = clamp(Math.round(safeNum(p.skills[k], basePos.baseSkills[k])), 1, 99);
    });

    if (!p.skillXp || typeof p.skillXp !== 'object') {
      p.skillXp = { shooting2: 0, shooting3: 0, passing: 0, dribbling: 0, defense: 0, speed: 0 };
    }
    if (!isFinite(Number(p.skillXp.speed))) {
      p.skillXp.speed = isFinite(Number(p.skillXp.physical)) ? Number(p.skillXp.physical) : 0;
      delete p.skillXp.physical;
    }
    ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'].forEach(function (k) {
      p.skillXp[k] = Math.max(0, Math.round(safeNum(p.skillXp[k], 0)));
    });

    if (!p.skillLastUsed || typeof p.skillLastUsed !== 'object') {
      p.skillLastUsed = { shooting2: 0, shooting3: 0, passing: 0, dribbling: 0, defense: 0, speed: 0 };
    } else if (!isFinite(Number(p.skillLastUsed.speed))) {
      p.skillLastUsed.speed = isFinite(Number(p.skillLastUsed.physical)) ? Number(p.skillLastUsed.physical) : 0;
      delete p.skillLastUsed.physical;
    }
    ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'].forEach(function (k) {
      p.skillLastUsed[k] = Math.max(0, Math.round(safeNum(p.skillLastUsed[k], 0)));
    });

    if (!p.relations || typeof p.relations !== 'object') {
      p.relations = { coach: 44, team: 46, fans: 22, personal: 62 };
    }
    p.relations.coach = clamp(Math.round(safeNum(p.relations.coach, 44)), 0, 100);
    p.relations.team = clamp(Math.round(safeNum(p.relations.team, 46)), 0, 100);
    p.relations.fans = clamp(Math.round(safeNum(p.relations.fans, 22)), 0, 100);
    p.relations.personal = clamp(Math.round(safeNum(p.relations.personal, 62)), 0, 100);

    if (!p.inventory || typeof p.inventory !== 'object') {
      p.inventory = {
        consumables: { 'nrg-can': 2 },
        gearOwned: [],
        gearEquipped: { shoes: null, sleeve: null, headband: null, brace: null },
        lifestyleOwned: []
      };
    }
    if (!p.inventory.consumables || typeof p.inventory.consumables !== 'object') p.inventory.consumables = {};
    if (!Array.isArray(p.inventory.gearOwned)) p.inventory.gearOwned = [];
    if (!p.inventory.gearEquipped || typeof p.inventory.gearEquipped !== 'object') {
      p.inventory.gearEquipped = { shoes: null, sleeve: null, headband: null, brace: null };
    }
    if (!Array.isArray(p.inventory.lifestyleOwned)) p.inventory.lifestyleOwned = [];

    if (!p.partner || typeof p.partner !== 'object') {
      p.partner = { active: false, name: null, metRound: 0 };
    }
    if (!p.staff || typeof p.staff !== 'object') {
      p.staff = { agentId: null, trainerId: null };
    }
    if (!Array.isArray(p.trophyHistory)) p.trophyHistory = [];
    if (!Array.isArray(p.clubHistory) || !p.clubHistory.length) {
      p.clubHistory = [{ season: (state.season && state.season.number) || 1, teamId: p.teamId, divisionId: p.divisionId }];
    }
    if (!p.careerStats || typeof p.careerStats !== 'object') {
      p.careerStats = {
        games: 0, wins: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0,
        made3: 0, doubleDoubles: 0, tripleDoubles: 0, mvps: 0, trophies: 0, cupTrophies: 0,
        intlCaps: 0, intlPoints: 0, ratingSum: 0, bestMatchPoints: 0, bestMatchAssists: 0,
        bestMatchRating: 0, winStreak: 0, bestWinStreak: 0
      };
    }
    var cs = p.careerStats;
    cs.games = Math.max(0, Math.round(safeNum(cs.games, 0)));
    cs.wins = Math.max(0, Math.round(safeNum(cs.wins, 0)));
    cs.minutes = Math.max(0, Math.round(safeNum(cs.minutes, cs.games * 26)));
    cs.points = Math.max(0, Math.round(safeNum(cs.points, 0)));
    cs.assists = Math.max(0, Math.round(safeNum(cs.assists, 0)));
    cs.steals = Math.max(0, Math.round(safeNum(cs.steals, 0)));
    cs.rebounds = Math.max(0, Math.round(safeNum(cs.rebounds, 0)));
    cs.made3 = Math.max(0, Math.round(safeNum(cs.made3, 0)));
    cs.doubleDoubles = Math.max(0, Math.round(safeNum(cs.doubleDoubles, 0)));
    cs.tripleDoubles = Math.max(0, Math.round(safeNum(cs.tripleDoubles, 0)));
    cs.mvps = Math.max(0, Math.round(safeNum(cs.mvps, 0)));
    cs.trophies = Math.max(0, Math.round(safeNum(cs.trophies, 0)));
    cs.cupTrophies = Math.max(0, Math.round(safeNum(cs.cupTrophies, 0)));
    cs.intlCaps = Math.max(0, Math.round(safeNum(cs.intlCaps, 0)));
    cs.intlPoints = Math.max(0, Math.round(safeNum(cs.intlPoints, 0)));
    cs.ratingSum = Math.max(0, safeNum(cs.ratingSum, 0));
    cs.bestMatchPoints = Math.max(0, Math.round(safeNum(cs.bestMatchPoints, 0)));
    cs.bestMatchAssists = Math.max(0, Math.round(safeNum(cs.bestMatchAssists, 0)));
    cs.bestMatchRating = Math.max(0, safeNum(cs.bestMatchRating, 0));
    cs.winStreak = Math.max(0, Math.round(safeNum(cs.winStreak, 0)));
    cs.bestWinStreak = Math.max(0, Math.round(safeNum(cs.bestWinStreak, 0)));

    if (!p.seasonStats || typeof p.seasonStats !== 'object') {
      p.seasonStats = { games: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0, mvps: 0, ratingSum: 0 };
    }
    p.seasonStats.games = Math.max(0, Math.round(safeNum(p.seasonStats.games, 0)));
    p.seasonStats.minutes = Math.max(0, Math.round(safeNum(p.seasonStats.minutes, p.seasonStats.games * 26)));
    p.seasonStats.points = Math.max(0, Math.round(safeNum(p.seasonStats.points, 0)));
    p.seasonStats.assists = Math.max(0, Math.round(safeNum(p.seasonStats.assists, 0)));
    p.seasonStats.steals = Math.max(0, Math.round(safeNum(p.seasonStats.steals, 0)));
    p.seasonStats.rebounds = Math.max(0, Math.round(safeNum(p.seasonStats.rebounds, 0)));
    p.seasonStats.mvps = Math.max(0, Math.round(safeNum(p.seasonStats.mvps, 0)));
    p.seasonStats.ratingSum = Math.max(0, safeNum(p.seasonStats.ratingSum, 0));

    if (!Array.isArray(p.recentForm)) p.recentForm = [];

    if (!state.casinoStats || typeof state.casinoStats !== 'object') {
      state.casinoStats = { netProfit: 0, handsPlayed: 0 };
    }
    if (!Array.isArray(state.news)) state.news = [];
    if (!state.modules || typeof state.modules !== 'object') {
      state.modules = { enabled: { romance: true } };
    }
    if (!state.modules.enabled || typeof state.modules.enabled !== 'object') {
      state.modules.enabled = { romance: true };
    }
    if (!Array.isArray(state.eventHistory)) {
      state.eventHistory = [];
    }

    var hasLegacySeason = Boolean(
      state.season && typeof state.season === 'object' &&
      Array.isArray(state.season.fixtures) && state.season.fixtures.length &&
      Array.isArray(state.season.standings) && state.season.standings.length
    );
    var hasMultiLeagues = Boolean(
      state.season && typeof state.season === 'object' &&
      state.season.leagues && typeof state.season.leagues === 'object' &&
      state.season.leagues[String(p.divisionId)] &&
      Array.isArray(state.season.leagues[String(p.divisionId)].fixtures) &&
      state.season.leagues[String(p.divisionId)].fixtures.length
    );

    if (!hasLegacySeason && !hasMultiLeagues) {
      state.season = state.season || { number: 1, round: 0, leagues: {}, fixtures: [], standings: [], topScorers: [], finished: false, cup: null, pendingSpecialMatch: null, calendar: null };
      state.season.number = Math.max(1, Math.round(safeNum(state.season.number, 1)));
      if (NSB.systems.league && NSB.systems.league.initSeason) {
        NSB.systems.league.initSeason(state, p.divisionId);
      }
    } else {
      state.season.number = Math.max(1, Math.round(safeNum(state.season.number, 1)));
      if (NSB.systems.league && NSB.systems.league.ensureLeagues) {
        NSB.systems.league.ensureLeagues(state);
      } else {
        state.season.round = clamp(Math.round(safeNum(state.season.round, 0)), 0, state.season.fixtures.length);
        if (!Array.isArray(state.season.topScorers)) state.season.topScorers = [];
      }
      if (typeof state.season.cup === 'undefined' || !state.season.cup) {
        NSB.systems.league.initCup(state);
      }
      if (typeof state.season.pendingSpecialMatch === 'undefined') {
        state.season.pendingSpecialMatch = null;
      }
      if (!state.season.calendar && NSB.systems.calendar) {
        NSB.systems.calendar.ensureCalendar(state);
      }
    }

    // Drop corrupted pendingEvent that has no valid choices
    if (state.pendingEvent && state.pendingEvent.type === 'dynamic') {
      var pev = state.pendingEvent.event;
      if (!pev || !Array.isArray(pev.choices) || !pev.choices.length) {
        state.pendingEvent = null;
      }
    }

    if (typeof p.freshBoost !== 'boolean') p.freshBoost = false;
    if (typeof p.trainedThisRound !== 'boolean') p.trainedThisRound = false;
    if (typeof p.interactedThisRound !== 'boolean') p.interactedThisRound = false;
    if (typeof p.restedThisRound !== 'boolean') p.restedThisRound = false;
    state.version = 2;

    // Allow registered optional modules to migrate their isolated state slice
    if (NSB.core._registeredModules) {
      NSB.core._registeredModules.forEach(function (mod) {
        if (typeof mod.onMigrate === 'function') {
          try {
            mod.onMigrate(state);
          } catch (err) {
            console.error('Module migrate error (' + mod.id + '):', err);
          }
        }
      });
    }
    return state;
  };

  // Pluggable Extra Module Registry (keeps extra features cleanly decoupled from core)
  NSB.core._registeredModules = NSB.core._registeredModules || [];

  NSB.core.registerModule = function (modDef) {
    if (!modDef || !modDef.id) return;
    var existingIdx = NSB.core._registeredModules.findIndex(function (m) { return m.id === modDef.id; });
    if (existingIdx !== -1) {
      NSB.core._registeredModules[existingIdx] = modDef;
    } else {
      NSB.core._registeredModules.push(modDef);
    }
  };

  NSB.core.getRegisteredModules = function () {
    return NSB.core._registeredModules.slice();
  };

  NSB.core.isModuleEnabled = function (state, moduleId) {
    if (!state || !state.modules || !state.modules.enabled) return true;
    if (typeof state.modules.enabled[moduleId] === 'undefined') return true;
    return Boolean(state.modules.enabled[moduleId]);
  };

  NSB.core.setModuleEnabled = function (state, moduleId, enabled) {
    if (!state) return;
    if (!state.modules) state.modules = { enabled: {} };
    if (!state.modules.enabled) state.modules.enabled = {};
    state.modules.enabled[moduleId] = Boolean(enabled);
    if (!enabled && state.pendingEvent && state.pendingEvent.providerId === moduleId) {
      state.pendingEvent = null;
    }
  };

  /**
   * Computes dynamic Playstyle Archetype & Opportunity Weights from actual Skills + Team chemistry.
   * Rebalanced so Point Guards / Playmakers get authentic high-frequency passing & Pick & Roll reads!
   */
  NSB.core.getDynamicProfile = function (state) {
    var p = state.player;
    var eff = NSB.core.getEffectiveSkills(state);
    var pos = NSB.data.POSITIONS.find(function (x) { return x.id === p.position; }) || NSB.data.POSITIONS[0];
    var teamChem = (p.relations && p.relations.team) || 50;
    var isPG = p.position === 'PG';
    var passEdge = Math.max(0, eff.passing - ((eff.shooting2 + eff.shooting3) / 2));
    var pgBoost = (isPG ? 1.35 : 1.0) + (passEdge > 4 ? Math.min(0.45, passEdge * 0.025) : 0);

    var raw = {
      shoot3: Math.round(pos.momentWeights.shoot3 * 0.35 + eff.shooting3 * 0.65),
      shoot2: Math.round(pos.momentWeights.shoot2 * 0.35 + eff.shooting2 * 0.62),
      pass: Math.round((pos.momentWeights.pass * 0.55 + eff.passing * 0.78) * pgBoost),
      pick_and_roll: Math.round((12 + (isPG ? 16 : 4) + eff.passing * 0.42 + eff.dribbling * 0.25) * (isPG ? 1.15 : 0.85)),
      drive: Math.round(pos.momentWeights.drive * 0.35 + (eff.dribbling * 0.48 + eff.speed * 0.22)),
      defense: Math.round(pos.momentWeights.defense * 0.4 + eff.defense * 0.55),
      // High-percentage looks scale with Team Chemistry & skills
      open_layup: Math.round(5 + (teamChem / 100) * 12 + eff.dribbling * 0.10),
      open_3: Math.round(4 + (teamChem / 100) * 10 + (eff.shooting3 >= 32 ? eff.shooting3 * 0.16 : 0)),
      fastbreak: Math.round(6 + (teamChem / 100) * 10 + (eff.speed * 1.4 + eff.defense + eff.passing * 0.6) * 0.06),
      // Mixed tactical freedom plays (Shoot/Pass & Triple Threat Drive-and-Kick!)
      read_react: Math.round(12 + (eff.passing * 0.30 + (eff.shooting2 + eff.shooting3) * 0.10)),
      triple_threat: Math.round(10 + (eff.dribbling * 0.18 + eff.passing * 0.22 + eff.shooting2 * 0.10))
    };

    var total = 0;
    Object.keys(raw).forEach(function (k) { total += raw[k]; });
    var pct = {};
    Object.keys(raw).forEach(function (k) { pct[k] = Math.round((raw[k] / total) * 100); });

    // Determine dynamic Playstyle Archetype badge from highest skills
    var pairs = [
      { k: 'shooting3', v: eff.shooting3, label: 'Sniper 3PT', emoji: '🔥', desc: 'Recebes muitos triplos e lançamentos livres do perímetro.' },
      { k: 'shooting2', v: eff.shooting2, label: 'Scorer Clássico', emoji: '🎯', desc: 'Especialista de meia-distância, poste baixo e tabela.' },
      { k: 'passing', v: eff.passing, label: 'Maestro', emoji: '🤝', desc: 'Controlas o ataque com Pick & Roll, passes picados e alley-oops.' },
      { k: 'dribbling', v: eff.dribbling, label: 'Slasher 1v1', emoji: '⚡', desc: 'Atacas o cesto com penetrações e contra-ataques explosivos.' },
      { k: 'defense', v: eff.defense, label: 'Muralha Defensiva', emoji: '🛡️', desc: 'Líder na defesa com roubos que lançam contra-ataques.' },
      { k: 'speed', v: eff.speed, label: 'Relâmpago', emoji: '💨', desc: 'Velocidade explosiva para fechar na defesa e voar em contra-ataque.' }
    ];
    pairs.sort(function (a, b) { return b.v - a.v; });
    var top = pairs[0];
    var spread = top.v - pairs[pairs.length - 1].v;
    var archetype = spread <= 6
      ? { label: 'Estrela Polivalente', emoji: '⭐', desc: 'Equilibrado em todas as áreas — perigoso em qualquer jogada.' }
      : top;

    return {
      archetype: archetype,
      weights: raw,
      percentages: pct,
      easyChancePct: pct.open_layup + pct.open_3 + pct.fastbreak,
      playmakingChancePct: pct.pass + pct.pick_and_roll + pct.read_react + pct.triple_threat
    };
  };

  NSB.core.getEffectiveSkills = function (state) {
    var base = state.player.skills;
    var result = {
      shooting2: base.shooting2,
      shooting3: base.shooting3,
      passing: base.passing,
      dribbling: base.dribbling,
      defense: base.defense,
      speed: typeof base.speed === 'number' ? base.speed : (base.physical || 25)
    };

    var equipped = state.player.inventory.gearEquipped || {};
    Object.keys(equipped).forEach(function (slot) {
      var itemId = equipped[slot];
      if (!itemId) return;
      var gear = NSB.data.GEAR.find(function (g) { return g.id === itemId; });
      if (gear && gear.bonuses) {
        Object.keys(gear.bonuses).forEach(function (skillKey) {
          result[skillKey] = clamp(result[skillKey] + gear.bonuses[skillKey], 1, 99);
        });
      }
    });

    // Optional module temporary modifiers (e.g., soreness/buffs for next match)
    if (NSB.core._registeredModules) {
      NSB.core._registeredModules.forEach(function (mod) {
        if (!NSB.core.isModuleEnabled(state, mod.id) || typeof mod.getSkillModifiers !== 'function') return;
        var mods = mod.getSkillModifiers(state);
        if (!mods || typeof mods !== 'object') return;
        Object.keys(mods).forEach(function (skillKey) {
          if (typeof result[skillKey] === 'number' && isFinite(mods[skillKey])) {
            result[skillKey] = clamp(result[skillKey] + Math.round(mods[skillKey]), 1, 99);
          }
        });
      });
    }

    return result;
  };

  NSB.core.getActiveModifierSummaries = function (state) {
    var list = [];
    if (!NSB.core._registeredModules) return list;
    NSB.core._registeredModules.forEach(function (mod) {
      if (!NSB.core.isModuleEnabled(state, mod.id) || typeof mod.getModifierSummaries !== 'function') return;
      var items = mod.getModifierSummaries(state);
      if (Array.isArray(items)) {
        items.forEach(function (it) { if (it) list.push(it); });
      }
    });
    return list;
  };

  NSB.core.getStarRating = function (state) {
    var eff = NSB.core.getEffectiveSkills(state);
    var avg = (eff.shooting2 + eff.shooting3 + eff.passing + eff.dribbling + eff.defense + eff.speed) / 6;
    var stars = 0.5 + (avg / 99) * 4.5;
    return Math.round(stars * 10) / 10;
  };

  /**
   * Maps effective player skills onto the same 40–99 Basketball OVR scale used by Club/National Teams.
   * Rookie ~51 OVR (fits Div 3 rotation), Div 2 star ~68–72 OVR, Div 1 starter ~78–82, Superstar ~88–95.
   */
  NSB.core.getPlayerOvr = function (state) {
    var eff = NSB.core.getEffectiveSkills(state);
    var vals = [eff.shooting2, eff.shooting3, eff.passing, eff.dribbling, eff.defense, eff.speed];
    vals.sort(function (a, b) { return b - a; });
    var avg6 = (vals[0] + vals[1] + vals[2] + vals[3] + vals[4] + vals[5]) / 6;
    var top2 = (vals[0] + vals[1]) / 2;
    var weighted = avg6 * 0.65 + top2 * 0.35;
    return Math.round(clamp(32 + weighted * 0.65, 40, 99));
  };

  NSB.core.getRecentForm = function (state) {
    var list = (state && state.player && state.player.recentForm) || [];
    if (!list.length) {
      return { score: 52, avgRating: null, label: 'Estreia', pillClass: 'pill-dark' };
    }
    var weights = [1.4, 1.2, 1.0, 0.85, 0.7];
    var wSum = 0;
    var sSum = 0;
    var rSum = 0;
    for (var i = 0; i < Math.min(list.length, 5); i++) {
      var g = list[i];
      var w = weights[i] || 0.7;
      var effRatio = typeof g.efficiency === 'number' ? g.efficiency : 0.55;
      var gameScore = clamp(50 + ((g.rating || 6.0) - 6.0) * 14 + (effRatio - 0.52) * 22, 5, 100);
      sSum += gameScore * w;
      rSum += (g.rating || 6.0) * w;
      wSum += w;
    }
    var score = Math.round(sSum / Math.max(0.01, wSum));
    var avgRating = Math.round((rSum / Math.max(0.01, wSum)) * 10) / 10;
    var label = score >= 74 ? 'Em Forma 🔥' : (score >= 56 ? 'Consistente' : (score >= 40 ? 'Irregular' : 'Em Baixa ❄️'));
    var pillClass = score >= 74 ? 'pill-green' : (score >= 56 ? 'pill-cyan' : (score >= 40 ? 'pill-gold' : 'pill-red'));
    return { score: score, avgRating: avgRating, label: label, pillClass: pillClass };
  };

  NSB.core.getLifestyleLevel = function (state) {
    var owned = state.player.inventory.lifestyleOwned || [];
    var pts = 0;
    owned.forEach(function (id) {
      var item = NSB.data.LIFESTYLE.find(function (l) { return l.id === id; });
      if (item) pts += item.lifestylePoints;
    });
    return pts;
  };

  NSB.core.getPassiveEnergyRecovery = function (state) {
    var owned = state.player.inventory.lifestyleOwned || [];
    var bonus = 0;
    owned.forEach(function (id) {
      var item = NSB.data.LIFESTYLE.find(function (l) { return l.id === id; });
      if (item && item.passiveRecovery) bonus += item.passiveRecovery;
    });
    var trainer = NSB.core.getActiveTrainer(state);
    if (trainer && trainer.energyBonus) bonus += trainer.energyBonus;
    return bonus;
  };

  NSB.core.getPassiveFatigueClear = function (state) {
    var owned = state.player.inventory.lifestyleOwned || [];
    var bonus = 0;
    owned.forEach(function (id) {
      var item = NSB.data.LIFESTYLE.find(function (l) { return l.id === id; });
      if (item && item.passiveLoadClear) bonus += item.passiveLoadClear;
    });
    var trainer = NSB.core.getActiveTrainer(state);
    if (trainer && trainer.loadClear) bonus += trainer.loadClear;
    return bonus;
  };

  NSB.core.getActiveAgent = function (state) {
    if (!state || !state.player || !state.player.staff || !state.player.staff.agentId) return null;
    return NSB.data.AGENTS.find(function (a) { return a.id === state.player.staff.agentId; }) || null;
  };

  NSB.core.getActiveTrainer = function (state) {
    if (!state || !state.player || !state.player.staff || !state.player.staff.trainerId) return null;
    return NSB.data.TRAINERS.find(function (t) { return t.id === state.player.staff.trainerId; }) || null;
  };

  /**
   * Realistic Multi-Factor Squad Status & Role with Merit Breakthrough (Anti-Grind!):
   * - Starting on a much stronger club is realistically tough (bench / emergency cameo at first).
   * - HOWEVER, playing solid games (even ~7.0-7.6 rating, NO perfection needed!) unlocks the OVR
   *   ceiling quickly so a skilled human player can earn 6th Man -> Starter -> Star on ANY club!
   */
  NSB.core.getSquadRole = function (stateOrCoachRel, teamOverride) {
    if (typeof stateOrCoachRel === 'number') {
      var c = stateOrCoachRel;
      if (c >= 72) return { id: 'star', label: 'Estrela Titular', momentsBonus: 2, targetMinutes: 33, usageRate: 0.31, starter: true, statusScore: 76, ovrGap: 3, pillClass: 'pill-green' };
      if (c >= 48) return { id: 'starter', label: 'Titular', momentsBonus: 1, targetMinutes: 28, usageRate: 0.26, starter: true, statusScore: 58, ovrGap: 0, pillClass: 'pill-cyan' };
      if (c >= 25) return { id: 'sixth_man', label: '6.º Homem', momentsBonus: 0, targetMinutes: 20, usageRate: 0.22, starter: false, statusScore: 40, ovrGap: -2, pillClass: 'pill-gold' };
      return { id: 'deep_bench', label: 'Fundo do Banco', momentsBonus: -2, targetMinutes: 9, usageRate: 0.17, starter: false, statusScore: 22, ovrGap: -6, pillClass: 'pill-red' };
    }

    var state = stateOrCoachRel;
    var p = state.player;
    var team = teamOverride || NSB.data.getTeamById(p.teamId);
    var playerOvr = NSB.core.getPlayerOvr(state);
    var ovrGap = playerOvr - team.rating;
    var coach = (p.relations && p.relations.coach) || 44;
    var fans = (p.relations && p.relations.fans) || 22;
    var formInfo = NSB.core.getRecentForm(state);
    var recentCount = (p.recentForm && p.recentForm.length) || 0;

    // Steep asymmetric OVR curve on arrival: being under-level starts tough!
    var ovrScore;
    if (ovrGap >= 0) {
      ovrScore = clamp(56 + ovrGap * 3.4, 56, 100);
    } else if (ovrGap >= -4) {
      ovrScore = 56 + ovrGap * 4.5;
    } else {
      ovrScore = clamp(38 + (ovrGap + 4) * 5.2, 0, 38);
    }

    var rawStatus = ovrScore * 0.48 + coach * 0.23 + formInfo.score * 0.22 + fans * 0.07;

    // Merit Breakthrough: strong recent performance + coach trust breaks through OVR caps!
    // Even solid ~7.0-7.5 ratings (form ~68-76) rapidly unlock rotation & starter roles without grinding!
    var formAbove = Math.max(0, formInfo.score - 54);
    var coachAbove = Math.max(0, coach - 48);
    var consistencyBonus = formAbove >= 8 ? Math.min(14, recentCount * 3.2) : 0;
    var meritUnlock = formAbove * 1.45 + coachAbove * 0.72 + consistencyBonus;

    var ovrCap = 100;
    if (ovrGap <= -5) {
      var baseCap = clamp(72 + ovrGap * 4.2, 8, 90);
      ovrCap = clamp(baseCap + meritUnlock, 8, 96);
    }

    // Merit-driven alternative score when a skilled player consistently outperforms their OVR
    var meritDriven = rawStatus;
    if (ovrGap < -4 && (formInfo.score >= 62 || coach >= 60)) {
      var perfBlend = formInfo.score * 0.62 + coach * 0.30 + fans * 0.08;
      var softOvrDrag = Math.min(16, Math.abs(ovrGap) * 0.62);
      meritDriven = Math.max(rawStatus, perfBlend - softOvrDrag + consistencyBonus * 0.5);
    }

    var statusScore = Math.round(clamp(Math.min(meritDriven, ovrCap), 0, 100));
    var hasMeritBreakthrough = ovrGap <= -6 && meritUnlock >= 16;

    // Proving-ground cameo eligibility so an under-level player NEVER gets permanently soft-locked!
    var hasProvingOpportunity = Boolean(p.trainedThisRound || (p.consecutiveDnps || 0) >= 1);

    var tier;
    if (statusScore < 16) {
      var severeDnp = ovrGap <= -18 && !hasMeritBreakthrough && statusScore < 10;
      tier = {
        id: 'dnp_risk',
        label: severeDnp ? 'Não Convocado (DNP)' : 'Suplente Emergência',
        pillClass: 'pill-red',
        targetMinutes: severeDnp ? 0 : 5,
        usageRate: 0.16,
        starter: false,
        garbageTimeOnly: true,
        garbageThreshold: severeDnp ? 24 : 16,
        provingCameo: hasProvingOpportunity,
        momentsBonus: -3,
        warningText: hasProvingOpportunity
          ? 'Abaixo do nível do plantel (OVR ' + playerOvr + ' vs ' + team.rating + '), mas tens uma janela de ~5-6 min para impressionar o mister!'
          : (severeDnp
            ? 'Nível abaixo do plantel (OVR ' + playerOvr + ' vs ' + team.rating + '). Só entras em Garbage Time (+24) — treina antes do jogo para ganhar uma oportunidade!'
            : 'Abaixo do nível da equipa (OVR ' + playerOvr + ' vs ' + team.rating + '). Aproveita os minutos curtos para subir na rotação!')
      };
    } else if (statusScore < 34) {
      tier = {
        id: 'deep_bench',
        label: 'Fundo do Banco',
        pillClass: 'pill-red',
        targetMinutes: 11,
        usageRate: 0.19,
        starter: false,
        garbageTimeOnly: false,
        garbageThreshold: 16,
        provingCameo: false,
        momentsBonus: -2,
        warningText: hasMeritBreakthrough
          ? 'A ganhar a confiança do mister pelo mérito em campo — mais 1–2 bons jogos dão-te papel de 6.º Homem!'
          : (ovrGap <= -6
            ? 'Estás ' + Math.abs(ovrGap) + ' OVR abaixo da equipa — boas exibições (nota 7+) abrem-te rapidamente lugar na rotação!'
            : null)
      };
    } else if (statusScore < 50) {
      tier = {
        id: 'sixth_man',
        label: '6.º Homem',
        pillClass: 'pill-gold',
        targetMinutes: 20,
        usageRate: 0.23,
        starter: false,
        garbageTimeOnly: false,
        garbageThreshold: 18,
        provingCameo: false,
        momentsBonus: 0,
        warningText: hasMeritBreakthrough
          ? '🔥 Subiste por mérito próprio! Continua consistente para conquistar a titularidade!'
          : null
      };
    } else if (statusScore < 68) {
      tier = {
        id: 'starter',
        label: 'Titular',
        pillClass: 'pill-cyan',
        targetMinutes: 28,
        usageRate: 0.27,
        starter: true,
        garbageTimeOnly: false,
        garbageThreshold: 18,
        provingCameo: false,
        momentsBonus: 1,
        warningText: null
      };
    } else if (statusScore < 83) {
      tier = {
        id: 'star',
        label: 'Estrela Titular',
        pillClass: 'pill-green',
        targetMinutes: 33,
        usageRate: 0.32,
        starter: true,
        garbageTimeOnly: false,
        garbageThreshold: 17,
        provingCameo: false,
        momentsBonus: 2,
        warningText: null
      };
    } else {
      tier = {
        id: 'franchise',
        label: 'Franchise Player',
        pillClass: 'pill-gold',
        targetMinutes: 36,
        usageRate: 0.37,
        starter: true,
        garbageTimeOnly: false,
        garbageThreshold: 16,
        provingCameo: false,
        momentsBonus: 3,
        warningText: null
      };
    }

    tier.statusScore = statusScore;
    tier.playerOvr = playerOvr;
    tier.teamRating = team.rating;
    tier.ovrGap = ovrGap;
    tier.formScore = formInfo.score;
    tier.formLabel = formInfo.label;
    tier.meritBreakthrough = hasMeritBreakthrough;
    return tier;
  };

  NSB.core.addNews = function (state, icon, text) {
    state.news.unshift({
      id: 'n-' + Date.now() + '-' + Math.floor(Math.random() * 999),
      round: (state.season ? state.season.round : 0) + 1,
      icon: icon,
      text: text
    });
    if (state.news.length > 20) {
      state.news = state.news.slice(0, 20);
    }
  };
})(window.NSB);
