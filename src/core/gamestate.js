(function (NSB) {
  'use strict';

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  NSB.core.clamp = clamp;

  var DEFAULT_SCHEDULE_RULES = {
    preset: 'compact',
    domesticLegs: 1,
    autoDoubleMaxTeams: 10,
    euroLegs: 1,
    playoffMode: 'compact',
    quickSimPolicy: 'regular_only'
  };

  function validString(val) {
    return typeof val === 'string' && val.trim() !== '';
  }

  function copyDefaultScheduleRules() {
    return {
      preset: DEFAULT_SCHEDULE_RULES.preset,
      domesticLegs: DEFAULT_SCHEDULE_RULES.domesticLegs,
      autoDoubleMaxTeams: DEFAULT_SCHEDULE_RULES.autoDoubleMaxTeams,
      euroLegs: DEFAULT_SCHEDULE_RULES.euroLegs,
      playoffMode: DEFAULT_SCHEDULE_RULES.playoffMode,
      quickSimPolicy: DEFAULT_SCHEDULE_RULES.quickSimPolicy
    };
  }

  function normalizeScheduleInt(val, fallback, min) {
    if (val === null || typeof val === 'undefined' || val === '' || typeof val === 'boolean') return fallback;
    var n = Number(val);
    if (!isFinite(n)) return fallback;
    n = Math.round(n);
    return n < min ? min : n;
  }

  function normalizeScheduleRules(raw, baseRules) {
    var base = baseRules && typeof baseRules === 'object' && !Array.isArray(baseRules)
      ? baseRules
      : copyDefaultScheduleRules();
    var out = {
      preset: validString(base.preset) ? base.preset.trim() : DEFAULT_SCHEDULE_RULES.preset,
      domesticLegs: normalizeScheduleInt(base.domesticLegs, DEFAULT_SCHEDULE_RULES.domesticLegs, 1),
      autoDoubleMaxTeams: normalizeScheduleInt(base.autoDoubleMaxTeams, DEFAULT_SCHEDULE_RULES.autoDoubleMaxTeams, 0),
      euroLegs: normalizeScheduleInt(base.euroLegs, DEFAULT_SCHEDULE_RULES.euroLegs, 1),
      playoffMode: validString(base.playoffMode) ? base.playoffMode.trim() : DEFAULT_SCHEDULE_RULES.playoffMode,
      quickSimPolicy: validString(base.quickSimPolicy) ? base.quickSimPolicy.trim() : DEFAULT_SCHEDULE_RULES.quickSimPolicy
    };
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      if (validString(raw.preset)) out.preset = raw.preset.trim();
      out.domesticLegs = normalizeScheduleInt(raw.domesticLegs, out.domesticLegs, 1);
      out.autoDoubleMaxTeams = normalizeScheduleInt(raw.autoDoubleMaxTeams, out.autoDoubleMaxTeams, 0);
      out.euroLegs = normalizeScheduleInt(raw.euroLegs, out.euroLegs, 1);
      if (validString(raw.playoffMode)) out.playoffMode = raw.playoffMode.trim();
      if (validString(raw.quickSimPolicy)) out.quickSimPolicy = raw.quickSimPolicy.trim();
    }
    return out;
  }

  function findSchedulePreset(presetId) {
    var presets = NSB.data && NSB.data.SCHEDULE_PRESETS;
    if (!presets) return null;
    var id = validString(presetId) ? presetId.trim() : 'compact';
    function search(list) {
      if (Array.isArray(list)) {
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          if (item && typeof item === 'object' &&
              (item.id === id || item.preset === id || item.key === id)) {
            return item;
          }
        }
        return null;
      }
      if (list && typeof list === 'object') {
        if (list[id] && typeof list[id] === 'object') return list[id];
        if (list.presets) return search(list.presets);
      }
      return null;
    }
    return search(presets);
  }

  NSB.core.getDefaultScheduleRules = function (presetId) {
    var id = validString(presetId) ? presetId.trim() : 'compact';
    var preset = findSchedulePreset(id);
    var resolvedId = id;
    if (!preset && id !== 'compact') {
      preset = findSchedulePreset('compact');
      resolvedId = 'compact';
    }
    if (!preset) return normalizeScheduleRules(null);
    var raw = {
      preset: validString(preset.preset)
        ? preset.preset
        : (validString(preset.id) ? preset.id : (validString(preset.key) ? preset.key : resolvedId))
    };
    ['domesticLegs', 'autoDoubleMaxTeams', 'euroLegs', 'playoffMode', 'quickSimPolicy'].forEach(function (key) {
      if (typeof preset[key] !== 'undefined') raw[key] = preset[key];
    });
    return normalizeScheduleRules(raw);
  };

  function eachClubEntry(list, fn) {
    if (Array.isArray(list)) {
      list.forEach(function (club) {
        if (club && typeof club === 'object') fn(club.id, club);
      });
    } else if (list && typeof list === 'object') {
      Object.keys(list).forEach(function (key) {
        var club = list[key];
        if (club && typeof club === 'object') fn(club.id || key, club);
      });
    }
  }

  NSB.core.buildDefaultClubDivisionMap = function () {
    var map = {};
    eachClubEntry(NSB.data && NSB.data.CLUBS, function (id, club) {
      if (!id) return;
      map[id] = club.initialDivisionId;
    });
    return map;
  };

  NSB.core.buildDefaultClubRatings = function () {
    var map = {};
    function addClubs(list) {
      eachClubEntry(list, function (id, club) {
        if (!id) return;
        map[id] = club.rating;
      });
    }
    addClubs(NSB.data && NSB.data.CLUBS);
    addClubs(NSB.data && NSB.data.GUEST_CLUBS);
    return map;
  };

  NSB.core.getScheduleRules = function (state) {
    var raw = state && state.settings && state.settings.scheduleRules;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NSB.core.getDefaultScheduleRules('compact');
    }
    var presetId = validString(raw.preset) ? raw.preset.trim() : 'compact';
    var base = NSB.core.getDefaultScheduleRules(presetId);
    return normalizeScheduleRules(raw, base);
  };

  NSB.core.isWorldSave = function (state) {
    return Boolean(state && (
      state.version >= 3 ||
      (state.player && typeof state.player.divisionId === 'string' &&
        NSB.data.getWorldDivision && Boolean(NSB.data.getWorldDivision(state.player.divisionId)))
    ));
  };

  NSB.core.getEffectiveClubRating = function (state, clubId) {
    var ratings = state && state.world && state.world.clubRatings;
    if (ratings && Object.prototype.hasOwnProperty.call(ratings, clubId)) {
      var val = ratings[clubId];
      if (typeof val === 'number' && isFinite(val)) return val;
    }
    var team = (NSB.data && typeof NSB.data.getTeamById === 'function')
      ? NSB.data.getTeamById(clubId)
      : null;
    return team ? team.rating : 0;
  };

  function findRawCountry(countryId) {
    var raw = NSB.data && NSB.data.COUNTRIES;
    var id = String(countryId);
    var out = null;
    function visit(entry, key) {
      if (out || !entry || typeof entry !== 'object') return;
      if (String(entry.id || key) === id) out = entry;
    }
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length && !out; i++) visit(raw[i], raw[i] && raw[i].id);
    } else if (raw && typeof raw === 'object') {
      var keys = Object.keys(raw);
      for (var j = 0; j < keys.length && !out; j++) visit(raw[keys[j]], keys[j]);
    }
    return out;
  }

  function resolvePlayableCountry(rawCountryId) {
    var requested = validString(rawCountryId) ? rawCountryId.trim() : 'prt';
    var countries = [];
    if (NSB.data && typeof NSB.data.getCountries === 'function') {
      countries = NSB.data.getCountries(true) || [];
    }
    var match = null;
    for (var i = 0; i < countries.length; i++) {
      if (countries[i] && String(countries[i].id) === requested) { match = countries[i]; break; }
    }
    if (!match) {
      for (var j = 0; j < countries.length; j++) {
        if (countries[j] && String(countries[j].id) === 'prt') { match = countries[j]; break; }
      }
    }
    if (!match) {
      var rawMatch = findRawCountry(requested);
      if (rawMatch && (typeof rawMatch.playable === 'undefined' || rawMatch.playable)) match = rawMatch;
    }
    if (!match) {
      var rawPrt = findRawCountry('prt');
      if (rawPrt && (typeof rawPrt.playable === 'undefined' || rawPrt.playable)) match = rawPrt;
    }
    if (!match && NSB.data && typeof NSB.data.getCountry === 'function') {
      match = NSB.data.getCountry('prt');
    }
    return match || null;
  }

  function isValidDivisionId(val) {
    if (typeof val === 'number') return isFinite(val);
    if (typeof val === 'string') return val.trim() !== '';
    return false;
  }

  function normalizeRatingValue(val) {
    if (typeof val === 'number') return isFinite(val) ? val : undefined;
    if (typeof val === 'string' && val.trim() !== '') {
      var n = Number(val);
      if (isFinite(n)) return n;
    }
    return undefined;
  }

  function sanitizeWorldValue(value, depth, seen) {
    if (typeof value === 'undefined') return undefined;
    if (value === null) return null;
    if (typeof value === 'number') return isFinite(value) ? value : undefined;
    if (typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value !== 'object') return undefined;
    if (depth > 20) return undefined;
    if (!seen) seen = [];
    if (seen.indexOf(value) !== -1) return undefined;
    seen.push(value);
    var result;
    if (Array.isArray(value)) {
      result = [];
      for (var i = 0; i < value.length; i++) {
        var cleanItem = sanitizeWorldValue(value[i], depth + 1, seen);
        if (typeof cleanItem !== 'undefined') result.push(cleanItem);
      }
    } else {
      result = {};
      Object.keys(value).forEach(function (key) {
        var cleanVal = sanitizeWorldValue(value[key], depth + 1, seen);
        if (typeof cleanVal !== 'undefined') result[key] = cleanVal;
      });
    }
    seen.pop();
    return result;
  }

  NSB.core.createCareerState = function (config) {
    config = config || {};
    var hasWorldCatalog = Boolean(NSB.data.CLUBS && NSB.data.CLUBS.length && NSB.data.WORLD_DIVISIONS && NSB.data.WORLD_DIVISIONS.length);
    var isLegacyTeamArg = Boolean(config && config.teamId && NSB.data.LEGACY_CLUB_MAP && Object.prototype.hasOwnProperty.call(NSB.data.LEGACY_CLUB_MAP, String(config.teamId)));
    var wantWorld = hasWorldCatalog && config && config.worldMode !== false && (
      config.worldMode === true ||
      Boolean(config.countryId) ||
      (config.divisionId && typeof config.divisionId === 'string') ||
      (config.teamId && !isLegacyTeamArg && NSB.data.getWorldClub && Boolean(NSB.data.getWorldClub(config.teamId)))
    );

    var pos = NSB.data.POSITIONS.find(function (p) { return p.id === config.position; }) || NSB.data.POSITIONS[0];
    var division;
    var starterTeam;
    var countryId;
    var nationality;
    var scheduleRules;

    if (wantWorld) {
      var country = resolvePlayableCountry(config.countryId);
      if (!country) {
        country = findRawCountry('prt') || { id: 'prt', tier3Id: 'prt-3' };
      } else if (!validString(country.tier3Id)) {
        var rawCountry = findRawCountry(country.id);
        if (rawCountry && validString(rawCountry.tier3Id)) country = rawCountry;
      }
      countryId = validString(country.id) ? String(country.id) : 'prt';
      nationality = config.nationality || countryId;

      division = (config.divisionId !== undefined && config.divisionId !== null && config.divisionId !== '')
        ? NSB.data.getWorldDivision(config.divisionId)
        : null;
      if (!division && validString(country.tier3Id)) {
        division = NSB.data.getWorldDivision(country.tier3Id);
      }
      if (!division && NSB.data.getWorldDivisions) {
        var countryDivisions = NSB.data.getWorldDivisions(countryId);
        division = countryDivisions.length ? countryDivisions[0] : null;
      }
      if (!division) {
        division = NSB.data.getWorldDivision('prt-3');
      }
      if (!division) {
        division = NSB.data.getDivision(3);
      }

      var divisionClubs = NSB.data.getWorldClubsByDivision ? NSB.data.getWorldClubsByDivision(division.id) : [];
      if (!Array.isArray(divisionClubs)) divisionClubs = [];
      starterTeam = divisionClubs.find(function (t) { return t && t.id === config.teamId; }) || divisionClubs[0];
      if (!starterTeam) {
        starterTeam = (division.teams && division.teams[0]) || { id: '', name: 'Equipa', rating: 50 };
      }

      var basePreset = config.schedulePreset || (config.scheduleRules && config.scheduleRules.preset) || 'compact';
      scheduleRules = normalizeScheduleRules(
        config.scheduleRules,
        NSB.core.getDefaultScheduleRules(basePreset)
      );
    } else {
      division = NSB.data.getDivision(3);
      starterTeam = division.teams.find(function (t) { return t.id === config.teamId; }) || division.teams[0];
      countryId = config.countryId || 'prt';
      nationality = config.nationality || config.countryId || 'prt';
      scheduleRules = NSB.core.getDefaultScheduleRules(config.schedulePreset || 'compact');
    }

    var state = {
      version: wantWorld ? 3 : 2,
      createdAt: Date.now(),
      player: {
        name: (config.name || 'Alex Silva').trim(),
        countryId: countryId,
        nationality: nationality,
        age: 18,
        number: (config.number !== undefined && config.number !== null && config.number !== '' && isFinite(Number(config.number))) ? Number(config.number) : 10,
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
        contract: wantWorld ? {
          seasonsLeft: 1,
          totalSeasons: 1,
          winBonus: division.winBonus,
          pointBonus: 0
        } : {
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
      season: wantWorld ? {
        number: 1,
        phase: 'regular',
        currentDay: 15,
        round: 0,
        leagues: {},
        fixtures: [],
        standings: [],
        topScorers: [],
        finished: false,
        cup: null,
        domesticCups: {},
        supercups: {},
        europe: null,
        intl: null,
        pendingSpecialMatch: null,
        calendar: null
      } : {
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
      settings: {
        namePackId: (NSB.data.namePacks && NSB.data.namePacks.getActivePackId) ? NSB.data.namePacks.getActivePackId() : 'safe-default',
        scheduleRules: scheduleRules
      },
      world: {
        clubDivisionMap: NSB.core.buildDefaultClubDivisionMap(),
        clubRatings: NSB.core.buildDefaultClubRatings(),
        euroQualifiers: { euroleague: [], eurocup: [], bcl: [], fec: [] },
        history: { championsBySeason: [], euroWinnersBySeason: [] }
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
          romance: false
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
    var worldMode = NSB.core.isWorldSave(state);

    if (!state.world || typeof state.world !== 'object' || Array.isArray(state.world)) {
      state.world = {};
    }

    var rawDivisionMap = state.world.clubDivisionMap;
    if (!rawDivisionMap || typeof rawDivisionMap !== 'object' || Array.isArray(rawDivisionMap)) {
      rawDivisionMap = {};
    }
    var clubDivisionMap = {};
    Object.keys(rawDivisionMap).forEach(function (clubId) {
      var value = rawDivisionMap[clubId];
      if (isValidDivisionId(value)) clubDivisionMap[clubId] = value;
    });
    var defaultDivisionMap = NSB.core.buildDefaultClubDivisionMap();
    Object.keys(defaultDivisionMap).forEach(function (clubId) {
      if (!Object.prototype.hasOwnProperty.call(clubDivisionMap, clubId)) {
        var value = defaultDivisionMap[clubId];
        if (isValidDivisionId(value)) clubDivisionMap[clubId] = value;
      }
    });
    state.world.clubDivisionMap = clubDivisionMap;

    var rawRatings = state.world.clubRatings;
    if (!rawRatings || typeof rawRatings !== 'object' || Array.isArray(rawRatings)) {
      rawRatings = {};
    }
    var clubRatings = {};
    Object.keys(rawRatings).forEach(function (clubId) {
      var normalizedRating = normalizeRatingValue(rawRatings[clubId]);
      if (typeof normalizedRating === 'number') clubRatings[clubId] = normalizedRating;
    });
    var defaultRatings = NSB.core.buildDefaultClubRatings();
    Object.keys(defaultRatings).forEach(function (clubId) {
      if (!Object.prototype.hasOwnProperty.call(clubRatings, clubId)) {
        var normalizedDefault = normalizeRatingValue(defaultRatings[clubId]);
        if (typeof normalizedDefault === 'number') clubRatings[clubId] = normalizedDefault;
      }
    });
    state.world.clubRatings = clubRatings;

    var rawEuroQualifiers = state.world.euroQualifiers;
    if (!rawEuroQualifiers || typeof rawEuroQualifiers !== 'object' || Array.isArray(rawEuroQualifiers)) {
      rawEuroQualifiers = {};
    } else {
      rawEuroQualifiers = sanitizeWorldValue(rawEuroQualifiers, 0, []);
      if (!rawEuroQualifiers || typeof rawEuroQualifiers !== 'object' || Array.isArray(rawEuroQualifiers)) {
        rawEuroQualifiers = {};
      }
    }
    ['euroleague', 'eurocup', 'bcl', 'fec'].forEach(function (comp) {
      if (!Array.isArray(rawEuroQualifiers[comp])) rawEuroQualifiers[comp] = [];
    });
    state.world.euroQualifiers = rawEuroQualifiers;

    var rawHistory = state.world.history;
    if (!rawHistory || typeof rawHistory !== 'object' || Array.isArray(rawHistory)) {
      rawHistory = {};
    } else {
      rawHistory = sanitizeWorldValue(rawHistory, 0, []);
      if (!rawHistory || typeof rawHistory !== 'object' || Array.isArray(rawHistory)) {
        rawHistory = {};
      }
    }
    if (!Array.isArray(rawHistory.championsBySeason)) rawHistory.championsBySeason = [];
    if (!Array.isArray(rawHistory.euroWinnersBySeason)) rawHistory.euroWinnersBySeason = [];
    state.world.history = rawHistory;

    var div;
    if (worldMode) {
      div = (NSB.data.getWorldDivision && NSB.data.getWorldDivision(p.divisionId)) || null;
      if (!div && NSB.data.getWorldDivision) div = NSB.data.getWorldDivision('prt-3');
      if (!div) div = NSB.data.getDivision(3);
      p.divisionId = div && div.id ? div.id : 'prt-3';
    } else {
      div = (NSB.data.hasDivision && NSB.data.hasDivision(p.divisionId))
        ? NSB.data.getDivision(p.divisionId)
        : NSB.data.getDivision(3);
      p.divisionId = div.id;
    }

    if (worldMode) {
      var worldClubs = (NSB.data.getWorldClubsByDivision && div && div.id)
        ? NSB.data.getWorldClubsByDivision(div.id, state.world.clubDivisionMap)
        : [];
      if (!Array.isArray(worldClubs)) worldClubs = [];
      if (!p.teamId || !worldClubs.some(function (t) { return t && t.id === p.teamId; })) {
        p.teamId = worldClubs.length ? worldClubs[0].id : p.teamId;
      }
      p.countryId = validString(div && div.countryId) ? div.countryId.trim() : 'prt';
      p.nationality = validString(p.nationality) ? p.nationality.trim() : p.countryId;
    } else {
      if (!p.teamId || !div.teams.some(function (t) { return t.id === p.teamId; })) {
        p.teamId = div.teams[0].id;
      }
      p.countryId = validString(p.countryId) ? p.countryId.trim() : 'prt';
      p.nationality = validString(p.nationality) ? p.nationality.trim() : (p.countryId || 'prt');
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
    if (worldMode) {
      p.contract.totalSeasons = Math.max(
        p.contract.seasonsLeft,
        Math.round(safeNum(p.contract.totalSeasons, p.contract.seasonsLeft))
      );
    }

    var basePos = NSB.data.POSITIONS.find(function (pos) { return pos.id === p.position; }) || NSB.data.POSITIONS[0];
    if (!p.skills || typeof p.skills !== 'object') {
      p.skills = Object.assign({}, basePos.baseSkills);
    }
    var validNum = function (v) {
      return v !== null && typeof v !== 'undefined' && v !== '' && typeof v !== 'boolean' && isFinite(Number(v));
    };
    if (!validNum(p.skills.speed)) {
      p.skills.speed = validNum(p.skills.physical) ? Number(p.skills.physical) : basePos.baseSkills.speed;
      delete p.skills.physical;
    }
    ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'].forEach(function (k) {
      p.skills[k] = clamp(Math.round(safeNum(p.skills[k], basePos.baseSkills[k])), 1, 99);
    });

    if (!p.skillXp || typeof p.skillXp !== 'object') {
      p.skillXp = { shooting2: 0, shooting3: 0, passing: 0, dribbling: 0, defense: 0, speed: 0 };
    }
    if (!validNum(p.skillXp.speed)) {
      p.skillXp.speed = validNum(p.skillXp.physical) ? Number(p.skillXp.physical) : 0;
      delete p.skillXp.physical;
    }
    ['shooting2', 'shooting3', 'passing', 'dribbling', 'defense', 'speed'].forEach(function (k) {
      p.skillXp[k] = Math.max(0, Math.round(safeNum(p.skillXp[k], 0)));
    });

    if (!p.skillLastUsed || typeof p.skillLastUsed !== 'object') {
      p.skillLastUsed = { shooting2: 0, shooting3: 0, passing: 0, dribbling: 0, defense: 0, speed: 0 };
    } else if (!validNum(p.skillLastUsed.speed)) {
      p.skillLastUsed.speed = validNum(p.skillLastUsed.physical) ? Number(p.skillLastUsed.physical) : 0;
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

    if (!state.settings || typeof state.settings !== 'object' || Array.isArray(state.settings)) {
      state.settings = {};
    }
    var currentNamePackId = validString(state.settings.namePackId) ? state.settings.namePackId.trim() : '';
    var resolvedNamePackId = currentNamePackId;
    var namePacks = NSB.data && NSB.data.namePacks;
    if (namePacks && typeof namePacks.getActivePackId === 'function') {
      var syncedPackId = namePacks.getActivePackId(state);
      if (validString(syncedPackId)) {
        resolvedNamePackId = syncedPackId.trim();
      } else if (!resolvedNamePackId) {
        var activePackId = namePacks.getActivePackId();
        if (validString(activePackId)) resolvedNamePackId = activePackId.trim();
      }
    }
    state.settings.namePackId = resolvedNamePackId || 'safe-default';
    state.settings.scheduleRules = NSB.core.getScheduleRules(state);

    if (!state.casinoStats || typeof state.casinoStats !== 'object') {
      state.casinoStats = { netProfit: 0, handsPlayed: 0 };
    }
    if (!Array.isArray(state.news)) state.news = [];
    if (!state.modules || typeof state.modules !== 'object') {
      state.modules = { enabled: { romance: false } };
    }
    if (!state.modules.enabled || typeof state.modules.enabled !== 'object') {
      state.modules.enabled = { romance: false };
    }
    if (typeof state.modules.enabled.romance === 'undefined') {
      state.modules.enabled.romance = false;
    }
    if (!Array.isArray(state.eventHistory)) {
      state.eventHistory = [];
    }

    if (worldMode) {
      if (!state.season || typeof state.season !== 'object' || Array.isArray(state.season)) {
        state.season = {};
      }
      state.season.number = Math.max(1, Math.round(safeNum(state.season.number, 1)));

      var hasWorldLeague = Boolean(
        state.season.leagues && typeof state.season.leagues === 'object' &&
        state.season.leagues[String(p.divisionId)] &&
        Array.isArray(state.season.leagues[String(p.divisionId)].fixtures) &&
        state.season.leagues[String(p.divisionId)].fixtures.length
      );
      if (!hasWorldLeague && NSB.systems.league && NSB.systems.league.initSeason) {
        NSB.systems.league.initSeason(state, p.divisionId);
      }

      if (!state.season || typeof state.season !== 'object' || Array.isArray(state.season)) {
        state.season = {};
      }
      state.season.number = Math.max(1, Math.round(safeNum(state.season.number, 1)));
      state.season.phase = validString(state.season.phase) ? state.season.phase.trim() : 'regular';
      state.season.currentDay = (state.season.currentDay === null ||
        typeof state.season.currentDay === 'undefined' ||
        !isFinite(Number(state.season.currentDay)))
        ? 15
        : Math.max(1, Math.round(Number(state.season.currentDay)));
      if (!state.season.domesticCups || typeof state.season.domesticCups !== 'object' || Array.isArray(state.season.domesticCups)) {
        state.season.domesticCups = {};
      }
      if (!state.season.supercups || typeof state.season.supercups !== 'object' || Array.isArray(state.season.supercups)) {
        state.season.supercups = {};
      }
      if (!state.season.leagues || typeof state.season.leagues !== 'object' || Array.isArray(state.season.leagues)) {
        state.season.leagues = {};
      }
      if (typeof state.season.pendingSpecialMatch === 'undefined') {
        state.season.pendingSpecialMatch = null;
      }

      if (NSB.systems.league && NSB.systems.league.ensureLeagues) {
        NSB.systems.league.ensureLeagues(state);
      } else if (!hasWorldLeague && NSB.systems.league && NSB.systems.league.initSeason) {
        NSB.systems.league.initSeason(state, p.divisionId);
      } else if (!Array.isArray(state.season.topScorers)) {
        state.season.topScorers = [];
      }
    } else {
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
    state.version = worldMode ? 3 : 2;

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
    var modDef = null;
    if (NSB.core._registeredModules) {
      for (var i = 0; i < NSB.core._registeredModules.length; i++) {
        if (NSB.core._registeredModules[i].id === moduleId) {
          modDef = NSB.core._registeredModules[i];
          break;
        }
      }
    }
    var defaultOn = (modDef && typeof modDef.defaultEnabled === 'boolean') ? modDef.defaultEnabled : (moduleId !== 'romance');
    if (!state || !state.modules || !state.modules.enabled) return defaultOn;
    if (typeof state.modules.enabled[moduleId] === 'undefined') return defaultOn;
    return Boolean(state.modules.enabled[moduleId]);
  };

  NSB.core.setModuleEnabled = function (state, moduleId, enabled) {
    if (!state) return;
    if (!state.modules) state.modules = { enabled: {} };
    if (!state.modules.enabled) state.modules.enabled = {};
    state.modules.enabled[moduleId] = Boolean(enabled);
    if (enabled && NSB.core._registeredModules) {
      for (var i = 0; i < NSB.core._registeredModules.length; i++) {
        var mod = NSB.core._registeredModules[i];
        if (mod && mod.id === moduleId && typeof mod.onMigrate === 'function') {
          try {
            mod.onMigrate(state);
          } catch (err) {
            console.error('Module enable migrate error (' + mod.id + '):', err);
          }
        }
      }
    }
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
    var teamChem = (p.relations && typeof p.relations.team === 'number' && isFinite(p.relations.team)) ? p.relations.team : 50;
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
    var teamRating = (team && typeof team.rating === 'number' && isFinite(team.rating)) ? team.rating : 65;
    var lookupId = team && team.id ? team.id : p.teamId;
    if (lookupId && state && state.world && state.world.clubRatings &&
        Object.prototype.hasOwnProperty.call(state.world.clubRatings, lookupId)) {
      var effClubRating = NSB.core.getEffectiveClubRating(state, lookupId);
      if (typeof effClubRating === 'number' && isFinite(effClubRating) && effClubRating > 0) {
        teamRating = effClubRating;
      }
    }
    var playerOvr = NSB.core.getPlayerOvr(state);
    var ovrGap = playerOvr - teamRating;
    var coach = (p.relations && typeof p.relations.coach === 'number' && isFinite(p.relations.coach)) ? p.relations.coach : 44;
    var fans = (p.relations && typeof p.relations.fans === 'number' && isFinite(p.relations.fans)) ? p.relations.fans : 22;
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
          ? 'Abaixo do nível do plantel (OVR ' + playerOvr + ' vs ' + teamRating + '), mas tens uma janela de ~5-6 min para impressionar o mister!'
          : (severeDnp
            ? 'Nível abaixo do plantel (OVR ' + playerOvr + ' vs ' + teamRating + '). Só entras em Garbage Time (+24) — treina antes do jogo para ganhar uma oportunidade!'
            : 'Abaixo do nível da equipa (OVR ' + playerOvr + ' vs ' + teamRating + '). Aproveita os minutos curtos para subir na rotação!')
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
    tier.teamRating = teamRating;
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
