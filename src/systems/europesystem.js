(function (NSB) {
  'use strict';

  if (!NSB) return;
  NSB.systems = NSB.systems || {};
  NSB.data = NSB.data || {};

  // =========================================================================
  // Constants
  // =========================================================================
  var COMP_IDS = ['euroleague', 'eurocup', 'fiba_bcl', 'fiba_europe_cup'];
  var TOP_LEAGUE_IDS = ['esp', 'tur', 'ita', 'fra', 'ger', 'gre', 'adr', 'ltu'];
  var COUNTRY_ORDER = ['esp', 'tur', 'gre', 'ita', 'fra', 'ger', 'adr', 'ltu', 'prt'];
  var COMP_NAMES = {
    euroleague: 'Liga Continental Elite',
    eurocup: 'Taça Continental',
    fiba_bcl: 'Liga dos Campeões Europa',
    fiba_europe_cup: 'Taça Europa Clubes',
    fiba_windows: 'Janelas Internacionais',
    fiba_eurobasket: 'Campeonato da Europa',
    fiba_world_cup: 'Campeonato do Mundo',
    fiba_olympics: 'Jogos Olímpicos'
  };
  var COMP_SHORT = {
    euroleague: 'LCE',
    eurocup: 'TC',
    fiba_bcl: 'LCEU',
    fiba_europe_cup: 'TEC',
    fiba_windows: 'INT',
    fiba_eurobasket: 'EURO',
    fiba_world_cup: 'MUND',
    fiba_olympics: 'OLIM'
  };

  // 15 extra national teams (7 European + 8 World) -> 24 with the 9 playable nations
  var FIBA_EXTRA_TEAMS = [
    // European extra nations (7)
    { id: 'nt-lva', countryId: 'lva', name: 'Letónia', short: 'LVA', primary: '#9E1B32', secondary: '#FFFFFF', rating: 82, european: true },
    { id: 'nt-svn', countryId: 'svn', name: 'Eslovénia', short: 'SVN', primary: '#005DA4', secondary: '#FFFFFF', rating: 84, european: true },
    { id: 'nt-hrv', countryId: 'hrv', name: 'Croácia', short: 'HRV', primary: '#FF0000', secondary: '#FFFFFF', rating: 81, european: true },
    { id: 'nt-pol', countryId: 'pol', name: 'Polónia', short: 'POL', primary: '#DC143C', secondary: '#FFFFFF', rating: 79, european: true },
    { id: 'nt-fin', countryId: 'fin', name: 'Finlândia', short: 'FIN', primary: '#003580', secondary: '#FFFFFF', rating: 80, european: true },
    { id: 'nt-cze', countryId: 'cze', name: 'Chéquia', short: 'CZE', primary: '#11457E', secondary: '#D7141A', rating: 78, european: true },
    { id: 'nt-mne', countryId: 'mne', name: 'Montenegro', short: 'MNE', primary: '#C40308', secondary: '#FFD700', rating: 79, european: true },
    // World extra nations (8)
    { id: 'nt-usa', countryId: 'usa', name: 'Estados Unidos', short: 'USA', primary: '#1E3A8A', secondary: '#EF4444', rating: 92, european: false },
    { id: 'nt-can', countryId: 'can', name: 'Canadá', short: 'CAN', primary: '#D80621', secondary: '#FFFFFF', rating: 87, european: false },
    { id: 'nt-aus', countryId: 'aus', name: 'Austrália', short: 'AUS', primary: '#00843D', secondary: '#FFCD00', rating: 85, european: false },
    { id: 'nt-bra', countryId: 'bra', name: 'Brasil', short: 'BRA', primary: '#009C3B', secondary: '#FFDF00', rating: 82, european: false },
    { id: 'nt-arg', countryId: 'arg', name: 'Argentina', short: 'ARG', primary: '#75AADB', secondary: '#FFFFFF', rating: 83, european: false },
    { id: 'nt-pri', countryId: 'pri', name: 'Porto Rico', short: 'PUR', primary: '#0050A4', secondary: '#EF3340', rating: 80, european: false },
    { id: 'nt-jpn', countryId: 'jpn', name: 'Japão', short: 'JPN', primary: '#BC002D', secondary: '#FFFFFF', rating: 78, european: false },
    { id: 'nt-ssd', countryId: 'ssd', name: 'Sudão do Sul', short: 'SSD', primary: '#078930', secondary: '#FCDD09', rating: 78, european: false }
  ];

  var SUMMER_DEFS = {
    fiba_eurobasket: { compName: 'Campeonato da Europa', shortName: 'EURO', label: 'FIBA EuroBasket', teamCount: 16, groupCount: 4, scope: 'europe' },
    fiba_world_cup: { compName: 'Campeonato do Mundo', shortName: 'MUND', label: 'FIBA Basketball World Cup', teamCount: 16, groupCount: 4, scope: 'world' },
    fiba_olympics: { compName: 'Jogos Olímpicos', shortName: 'OLIM', label: 'Olympic Basketball', teamCount: 12, groupCount: 3, scope: 'world' }
  };

  // =========================================================================
  // Small utilities (ES5, deterministic, JSON-safe)
  // =========================================================================
  function isFiniteNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function toNum(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : fallback;
  }

  function toInt(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.floor(n);
  }

  function strOr(v, fallback) {
    if (v === null || typeof v === 'undefined') return fallback;
    return String(v);
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function hashString(str) {
    var s = String(str === null || typeof str === 'undefined' ? '' : str);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : ((h * 16777619) >>> 0);
      h = h >>> 0;
    }
    return h >>> 0;
  }

  // Keep a simple 32-bit arithmetic fallback without Math.imul dependency issues

  function makeRng(seed) {
    var a = (seed >>> 0) || 0x9E3779B9;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : (((t ^ (t >>> 15)) * (t | 1)) >>> 0);
      t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : (((t ^ (t >>> 7)) * (t | 61)) >>> 0))) >>> 0;
      return (((t ^ (t >>> 14)) >>> 0) / 4294967296);
    };
  }

  function seededShuffle(arr, seed) {
    var out = arr ? arr.slice() : [];
    var rng = makeRng(seed >>> 0);
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      if (j < 0) j = 0;
      if (j > i) j = i;
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function uniqueStrings(list) {
    var out = [];
    var seen = {};
    if (!list || !list.length) return out;
    for (var i = 0; i < list.length; i++) {
      var raw = list[i];
      if (raw === null || typeof raw === 'undefined' || raw === '') continue;
      var id = String(raw);
      if (!seen['$' + id]) {
        seen['$' + id] = true;
        out.push(id);
      }
    }
    return out;
  }

  function seedFor(state, tag) {
    var sn = getSeasonNumber(state);
    return (hashString('nsb-europe:' + sn + ':' + String(tag || '')) >>> 0) || 1;
  }

  // =========================================================================
  // State / data helpers
  // =========================================================================
  function ensureState(state) {
    if (!state || typeof state !== 'object') return state;
    if (!state.season || typeof state.season !== 'object') state.season = {};
    if (!state.player || typeof state.player !== 'object') state.player = {};
    if (!state.world || typeof state.world !== 'object') state.world = {};
    if (!state.world.history || typeof state.world.history !== 'object') state.world.history = {};
    if (!Array.isArray(state.world.history.championsBySeason)) state.world.history.championsBySeason = [];
    if (!Array.isArray(state.world.history.euroWinnersBySeason)) state.world.history.euroWinnersBySeason = [];
    if (!state.world.clubDivisionMap || typeof state.world.clubDivisionMap !== 'object') state.world.clubDivisionMap = {};
    if (!state.world.clubRatings || typeof state.world.clubRatings !== 'object') state.world.clubRatings = {};
    if (state.season.number === null || typeof state.season.number === 'undefined') state.season.number = 1;
    return state;
  }

  function getSeasonNumber(state) {
    var n = state && state.season ? Number(state.season.number) : 1;
    return isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  }

  function getRules(state) {
    var r = null;
    try {
      if (NSB.core && typeof NSB.core.getScheduleRules === 'function') {
        r = NSB.core.getScheduleRules(state);
      }
    } catch (e) {
      r = null;
    }
    if (!r || typeof r !== 'object') {
      r = { preset: 'compact', domesticLegs: 1, euroLegs: 1, playoffMode: 'compact' };
    }
    return r;
  }

  function isCompactRules(rules) {
    if (!rules || typeof rules !== 'object') return true;
    var mode = rules.playoffMode;
    if (mode === 'real' || mode === 'full') return false;
    return true;
  }

  function getEuroLegs(rules) {
    var l = rules ? Number(rules.euroLegs) : 1;
    return (isFinite(l) && l >= 2) ? 2 : 1;
  }

  function compNameFor(compId) {
    try {
      if (NSB.data && typeof NSB.data.getCompetition === 'function') {
        var c = NSB.data.getCompetition(compId);
        if (c && c.name) return String(c.name);
      }
    } catch (e) { /* ignore */ }
    return COMP_NAMES[compId] || String(compId || '');
  }

  function compShortFor(compId) {
    try {
      if (NSB.data && typeof NSB.data.getCompetition === 'function') {
        var c = NSB.data.getCompetition(compId);
        if (c && c.shortName) return String(c.shortName);
      }
    } catch (e) { /* ignore */ }
    return COMP_SHORT[compId] || '';
  }

  // =========================================================================
  // FIBA National Teams registry
  // =========================================================================
  var _fibaTeamsCache = null;
  var _fibaTeamById = {};
  var _fibaTeamByLookup = {};
  var _origGetTeamById = null;
  var _origGetTeamByIdPatched = false;

  function ensureFibaTeams() {
    if (_fibaTeamsCache && NSB.data && Array.isArray(NSB.data.FIBA_TEAMS) && NSB.data.FIBA_TEAMS.length >= _fibaTeamsCache.length) {
      return _fibaTeamsCache;
    }
    var teams = [];
    var byId = {};
    var byLookup = {};
    var countries = (NSB.data && Array.isArray(NSB.data.COUNTRIES)) ? NSB.data.COUNTRIES : [];
    var i, c, nt;
    for (i = 0; i < countries.length; i++) {
      c = countries[i];
      if (!c || !c.playable || !c.nationalTeam) continue;
      nt = c.nationalTeam;
      var id = strOr(nt.id, 'nt-' + c.id);
      var team = {
        id: id,
        countryId: String(c.id),
        name: strOr(nt.name, c.name || id),
        short: strOr(nt.short, c.short || ''),
        primary: strOr(nt.primary, '#1D4ED8'),
        secondary: strOr(nt.secondary, '#FFFFFF'),
        rating: toNum(nt.rating, 75),
        european: true,
        playable: true
      };
      if (!byId[id]) {
        teams.push(team);
        byId[id] = team;
      }
    }
    for (i = 0; i < FIBA_EXTRA_TEAMS.length; i++) {
      var raw = FIBA_EXTRA_TEAMS[i];
      if (!raw || !raw.id || byId[raw.id]) continue;
      var ex = {
        id: raw.id,
        countryId: raw.countryId,
        name: raw.name,
        short: raw.short,
        primary: raw.primary,
        secondary: raw.secondary,
        rating: raw.rating,
        european: raw.european === true
      };
      teams.push(ex);
      byId[ex.id] = ex;
    }
    for (i = 0; i < teams.length; i++) {
      var t = teams[i];
      byLookup[String(t.id).toLowerCase()] = t;
      byLookup[String(t.countryId).toLowerCase()] = t;
      if (t.short) byLookup[String(t.short).toLowerCase()] = t;
    }
    // Common aliases
    byLookup['srb'] = byLookup['nt-adr'] || null;
    byLookup['srbia'] = byLookup['nt-adr'] || null;
    byLookup['serbia'] = byLookup['nt-adr'] || null;
    byLookup['south sudan'] = byLookup['nt-ssd'] || null;
    byLookup['usa'] = byLookup['nt-usa'] || null;
    byLookup['united states'] = byLookup['nt-usa'] || null;
    byLookup['puerto rico'] = byLookup['nt-pri'] || null;
    byLookup['czech republic'] = byLookup['nt-cze'] || null;
    byLookup['czechia'] = byLookup['nt-cze'] || null;

    _fibaTeamsCache = teams;
    _fibaTeamById = byId;
    _fibaTeamByLookup = byLookup;

    // Register into NSB.data.FIBA_TEAMS (preserve unrelated existing entries)
    var existing = (NSB.data && Array.isArray(NSB.data.FIBA_TEAMS)) ? NSB.data.FIBA_TEAMS.slice() : [];
    var merged = [];
    var seen = {};
    for (i = 0; i < teams.length; i++) {
      merged.push(teams[i]);
      seen['$' + teams[i].id] = true;
    }
    for (i = 0; i < existing.length; i++) {
      var et = existing[i];
      if (!et || !et.id) continue;
      if (!seen['$' + et.id]) {
        merged.push(et);
        seen['$' + et.id] = true;
      }
    }
    NSB.data.FIBA_TEAMS = merged;
    return _fibaTeamsCache;
  }

  function findFibaTeamByIdExact(teamId) {
    ensureFibaTeams();
    if (teamId === null || typeof teamId === 'undefined' || teamId === '') return null;
    var key = String(teamId);
    if (_fibaTeamById[key]) return _fibaTeamById[key];
    var lower = key.toLowerCase();
    if (_fibaTeamById[lower]) return _fibaTeamById[lower];
    return null;
  }

  function lookupNationalTeamRaw(teamId) {
    ensureFibaTeams();
    if (teamId === null || typeof teamId === 'undefined' || teamId === '') return null;
    var key = String(teamId).trim();
    if (!key) return null;
    var exact = findFibaTeamByIdExact(key);
    if (exact) return exact;
    var lower = key.toLowerCase();
    if (_fibaTeamByLookup[lower]) return _fibaTeamByLookup[lower];
    if (lower.indexOf('nt-') !== 0) {
      var pref = 'nt-' + lower;
      if (_fibaTeamById[pref]) return _fibaTeamById[pref];
      if (_fibaTeamByLookup[pref]) return _fibaTeamByLookup[pref];
    }
    return null;
  }

  function getNationalTeam(teamId) {
    ensureFibaTeams();
    if (teamId === null || typeof teamId === 'undefined' || teamId === '') return null;
    var t = lookupNationalTeamRaw(teamId);
    if (t) return t;
    try {
      var via = null;
      if (_origGetTeamById) via = _origGetTeamById.call(NSB.data, teamId);
      else if (NSB.data && typeof NSB.data.getTeamById === 'function') via = NSB.data.getTeamById(teamId);
      if (via && via.id !== null && typeof via.id !== 'undefined') {
        var vid = String(via.id);
        if (vid === String(teamId) || vid.indexOf('nt-') === 0) return via;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function getPlayerNationalTeam(state) {
    ensureFibaTeams();
    var p = state && state.player ? state.player : {};
    var code = p.nationality || p.countryId || 'prt';
    var t = lookupNationalTeamRaw(code);
    if (t) return t;
    t = lookupNationalTeamRaw(p.countryId);
    if (t) return t;
    return lookupNationalTeamRaw('prt');
  }

  function getAllNationalTeams() {
    ensureFibaTeams();
    return _fibaTeamsCache.slice();
  }

  function patchGetTeamById() {
    if (!NSB.data || typeof NSB.data.getTeamById !== 'function') return;
    if (NSB.data.getTeamById.__nsbEuropePatched) return;
    _origGetTeamById = NSB.data.getTeamById;
    var orig = _origGetTeamById;
    var patched = function (id) {
      var res = null;
      try {
        res = orig.apply(this, arguments);
      } catch (e) {
        res = null;
      }
      if (res && typeof res === 'object' && res.id !== null && typeof res.id !== 'undefined' && String(res.id) === String(id)) {
        return res;
      }
      var exact = null;
      try {
        exact = findFibaTeamByIdExact(id);
      } catch (e2) {
        exact = null;
      }
      if (exact) return exact;
      return res;
    };
    patched.__nsbEuropePatched = true;
    NSB.data.getTeamById = patched;
    _origGetTeamByIdPatched = true;
  }

  // =========================================================================
  // Club pool + history ranking + continental qualification allocator
  // =========================================================================
  function getClubRating(state, clubId, clubObj) {
    try {
      if (NSB.core && typeof NSB.core.getEffectiveClubRating === 'function') {
        var r = NSB.core.getEffectiveClubRating(state, clubId);
        if (isFiniteNum(r)) return r;
      }
    } catch (e) { /* ignore */ }
    if (state && state.world && state.world.clubRatings) {
      var cr = state.world.clubRatings[clubId];
      if (isFiniteNum(cr)) return cr;
    }
    if (clubObj && isFiniteNum(clubObj.rating)) return clubObj.rating;
    return 70;
  }

  function getTeamRating(state, teamId) {
    var id = strOr(teamId, '');
    var nt = findFibaTeamByIdExact(id);
    if (nt && isFiniteNum(nt.rating)) return nt.rating;
    try {
      if (NSB.core && typeof NSB.core.getEffectiveClubRating === 'function') {
        var r = NSB.core.getEffectiveClubRating(state, id);
        if (isFiniteNum(r)) return r;
      }
    } catch (e) { /* ignore */ }
    try {
      var club = NSB.data && typeof NSB.data.getWorldClub === 'function' ? NSB.data.getWorldClub(id) : null;
      if (club && isFiniteNum(club.rating)) return club.rating;
    } catch (e2) { /* ignore */ }
    return 75;
  }

  function normalizeTeamId(val) {
    if (val === null || typeof val === 'undefined') return null;
    if (typeof val === 'string') return val ? val : null;
    if (typeof val === 'number') return String(val);
    if (typeof val === 'object') {
      if (val.id !== null && typeof val.id !== 'undefined') return String(val.id);
      if (val.teamId !== null && typeof val.teamId !== 'undefined') return String(val.teamId);
      if (val.championId !== null && typeof val.championId !== 'undefined') return String(val.championId);
      if (val.clubId !== null && typeof val.clubId !== 'undefined') return String(val.clubId);
      if (val.winnerId !== null && typeof val.winnerId !== 'undefined') return String(val.winnerId);
      if (val.champion !== null && typeof val.champion !== 'undefined') {
        if (typeof val.champion === 'string') return val.champion;
        return normalizeTeamId(val.champion);
      }
    }
    return null;
  }

  function collectClubPool(state) {
    var map = state && state.world && state.world.clubDivisionMap ? state.world.clubDivisionMap : null;
    var countries = (NSB.data && Array.isArray(NSB.data.COUNTRIES)) ? NSB.data.COUNTRIES : [];
    var pool = [];
    var seen = {};
    var i, j;

    function pushClub(club, countryId, guest) {
      if (!club || club.id === null || typeof club.id === 'undefined' || club.id === '') return;
      var id = String(club.id);
      if (seen['$' + id]) return;
      seen['$' + id] = true;
      var cid = String(countryId || club.countryId || 'roe');
      pool.push({
        id: id,
        club: club,
        countryId: cid,
        guest: !!guest || cid === 'roe',
        rating: getClubRating(state, id, club),
        licensed: club.euroLicense === true,
        rankInCountry: 0,
        countryOrder: 99
      });
    }

    var foundWorld = 0;
    for (i = 0; i < countries.length; i++) {
      var c = countries[i];
      if (!c || !c.tier1Id) continue;
      var clubs = [];
      if (NSB.data && typeof NSB.data.getWorldClubsByDivision === 'function') {
        try {
          clubs = NSB.data.getWorldClubsByDivision(c.tier1Id, map) || [];
        } catch (e) {
          clubs = [];
        }
      }
      foundWorld += clubs.length;
      for (j = 0; j < clubs.length; j++) pushClub(clubs[j], c.id, false);
    }
    if (!foundWorld && NSB.data && Array.isArray(NSB.data.CLUBS)) {
      var tier1Set = {};
      var tier1Country = {};
      for (i = 0; i < countries.length; i++) {
        if (countries[i] && countries[i].tier1Id) {
          tier1Set[String(countries[i].tier1Id)] = true;
          tier1Country[String(countries[i].tier1Id)] = countries[i].id;
        }
      }
      for (i = 0; i < NSB.data.CLUBS.length; i++) {
        var cl = NSB.data.CLUBS[i];
        if (!cl || !cl.id) continue;
        var assigned = (map && map[cl.id] !== null && typeof map[cl.id] !== 'undefined') ? map[cl.id] : cl.initialDivisionId;
        if (assigned && tier1Set[String(assigned)]) {
          pushClub(cl, tier1Country[String(assigned)], false);
        }
      }
    }

    var guests = [];
    if (NSB.data && typeof NSB.data.getGuestClubs === 'function') {
      try { guests = NSB.data.getGuestClubs() || []; } catch (e) { guests = []; }
    }
    if ((!guests || !guests.length) && NSB.data && Array.isArray(NSB.data.GUEST_CLUBS)) {
      guests = NSB.data.GUEST_CLUBS;
    }
    for (i = 0; i < guests.length; i++) {
      var g = guests[i];
      pushClub(g, g && g.countryId ? g.countryId : 'roe', true);
    }
    return pool;
  }

  function extractOrderFromStandings(raw) {
    var out = [];
    if (!raw) return out;
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      if (raw.standings) return extractOrderFromStandings(raw.standings);
      if (raw.table) return extractOrderFromStandings(raw.table);
      if (raw.rows) return extractOrderFromStandings(raw.rows);
      if (raw.teams && Array.isArray(raw.teams)) return extractOrderFromStandings(raw.teams);
    }
    if (Array.isArray(raw)) {
      var rows = [];
      for (var i = 0; i < raw.length; i++) {
        var item = raw[i];
        if (item === null || typeof item === 'undefined' || item === '') continue;
        if (typeof item === 'string' || typeof item === 'number') {
          rows.push({ id: String(item), pos: i });
        } else if (typeof item === 'object') {
          var id = normalizeTeamId(item);
          if (id) {
            var pos = toNum(item.pos, toNum(item.position, toNum(item.rank, i)));
            rows.push({ id: id, pos: pos, idx: i });
          }
        }
      }
      rows.sort(function (a, b) {
        if (a.pos !== b.pos) return a.pos - b.pos;
        return a.idx - b.idx;
      });
      return uniqueStrings(rows.map(function (r) { return r.id; }));
    }
    return out;
  }

  function getPriorSeasonRanking(state) {
    var out = { byDivision: {}, champions: {} };
    var seasonNum = getSeasonNumber(state);
    var prev = seasonNum - 1;
    if (prev < 1 || !state || !state.world || !state.world.history) return out;
    var history = state.world.history;
    var countries = (NSB.data && Array.isArray(NSB.data.COUNTRIES)) ? NSB.data.COUNTRIES : [];
    var tier1Ids = [];
    var i, k;
    for (i = 0; i < countries.length; i++) {
      if (countries[i] && countries[i].tier1Id) tier1Ids.push(String(countries[i].tier1Id));
    }
    if (!tier1Ids.length) return out;

    // Gather candidate season records from any history collection
    var entries = [];
    var histKeys = Object.keys(history);
    for (k = 0; k < histKeys.length; k++) {
      var key = histKeys[k];
      if (key === 'euroWinnersBySeason') continue;
      var val = history[key];
      if (Array.isArray(val)) {
        for (i = 0; i < val.length; i++) {
          var it = val[i];
          if (!it || typeof it !== 'object') continue;
          var sn = toNum(it.season, toNum(it.seasonNumber, toNum(it.number, NaN)));
          if (isFinite(sn) && sn === prev) entries.push(it);
        }
      } else if (val && typeof val === 'object') {
        var sn2 = toNum(val.season, toNum(val.seasonNumber, toNum(val.number, NaN)));
        if (isFinite(sn2) && sn2 === prev) {
          entries.push(val);
        } else {
          // Map keyed by season number or "season-1"
          for (var sk in val) {
            if (!hasOwn(val, sk)) continue;
            var skNum = toNum(String(sk).replace(/[^0-9]/g, ''), NaN);
            var sub = val[sk];
            if (isFinite(skNum) && skNum === prev && sub && typeof sub === 'object') {
              if (Array.isArray(sub)) {
                for (i = 0; i < sub.length; i++) if (sub[i] && typeof sub[i] === 'object') entries.push(sub[i]);
              } else {
                if (sub.season === null || typeof sub.season === 'undefined') sub.season = prev;
                entries.push(sub);
              }
            }
          }
        }
      }
    }

    var mapKeys = ['standingsByDivision', 'divisionStandings', 'tablesByDivision', 'tableByDivision', 'leagueStandings', 'tier1StandingsByDivision', 'worldTables', 'standings', 'tables', 'divisions', 'byDivision', 'leagues', 'competitions', 'champions', 'worldStandings', 'standingsByLeague', 'tier1Standings', 'data'];

    function trySeasonEntry(entry) {
      if (!entry || typeof entry !== 'object') return;
      // Single-division entry with explicit divisionId
      var entryDiv = entry.divisionId || entry.division || entry.leagueId || entry.tier1Id || null;
      if (entryDiv && tier1Ids.indexOf(String(entryDiv)) >= 0) {
        var didSingle = String(entryDiv);
        var champSingle = normalizeTeamId(entry.championId) || normalizeTeamId(entry.champion) || normalizeTeamId(entry.winnerId) || normalizeTeamId(entry.winner) || normalizeTeamId(entry.championTeamId) || normalizeTeamId(entry.teamId);
        if (champSingle && !out.champions[didSingle]) out.champions[didSingle] = champSingle;
        var singleOrder = extractOrderFromStandings(entry.standings || entry.table || entry.rows || entry.order || entry.teams);
        if (singleOrder.length && (!out.byDivision[didSingle] || singleOrder.length > out.byDivision[didSingle].length)) {
          out.byDivision[didSingle] = singleOrder;
        }
      }
      // Direct division keys on the season entry (e.g. entry['esp-1'])
      for (var dk = 0; dk < tier1Ids.length; dk++) {
        var dkid = tier1Ids[dk];
        if (!hasOwn(entry, dkid)) continue;
        var dnode = entry[dkid];
        if (typeof dnode === 'string' || typeof dnode === 'number') {
          if (!out.champions[dkid]) out.champions[dkid] = String(dnode);
          if (!out.byDivision[dkid] || out.byDivision[dkid].length < 1) out.byDivision[dkid] = [String(dnode)];
        } else if (dnode && typeof dnode === 'object') {
          var dch = normalizeTeamId(dnode.championId) || normalizeTeamId(dnode.champion) || normalizeTeamId(dnode.winnerId) || normalizeTeamId(dnode.winner) || normalizeTeamId(dnode.first);
          if (dch && !out.champions[dkid]) out.champions[dkid] = dch;
          var dord = extractOrderFromStandings(dnode);
          if (dord.length && (!out.byDivision[dkid] || dord.length > out.byDivision[dkid].length)) out.byDivision[dkid] = dord;
        }
      }
      // Maps keyed by division id
      for (var m = 0; m < mapKeys.length; m++) {
        var mapObj = entry[mapKeys[m]];
        if (!mapObj || typeof mapObj !== 'object') continue;
        if (Array.isArray(mapObj)) continue;
        for (var d = 0; d < tier1Ids.length; d++) {
          var divId = tier1Ids[d];
          if (!hasOwn(mapObj, divId)) continue;
          var node = mapObj[divId];
          if (!node) continue;
          // Champion in node
          if (typeof node === 'string' || typeof node === 'number') {
            if (!out.byDivision[divId]) out.byDivision[divId] = [String(node)];
            if (!out.champions[divId]) out.champions[divId] = String(node);
          } else if (typeof node === 'object') {
            var ch = normalizeTeamId(node.championId) || normalizeTeamId(node.champion) || normalizeTeamId(node.winnerId) || normalizeTeamId(node.winner) || normalizeTeamId(node.first);
            if (ch && !out.champions[divId]) out.champions[divId] = ch;
            var ord = extractOrderFromStandings(node);
            if (ord.length && (!out.byDivision[divId] || ord.length > out.byDivision[divId].length)) {
              out.byDivision[divId] = ord;
            }
          }
        }
      }
      // World v3 championsBySeason format: entry.countries[countryId] = { championId, cupWinnerId, supercupWinnerId }
      if (entry.countries && typeof entry.countries === 'object' && !Array.isArray(entry.countries)) {
        for (var pci = 0; pci < countries.length; pci++) {
          var pc = countries[pci];
          if (!pc || !pc.id || !pc.tier1Id) continue;
          var pcid = String(pc.id);
          if (!hasOwn(entry.countries, pcid)) continue;
          var crec = entry.countries[pcid];
          if (!crec || typeof crec !== 'object') continue;
          var pt1 = String(pc.tier1Id);
          var pch = normalizeTeamId(crec.championId) || normalizeTeamId(crec.champion) || normalizeTeamId(crec.winnerId);
          if (pch && !out.champions[pt1]) out.champions[pt1] = pch;
          var pcup = normalizeTeamId(crec.cupWinnerId) || normalizeTeamId(crec.cupWinner);
          var pList = [];
          if (pch) pList.push(pch);
          if (pcup && (!pch || String(pcup) !== String(pch))) pList.push(pcup);
          if (pList.length && (!out.byDivision[pt1] || pList.length > out.byDivision[pt1].length)) {
            out.byDivision[pt1] = pList;
          }
        }
      }
      // Champion maps
      var champKeys = ['champions', 'championByDivision', 'winners', 'divisionChampions', 'championIds'];
      for (var ck = 0; ck < champKeys.length; ck++) {
        var cmap = entry[champKeys[ck]];
        if (!cmap || typeof cmap !== 'object' || Array.isArray(cmap)) continue;
        for (var cdi = 0; cdi < tier1Ids.length; cdi++) {
          var cdiv = tier1Ids[cdi];
          if (hasOwn(cmap, cdiv)) {
            var cid = normalizeTeamId(cmap[cdiv]);
            if (cid && !out.champions[cdiv]) out.champions[cdiv] = cid;
          }
        }
      }
    }

    for (i = 0; i < entries.length; i++) trySeasonEntry(entries[i]);
    return out;
  }

  function getPriorEuroWinnerEntry(state) {
    var seasonNum = getSeasonNumber(state);
    var prev = seasonNum - 1;
    if (prev < 1) return null;
    var list = state && state.world && state.world.history ? state.world.history.euroWinnersBySeason : null;
    if (!Array.isArray(list) || !list.length) return null;
    var fallback = null;
    for (var i = list.length - 1; i >= 0; i--) {
      var e = list[i];
      if (!e || typeof e !== 'object') continue;
      var es = toNum(e.season, NaN);
      if (isFinite(es) && es === prev) return e;
      if (!isFinite(es) && fallback === null) fallback = e;
    }
    return fallback;
  }

  function getCountryRankedClubs(state, country, poolEntries, prior) {
    var divId = country && country.tier1Id ? String(country.tier1Id) : '';
    var order = prior && prior.byDivision ? prior.byDivision[divId] : null;
    var champ = prior && prior.champions ? prior.champions[divId] : null;
    var orderIdx = {};
    if (order && order.length) {
      for (var i = 0; i < order.length; i++) {
        var key = '$' + String(order[i]);
        if (!hasOwn(orderIdx, key)) orderIdx[key] = i;
      }
    }
    var arr = poolEntries ? poolEntries.slice() : [];
    arr.sort(function (a, b) {
      var ac = (champ && String(a.id) === String(champ)) ? 0 : 1;
      var bc = (champ && String(b.id) === String(champ)) ? 0 : 1;
      if (ac !== bc) return ac - bc;
      var ai = hasOwn(orderIdx, '$' + a.id) ? orderIdx['$' + a.id] : Infinity;
      var bi = hasOwn(orderIdx, '$' + b.id) ? orderIdx['$' + b.id] : Infinity;
      if (ai !== bi) {
        if (ai === Infinity) return 1;
        if (bi === Infinity) return -1;
        return ai - bi;
      }
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    return arr;
  }

  function compareInfoByRating(a, b) {
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (a.rankInCountry !== b.rankInCountry) return a.rankInCountry - b.rankInCountry;
    if (a.countryOrder !== b.countryOrder) return a.countryOrder - b.countryOrder;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  }

  function fillBalanced(list, addFn, keys, availMap, countMap, target, maxPerKey, infoById) {
    var guard = 0;
    while (list.length < target && guard++ < 800) {
      var bestKey = null;
      var bestId = null;
      var bestRating = -Infinity;
      var bestRank = Infinity;
      for (var ki = 0; ki < keys.length; ki++) {
        var k = keys[ki];
        if ((countMap[k] || 0) >= maxPerKey) continue;
        var avail = availMap[k];
        if (!avail) continue;
        if (!avail.length) continue;
        var id = String(avail[0]);
        var info = infoById[id];
        var rt = info ? info.rating : 0;
        var rk = info ? info.rankInCountry : 999;
        if (!bestId || rt > bestRating || (rt === bestRating && (rk < bestRank || (rk === bestRank && id < bestId)))) {
          bestKey = k;
          bestId = id;
          bestRating = rt;
          bestRank = rk;
        }
      }
      if (!bestId) break;
      availMap[bestKey].shift();
      if (addFn(bestId)) {
        countMap[bestKey] = (countMap[bestKey] || 0) + 1;
      } else {
        // if already used, just skip and continue
      }
    }
  }

  function allocateEuropeanSpots(state) {
    ensureState(state);
    var pool = collectClubPool(state);
    var infoById = {};
    var i, j, k;
    for (i = 0; i < pool.length; i++) infoById[pool[i].id] = pool[i];

    var prior = getPriorSeasonRanking(state);
    var countries = (NSB.data && Array.isArray(NSB.data.COUNTRIES)) ? NSB.data.COUNTRIES : [];
    var orderedByCountry = {};
    for (i = 0; i < countries.length; i++) {
      var c = countries[i];
      if (!c || !c.tier1Id) continue;
      var entries = [];
      for (j = 0; j < pool.length; j++) {
        if (!pool[j].guest && pool[j].countryId === String(c.id)) entries.push(pool[j]);
      }
      var ranked = getCountryRankedClubs(state, c, entries, prior);
      for (j = 0; j < ranked.length; j++) {
        ranked[j].rankInCountry = j;
        ranked[j].countryOrder = COUNTRY_ORDER.indexOf(String(c.id)) >= 0 ? COUNTRY_ORDER.indexOf(String(c.id)) : 50;
      }
      orderedByCountry[String(c.id)] = ranked;
    }
    var guests = [];
    for (i = 0; i < pool.length; i++) if (pool[i].guest) guests.push(pool[i]);
    guests.sort(compareInfoByRating);
    for (i = 0; i < guests.length; i++) {
      guests[i].rankInCountry = i;
      guests[i].countryOrder = 99;
    }
    orderedByCountry['roe'] = guests;

    var used = {};
    function isUsed(id) { return !!used['$' + String(id)]; }
    function take(id) {
      var sid = String(id);
      if (!infoById[sid] || used['$' + sid]) return false;
      used['$' + sid] = true;
      return true;
    }

    // ---------------------------------------------------------------------
    // 1) EuroLeague: exact 18
    // ---------------------------------------------------------------------
    var euroleague = [];
    function addEL(id) {
      var sid = String(id);
      if (!take(sid)) return false;
      euroleague.push(sid);
      return true;
    }
    var prevWin = getPriorEuroWinnerEntry(state);
    var cupChampId = prevWin ? normalizeTeamId(prevWin.eurocup) : null;
    if (cupChampId && infoById[cupChampId]) addEL(cupChampId);

    var licensed = [];
    for (i = 0; i < pool.length; i++) if (pool[i].licensed) licensed.push(pool[i]);
    licensed.sort(compareInfoByRating);
    for (i = 0; i < licensed.length && euroleague.length < 18; i++) addEL(licensed[i].id);

    if (euroleague.length < 18) {
      var champs = [];
      for (i = 0; i < pool.length; i++) {
        if (!pool[i].guest && pool[i].rankInCountry === 0 && !isUsed(pool[i].id)) champs.push(pool[i]);
      }
      champs.sort(compareInfoByRating);
      for (i = 0; i < champs.length && euroleague.length < 18; i++) addEL(champs[i].id);
    }
    if (euroleague.length < 18) {
      var remAll = pool.filter(function (p) { return !isUsed(p.id); }).sort(compareInfoByRating);
      for (i = 0; i < remAll.length && euroleague.length < 18; i++) addEL(remAll[i].id);
    }

    // ---------------------------------------------------------------------
    // 2) EuroCup: exact 20 (top leagues + guests, balanced)
    // ---------------------------------------------------------------------
    var eurocup = [];
    function addEC(id) {
      var sid = String(id);
      if (!take(sid)) return false;
      eurocup.push(sid);
      return true;
    }
    var topKeys = TOP_LEAGUE_IDS.filter(function (cid) { return orderedByCountry[cid] && orderedByCountry[cid].length; });
    var ecKeys = topKeys.concat(['roe']);
    var ecAvail = {};
    var ecCount = {};
    for (i = 0; i < ecKeys.length; i++) {
      var ek = ecKeys[i];
      ecCount[ek] = 0;
      var src = orderedByCountry[ek] || [];
      var list = [];
      for (j = 0; j < src.length; j++) if (!isUsed(src[j].id)) list.push(src[j].id);
      ecAvail[ek] = list;
    }
    function takeBasePass(keys, availMap, countMap, addFn, passes) {
      for (var pass = 0; pass < passes; pass++) {
        for (var ki = 0; ki < keys.length; ki++) {
          var key = keys[ki];
          var arr = availMap[key];
          if (!arr) continue;
          while (arr.length && isUsed(arr[0])) arr.shift();
          if (!arr.length) continue;
          var id = arr.shift();
          if (addFn(id)) countMap[key] = (countMap[key] || 0) + 1;
        }
      }
    }
    takeBasePass(ecKeys, ecAvail, ecCount, addEC, 2);
    fillBalanced(eurocup, addEC, ecKeys, ecAvail, ecCount, 20, 3, infoById);
    fillBalanced(eurocup, addEC, ecKeys, ecAvail, ecCount, 20, 4, infoById);
    if (eurocup.length < 20) {
      // fallback: remaining pool sorted by rating (still no duplicates)
      var remEC = pool.filter(function (p) { return !isUsed(p.id); }).sort(compareInfoByRating);
      for (i = 0; i < remEC.length && eurocup.length < 20; i++) addEC(remEC[i].id);
    }

    // ---------------------------------------------------------------------
    // 3) FIBA BCL: exact 32 (Portugal #1 + best remaining all 9 + guests)
    // ---------------------------------------------------------------------
    var bcl = [];
    function addBCL(id) {
      var sid = String(id);
      if (!take(sid)) return false;
      bcl.push(sid);
      return true;
    }
    var prtRanked = orderedByCountry['prt'] || [];
    var prt1 = prtRanked.length ? prtRanked[0].id : null;
    var reservedFec = {};
    for (i = 1; i <= 3 && i < prtRanked.length; i++) reservedFec['$' + prtRanked[i].id] = true;
    if (prt1) addBCL(prt1);

    var allKeys = COUNTRY_ORDER.filter(function (cid) { return orderedByCountry[cid] && orderedByCountry[cid].length; }).concat(['roe']);
    var bclAvail = {};
    var bclCount = {};
    for (i = 0; i < allKeys.length; i++) {
      var bk = allKeys[i];
      bclCount[bk] = 0;
      var bsrc = orderedByCountry[bk] || [];
      var blist = [];
      for (j = 0; j < bsrc.length; j++) {
        var bid = bsrc[j].id;
        if (isUsed(bid)) continue;
        if (reservedFec['$' + bid]) continue;
        blist.push(bid);
      }
      bclAvail[bk] = blist;
    }
    takeBasePass(allKeys, bclAvail, bclCount, addBCL, 2);
    fillBalanced(bcl, addBCL, allKeys, bclAvail, bclCount, 32, 4, infoById);
    fillBalanced(bcl, addBCL, allKeys, bclAvail, bclCount, 32, 6, infoById);
    if (bcl.length < 32) {
      var remBCL = pool.filter(function (p) { return !isUsed(p.id); }).sort(compareInfoByRating);
      for (i = 0; i < remBCL.length && bcl.length < 32; i++) addBCL(remBCL[i].id);
    }

    // ---------------------------------------------------------------------
    // 4) FIBA Europe Cup: exact 32 (Portugal #2-#4 + next remaining all 9 + guests)
    // ---------------------------------------------------------------------
    var fec = [];
    function addFEC(id) {
      var sid = String(id);
      if (!take(sid)) return false;
      fec.push(sid);
      return true;
    }
    for (i = 1; i <= 3 && i < prtRanked.length; i++) {
      if (!isUsed(prtRanked[i].id)) addFEC(prtRanked[i].id);
    }
    var fecAvail = {};
    var fecCount = {};
    for (i = 0; i < allKeys.length; i++) {
      var fk = allKeys[i];
      fecCount[fk] = 0;
      var fsrc = orderedByCountry[fk] || [];
      var flist = [];
      for (j = 0; j < fsrc.length; j++) {
        if (isUsed(fsrc[j].id)) continue;
        flist.push(fsrc[j].id);
      }
      fecAvail[fk] = flist;
    }
    takeBasePass(allKeys, fecAvail, fecCount, addFEC, 2);
    fillBalanced(fec, addFEC, allKeys, fecAvail, fecCount, 32, 4, infoById);
    fillBalanced(fec, addFEC, allKeys, fecAvail, fecCount, 32, 6, infoById);
    if (fec.length < 32) {
      var remFEC = pool.filter(function (p) { return !isUsed(p.id); }).sort(compareInfoByRating);
      for (i = 0; i < remFEC.length && fec.length < 32; i++) addFEC(remFEC[i].id);
    }

    var qual = {
      euroleague: euroleague.slice(),
      eurocup: eurocup.slice(),
      bcl: bcl.slice(),
      fec: fec.slice()
    };
    state.world.euroQualifiers = qual;
    state.world.euroQualifiersSeason = getSeasonNumber(state);
    return qual;
  }

  function qualifiersLookValid(state, qual) {
    if (!qual || typeof qual !== 'object') return false;
    var keys = { euroleague: 18, eurocup: 20, bcl: 32, fec: 32 };
    var all = {};
    var total = 0;
    var pool = collectClubPool(state);
    var poolMap = {};
    for (var p = 0; p < pool.length; p++) poolMap['$' + pool[p].id] = true;
    for (var k in keys) {
      if (!hasOwn(keys, k)) continue;
      var arr = qual[k];
      if (!Array.isArray(arr) || arr.length !== keys[k]) return false;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === null || typeof arr[i] === 'undefined' || arr[i] === '') return false;
        var id = String(arr[i]);
        if (all['$' + id]) return false;
        if (!poolMap['$' + id]) return false;
        all['$' + id] = true;
        total++;
      }
    }
    return total === 102;
  }

  function ensureQualifiers(state) {
    ensureState(state);
    var sn = getSeasonNumber(state);
    var qual = state.world.euroQualifiers;
    var marker = state.world.euroQualifiersSeason;
    var hasMarker = marker !== null && typeof marker !== 'undefined' && isFinite(Number(marker));
    var needAlloc = !qualifiersLookValid(state, qual);
    if (!needAlloc) {
      if (hasMarker && Number(marker) !== sn) needAlloc = true;
      else if (!hasMarker && sn > 1) needAlloc = true;
    }
    if (needAlloc) {
      qual = allocateEuropeanSpots(state);
    } else if (!hasMarker) {
      state.world.euroQualifiersSeason = sn;
    }
    return state.world.euroQualifiers;
  }

  // =========================================================================
  // Scheduling helpers
  // =========================================================================
  var _eurocupDaysCache = {};

  function midweekSlotDays(start, end, count) {
    count = Math.max(1, toInt(count, 1));
    if (count === 1) return [toInt(start, 18)];
    var modA = ((start % 7) + 7) % 7;
    var modB = (modA + 2) % 7;
    var slots = [];
    for (var d = start; d <= end; d++) {
      var m = ((d % 7) + 7) % 7;
      if (m === modA || m === modB) slots.push(d);
    }
    if (slots.length < count) {
      var linear = [];
      for (var li = 0; li < count; li++) {
        linear.push(start + Math.round(li * (end - start) / (count - 1)));
      }
      return linear;
    }
    var out = [];
    var used = {};
    for (var i = 0; i < count; i++) {
      var idx = Math.round(i * (slots.length - 1) / (count - 1));
      var guard = 0;
      while (used[idx] && guard++ < 100) idx = (idx + 1) % slots.length;
      used[idx] = true;
      out.push(slots[idx]);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function eurocupRegularDays(totalRounds) {
    var key = String(totalRounds);
    if (!_eurocupDaysCache[key]) {
      _eurocupDaysCache[key] = midweekSlotDays(18, 190, totalRounds);
    }
    return _eurocupDaysCache[key];
  }

  function bclSchedule(legs, compact) {
    legs = legs >= 2 ? 2 : 1;
    var total = 3 * legs;
    var groupStart = 24;
    var groupStep = total <= 3 ? 22 : 13;
    var groupLast = groupStart + (total - 1) * groupStep;
    var playinBestOf = compact ? 1 : 3;
    var playinGap = 2;
    var playinBase = groupLast + 12;
    var playinEnd = playinBase + (playinBestOf - 1) * playinGap;
    var r16Start = playinEnd + 8;
    var r16Step = legs === 2 ? 10 : 16;
    var r16Last = r16Start + (total - 1) * r16Step;
    var qfBase = r16Last + 8;
    var qfGap = 3;
    var qfBestOf = 3;
    var qfEnd = qfBase + (qfBestOf - 1) * qfGap;
    var sfDay = qfEnd + 7;
    var finalDay = sfDay + 3;
    return {
      groupStart: groupStart, groupStep: groupStep, groupLast: groupLast,
      playinBase: playinBase, playinGap: playinGap, playinBestOf: playinBestOf, playinEnd: playinEnd,
      r16Start: r16Start, r16Step: r16Step, r16Last: r16Last,
      qfBase: qfBase, qfGap: qfGap, qfBestOf: qfBestOf, qfEnd: qfEnd,
      sfDay: sfDay, finalDay: finalDay
    };
  }

  function fecSchedule(legs, compact) {
    legs = legs >= 2 ? 2 : 1;
    var total = 3 * legs;
    var groupStart = 26;
    var groupStep = legs === 2 ? 11 : 16;
    var groupLast = groupStart + (total - 1) * groupStep;
    var r2Start = groupLast + 10;
    var r2Step = legs === 2 ? 10 : 16;
    var r2Last = r2Start + (total - 1) * r2Step;
    var koBestOf = compact ? 1 : 3;
    var koGap = 2;
    var qfBase = r2Last + 8;
    var qfEnd = qfBase + (koBestOf - 1) * koGap;
    var sfBase = qfEnd + 6;
    var sfEnd = sfBase + (koBestOf - 1) * koGap;
    var finalBase = sfEnd + 6;
    var finalEnd = finalBase + (koBestOf - 1) * koGap;
    return {
      groupStart: groupStart, groupStep: groupStep, groupLast: groupLast,
      r2Start: r2Start, r2Step: r2Step, r2Last: r2Last,
      koBestOf: koBestOf, koGap: koGap,
      qfBase: qfBase, qfEnd: qfEnd, sfBase: sfBase, sfEnd: sfEnd,
      finalBase: finalBase, finalEnd: finalEnd
    };
  }

  function eurocupStageInfo(stageId) {
    if (stageId === 'r16') return { baseDay: 196, gap: 1, bestOf: 1, endDay: 196 };
    if (stageId === 'qf') return { baseDay: 200, gap: 1, bestOf: 1, endDay: 200 };
    if (stageId === 'sf') return { baseDay: 206, gap: 2, bestOf: 3, endDay: 210 };
    if (stageId === 'final') return { baseDay: 216, gap: 2, bestOf: 3, endDay: 220 };
    return { baseDay: 200, gap: 1, bestOf: 1, endDay: 200 };
  }

  function getStageScheduleInfo(state, compId, comp, stage) {
    var rules = getRules(state);
    var compact = isCompactRules(rules);
    var legs = getCompLegsFromComp(comp);
    var id = stage && stage.id ? String(stage.id) : '';
    if (compId === 'eurocup') {
      return eurocupStageInfo(id);
    }
    if (compId === 'fiba_bcl') {
      var bs = bclSchedule(legs, compact);
      if (id === 'playin') return { baseDay: bs.playinBase, gap: bs.playinGap, bestOf: bs.playinBestOf, endDay: bs.playinEnd };
      if (id === 'qf') return { baseDay: bs.qfBase, gap: bs.qfGap, bestOf: bs.qfBestOf, endDay: bs.qfEnd };
      if (id === 'sf') return { baseDay: bs.sfDay, gap: 1, bestOf: 1, endDay: bs.sfDay };
      if (id === 'final') return { baseDay: bs.finalDay, gap: 1, bestOf: 1, endDay: bs.finalDay };
    }
    if (compId === 'fiba_europe_cup') {
      var fs = fecSchedule(legs, compact);
      if (id === 'qf') return { baseDay: fs.qfBase, gap: fs.koGap, bestOf: fs.koBestOf, endDay: fs.qfEnd };
      if (id === 'sf') return { baseDay: fs.sfBase, gap: fs.koGap, bestOf: fs.koBestOf, endDay: fs.sfEnd };
      if (id === 'final') return { baseDay: fs.finalBase, gap: fs.koGap, bestOf: fs.koBestOf, endDay: fs.finalEnd };
    }
    var fb = stage && stage.bestOf ? toInt(stage.bestOf, 1) : 1;
    return { baseDay: 200, gap: 2, bestOf: fb, endDay: 200 + (fb - 1) * 2 };
  }

  function getCompLegsFromComp(comp) {
    if (comp && comp.groups && comp.groups.length && comp.groups[0].legs) {
      return comp.groups[0].legs >= 2 ? 2 : 1;
    }
    if (comp && comp.round16Groups && comp.round16Groups.length && comp.round16Groups[0].legs) {
      return comp.round16Groups[0].legs >= 2 ? 2 : 1;
    }
    if (comp && comp.round2Groups && comp.round2Groups.length && comp.round2Groups[0].legs) {
      return comp.round2Groups[0].legs >= 2 ? 2 : 1;
    }
    return 1;
  }

  function getGroupRoundDay(state, compId, comp, group, round, stage) {
    var legs = group && group.legs >= 2 ? 2 : 1;
    var total = group && group.totalRounds ? group.totalRounds : 1;
    if (compId === 'euroleague') {
      if (comp && Array.isArray(comp.roundDays) && comp.roundDays.length) {
        var idx = Math.max(0, Math.min(comp.roundDays.length - 1, toInt(round, 0)));
        return comp.roundDays[idx];
      }
      return 18 + toInt(round, 0) * 5;
    }
    if (compId === 'eurocup') {
      var ed = eurocupRegularDays(total);
      return ed[Math.max(0, Math.min(ed.length - 1, toInt(round, 0)))];
    }
    if (compId === 'fiba_bcl') {
      if (stage === 'round16') {
        var bs = bclSchedule(legs, isCompactRules(getRules(state)));
        return bs.r16Start + toInt(round, 0) * bs.r16Step;
      }
      var step = total <= 3 ? 22 : 13;
      return 24 + toInt(round, 0) * step;
    }
    if (compId === 'fiba_europe_cup') {
      if (stage === 'round2') {
        var fs = fecSchedule(legs, isCompactRules(getRules(state)));
        return fs.r2Start + toInt(round, 0) * fs.r2Step;
      }
      var gstep = legs === 2 ? 11 : 16;
      return 26 + toInt(round, 0) * gstep;
    }
    return 18 + toInt(round, 0) * 5;
  }

  // =========================================================================
  // Standings + deterministic Berger pairings
  // =========================================================================
  function makeStandingRow(teamId) {
    return { teamId: String(teamId), played: 0, wins: 0, losses: 0, pf: 0, pa: 0, pts: 0 };
  }

  function initStandings(teamIds) {
    var rows = [];
    for (var i = 0; i < teamIds.length; i++) rows.push(makeStandingRow(teamIds[i]));
    return rows;
  }

  function findStanding(group, teamId) {
    if (!group || !Array.isArray(group.standings)) return null;
    var id = String(teamId);
    for (var i = 0; i < group.standings.length; i++) {
      if (String(group.standings[i].teamId) === id) return group.standings[i];
    }
    return null;
  }

  function compareStandings(a, b) {
    var wa = toInt(a.wins, 0), wb = toInt(b.wins, 0);
    var pa = toInt(a.played, 0), pb = toInt(b.played, 0);
    if (wa !== wb) return wb - wa;
    if (pa > 0 && pb > 0) {
      var lhs = wa * pb;
      var rhs = wb * pa;
      if (lhs !== rhs) return rhs - lhs;
    }
    var da = toInt(a.pf, 0) - toInt(a.pa, 0);
    var db = toInt(b.pf, 0) - toInt(b.pa, 0);
    if (da !== db) return db - da;
    var pfa = toInt(a.pf, 0), pfb = toInt(b.pf, 0);
    if (pfa !== pfb) return pfb - pfa;
    var ia = String(a.teamId), ib = String(b.teamId);
    return ia < ib ? -1 : (ia > ib ? 1 : 0);
  }

  function sortStandings(group) {
    if (!group || !Array.isArray(group.standings)) return;
    group.standings.sort(compareStandings);
  }

  function applyResultToStandings(group, homeId, awayId, homeScore, awayScore) {
    var h = findStanding(group, homeId);
    var a = findStanding(group, awayId);
    var hs = Math.max(0, toInt(homeScore, 0));
    var as = Math.max(0, toInt(awayScore, 0));
    var homeWon = hs >= as;
    if (h) {
      h.played = toInt(h.played, 0) + 1;
      h.pf = toInt(h.pf, 0) + hs;
      h.pa = toInt(h.pa, 0) + as;
      if (homeWon) { h.wins = toInt(h.wins, 0) + 1; h.pts = toInt(h.pts, 0) + 2; }
      else { h.losses = toInt(h.losses, 0) + 1; h.pts = toInt(h.pts, 0) + 1; }
    }
    if (a) {
      a.played = toInt(a.played, 0) + 1;
      a.pf = toInt(a.pf, 0) + as;
      a.pa = toInt(a.pa, 0) + hs;
      if (!homeWon) { a.wins = toInt(a.wins, 0) + 1; a.pts = toInt(a.pts, 0) + 2; }
      else { a.losses = toInt(a.losses, 0) + 1; a.pts = toInt(a.pts, 0) + 1; }
    }
  }

  // Deterministic Berger pairings from (teamIds, legs, seed, round)
  function bergerPairings(teamIds, legs, seed, round) {
    var list = uniqueStrings(teamIds || []);
    var n = list.length;
    if (n < 2) return [];
    var lg = legs >= 2 ? 2 : 1;
    var roundsPerLeg = (n % 2 === 0) ? (n - 1) : n;
    var total = roundsPerLeg * lg;
    var r = toInt(round, 0);
    r = ((r % total) + total) % total;
    var legIdx = Math.floor(r / roundsPerLeg);
    var rr = r % roundsPerLeg;
    var order = seededShuffle(list, ((seed >>> 0) || 1));
    if (n % 2 === 1) order.push(null);
    var m = order.length;
    var fixed = order[0];
    var tail = order.slice(1);
    var k = rr % tail.length;
    if (k > 0) tail = tail.slice(tail.length - k).concat(tail.slice(0, tail.length - k));
    var arr = [fixed].concat(tail);
    var pairs = [];
    for (var i = 0; i < m / 2; i++) {
      var a = arr[i];
      var b = arr[m - 1 - i];
      if (a === null || b === null) continue;
      var swap = ((i + rr) % 2 === 1);
      if (legIdx === 1) swap = !swap;
      if (swap) {
        var tmp = a;
        a = b;
        b = tmp;
      }
      pairs.push({ homeId: String(a), awayId: String(b) });
    }
    return pairs;
  }

  function pairingsForGroup(group, round) {
    return bergerPairings(group.teamIds, group.legs, group.seed, round);
  }

  function makeFixture(homeId, awayId) {
    return { homeId: String(homeId), awayId: String(awayId), played: false, homeScore: null, awayScore: null };
  }

  function materializePlayerFixtures(group) {
    if (!group || group.fixtures) return;
    var rounds = [];
    var total = toInt(group.totalRounds, 0);
    for (var r = 0; r < total; r++) {
      var pairs = pairingsForGroup(group, r);
      var arr = [];
      for (var i = 0; i < pairs.length; i++) arr.push(makeFixture(pairs[i].homeId, pairs[i].awayId));
      rounds.push(arr);
    }
    group.fixtures = rounds;
  }

  function clearFixtures(groups) {
    if (!groups) return;
    for (var i = 0; i < groups.length; i++) {
      if (groups[i] && groups[i].fixtures) delete groups[i].fixtures;
    }
  }

  function groupContainsTeam(group, teamId) {
    if (!group || !teamId || !Array.isArray(group.teamIds)) return false;
    var id = String(teamId);
    for (var i = 0; i < group.teamIds.length; i++) {
      if (String(group.teamIds[i]) === id) return true;
    }
    return false;
  }

  function makeGroup(name, teamIds, legs, seed, playerCompId, compId, playerTeamId) {
    var ids = teamIds.map(function (x) { return String(x); });
    var lg = legs >= 2 ? 2 : 1;
    var group = {
      name: String(name),
      teamIds: ids,
      legs: lg,
      seed: (seed >>> 0) || 1,
      round: 0,
      totalRounds: (ids.length - 1) * lg,
      standings: initStandings(ids)
    };
    if (playerCompId && playerCompId === compId && playerTeamId && groupContainsTeam(group, playerTeamId)) {
      materializePlayerFixtures(group);
    }
    return group;
  }

  function drawGroups(teamIds, groupCount, groupNames, legs, seedBase, playerCompId, compId, playerTeamId) {
    var ids = uniqueStrings(teamIds || []);
    var groups = [];
    var nGroups = Math.max(1, toInt(groupCount, 1));
    var i, p, g;
    if (nGroups === 1) {
      var single = seededShuffle(ids, seedBase >>> 0);
      groups.push(makeGroup(groupNames[0] || 'Liga Regular', single, legs, seedBase, playerCompId, compId, playerTeamId));
      return groups;
    }
    var sizePerGroup = Math.floor(ids.length / nGroups);
    var pots = [];
    for (p = 0; p < sizePerGroup; p++) {
      var pot = ids.slice(p * nGroups, (p + 1) * nGroups);
      pots.push(seededShuffle(pot, ((seedBase + p * 1013) >>> 0) || 1));
    }
    var assignments = [];
    for (g = 0; g < nGroups; g++) assignments.push([]);
    for (p = 0; p < pots.length; p++) {
      for (g = 0; g < nGroups; g++) {
        if (pots[p][g] !== null && typeof pots[p][g] !== 'undefined') assignments[g].push(pots[p][g]);
      }
    }
    for (g = 0; g < nGroups; g++) {
      var gSeed = ((seedBase + g * 7919) >>> 0) || 1;
      var nm = groupNames[g] || ('Grupo ' + String.fromCharCode(65 + g));
      groups.push(makeGroup(nm, assignments[g], legs, gSeed, playerCompId, compId, playerTeamId));
    }
    return groups;
  }

  // =========================================================================
  // Simulation scoring helpers
  // =========================================================================
  function parseSimResult(res) {
    if (!res) return null;
    if (Array.isArray(res) && res.length >= 2) {
      var a0 = Number(res[0]), a1 = Number(res[1]);
      if (isFinite(a0) && isFinite(a1)) return { homeScore: Math.floor(a0), awayScore: Math.floor(a1) };
      return null;
    }
    if (typeof res === 'object') {
      var pairs = [['homeScore', 'awayScore'], ['home', 'away'], ['homePts', 'awayPts'], ['h', 'a'], ['scoreHome', 'scoreAway'], ['ptsHome', 'ptsAway'], ['homePoints', 'awayPoints']];
      for (var i = 0; i < pairs.length; i++) {
        var x = Number(res[pairs[i][0]]);
        var y = Number(res[pairs[i][1]]);
        if (isFinite(x) && isFinite(y)) return { homeScore: Math.floor(x), awayScore: Math.floor(y) };
      }
    }
    return null;
  }

  function fallbackScore(state, homeId, awayId, salt) {
    var hr = getTeamRating(state, homeId);
    var ar = getTeamRating(state, awayId);
    var h = hashString(String(homeId) + '|' + String(awayId) + '|' + String(salt || ''));
    var h2 = hashString(String(awayId) + '|' + String(homeId) + '|' + String(salt || '') + '|2');
    var homeBase = 76 + (hr - 75) * 0.95 + (h % 13) - 4;
    var awayBase = 76 + (ar - 75) * 0.95 + (h2 % 13) - 4;
    if (Math.abs(homeBase - awayBase) < 0.5) homeBase += 0.8;
    var hs = Math.max(55, Math.min(135, Math.round(homeBase)));
    var as = Math.max(55, Math.min(135, Math.round(awayBase)));
    if (hs === as) {
      if ((h >>> 4) % 2 === 0) hs += 1; else as += 1;
    }
    return { homeScore: hs, awayScore: as };
  }

  function callSimFn(state, simFn, homeId, awayId, salt, noTies) {
    var parsed = null;
    if (typeof simFn === 'function') {
      try {
        parsed = parseSimResult(simFn(String(homeId), String(awayId)));
      } catch (e) {
        parsed = null;
      }
    }
    if (!parsed) parsed = fallbackScore(state, homeId, awayId, salt);
    var hs = Math.max(0, Math.min(300, toInt(parsed.homeScore, 80)));
    var as = Math.max(0, Math.min(300, toInt(parsed.awayScore, 75)));
    if (noTies && hs === as) {
      // deterministic tie-break: slight home edge / hash parity
      var tie = hashString(String(homeId) + '|' + String(awayId) + '|' + String(salt || ''));
      if (tie % 2 === 0) hs += 1; else as += 1;
    }
    return { homeScore: hs, awayScore: as };
  }

  function normalizePlayerScores(homeScore, awayScore, noTies) {
    var hs = toInt(homeScore, NaN);
    var as = toInt(awayScore, NaN);
    if (!isFinite(hs) || hs < 0) hs = 80;
    if (!isFinite(as) || as < 0) as = 75;
    hs = Math.min(300, hs);
    as = Math.min(300, as);
    if (noTies && hs === as) hs += 1;
    return { homeScore: hs, awayScore: as };
  }

  // =========================================================================
  // Group simulation / advancement
  // =========================================================================
  function simulateGroupRound(state, group, roundIndex, simFn, compId, force) {
    if (!group) return false;
    var r = toInt(roundIndex, -1);
    if (r < 0 || r >= group.totalRounds) return false;
    if (group.round > r) return false;
    if (group.round === r) {
      if (group.fixtures && Array.isArray(group.fixtures) && group.fixtures[r]) {
        var fxRound = group.fixtures[r];
        for (var i = 0; i < fxRound.length; i++) {
          var fx = fxRound[i];
          if (!fx || fx.played) continue;
          var res = callSimFn(state, simFn, fx.homeId, fx.awayId, String(compId) + ':' + r + ':' + group.seed, true);
          fx.homeScore = res.homeScore;
          fx.awayScore = res.awayScore;
          fx.played = true;
          applyResultToStandings(group, fx.homeId, fx.awayId, res.homeScore, res.awayScore);
        }
      } else {
        var pairs = pairingsForGroup(group, r);
        for (var p = 0; p < pairs.length; p++) {
          var pr = pairs[p];
          var sres = callSimFn(state, simFn, pr.homeId, pr.awayId, String(compId) + ':' + r + ':' + group.seed, true);
          applyResultToStandings(group, pr.homeId, pr.awayId, sres.homeScore, sres.awayScore);
        }
      }
      group.round = r + 1;
      sortStandings(group);
      return true;
    }
    // group.round < r: simulate intervening rounds sequentially
    var playedAny = false;
    while (group.round <= r && group.round < group.totalRounds) {
      var cur = group.round;
      var ok = simulateGroupRound(state, group, cur, simFn, compId, force);
      if (!ok) break;
      playedAny = true;
    }
    return playedAny;
  }

  function recordGroupPlayerRound(state, compId, group, fixture, homeScore, awayScore, simFn, groupStage) {
    if (!group || !groupContainsTeam(group, state.player.teamId)) return { ok: false, round: -1 };
    materializePlayerFixtures(group);
    var playerTeamId = String(state.player.teamId);
    var round = fixture && isFiniteNum(Number(fixture.round)) ? toInt(fixture.round, group.round) : group.round;
    if (round < 0) round = 0;
    if (round >= group.totalRounds) round = group.totalRounds - 1;

    function findFixtureInRound(r) {
      if (!group.fixtures || !group.fixtures[r]) return null;
      var arr = group.fixtures[r];
      // exact home/away match if provided
      if (fixture && fixture.homeId && fixture.awayId) {
        for (var i = 0; i < arr.length; i++) {
          if (String(arr[i].homeId) === String(fixture.homeId) && String(arr[i].awayId) === String(fixture.awayId) && !arr[i].played) return arr[i];
        }
      }
      for (var j = 0; j < arr.length; j++) {
        if (!arr[j].played && (String(arr[j].homeId) === playerTeamId || String(arr[j].awayId) === playerTeamId)) return arr[j];
      }
      return null;
    }

    var fx = findFixtureInRound(round);
    if (!fx) {
      // search other unplayed rounds
      for (var rr = group.round; rr < group.totalRounds; rr++) {
        var f2 = findFixtureInRound(rr);
        if (f2) { fx = f2; round = rr; break; }
      }
    }
    if (!fx) return { ok: false, round: round };
    var scores = normalizePlayerScores(homeScore, awayScore, true);
    // orient scores to stored fixture orientation
    var orientHs = scores.homeScore;
    var orientAs = scores.awayScore;
    if (fixture && fixture.homeId && fixture.awayId) {
      if (String(fixture.homeId) === String(fx.awayId) && String(fixture.awayId) === String(fx.homeId)) {
        orientHs = scores.awayScore;
        orientAs = scores.homeScore;
      }
    }
    fx.homeScore = orientHs;
    fx.awayScore = orientAs;
    fx.played = true;
    applyResultToStandings(group, fx.homeId, fx.awayId, orientHs, orientAs);
    // Simulate other fixtures in the same round for this group
    var arr = group.fixtures[round];
    for (var i = 0; i < arr.length; i++) {
      var other = arr[i];
      if (other === fx || other.played) continue;
      var res = callSimFn(state, simFn, other.homeId, other.awayId, String(compId) + ':' + round + ':' + group.seed, true);
      other.homeScore = res.homeScore;
      other.awayScore = res.awayScore;
      other.played = true;
      applyResultToStandings(group, other.homeId, other.awayId, res.homeScore, res.awayScore);
    }
    if (group.round <= round) group.round = round + 1;
    sortStandings(group);
    return { ok: true, round: round };
  }

  function activeGroupsInfo(compId, comp) {
    if (!comp) return null;
    if (compId === 'euroleague' || compId === 'eurocup') {
      if (comp.phase === 'group') return { groups: comp.groups || [], stage: 'group' };
      return null;
    }
    if (compId === 'fiba_bcl') {
      if (comp.phase === 'group') return { groups: comp.groups || [], stage: 'group' };
      if (comp.phase === 'round16') return { groups: comp.round16Groups || [], stage: 'round16' };
      return null;
    }
    if (compId === 'fiba_europe_cup') {
      if (comp.phase === 'group') return { groups: comp.groups || [], stage: 'group' };
      if (comp.phase === 'round2') return { groups: comp.round2Groups || [], stage: 'round2' };
      return null;
    }
    return null;
  }

  function groupsAllComplete(groups) {
    if (!groups || !groups.length) return false;
    for (var i = 0; i < groups.length; i++) {
      if (!groups[i] || toInt(groups[i].round, 0) < toInt(groups[i].totalRounds, 0)) return false;
    }
    return true;
  }

  function advanceGroupsByDay(state, compId, comp, groups, stage, targetDay, simFn) {
    var playerTeamId = state && state.player ? state.player.teamId : null;
    var playerCompId = state.season && state.season.europe ? state.season.europe.playerCompId : null;
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      if (!group) continue;
      if (toInt(group.round, 0) >= toInt(group.totalRounds, 0)) continue;
      if (playerCompId === compId && playerTeamId && groupContainsTeam(group, playerTeamId)) continue;
      var guard = 0;
      while (group.round < group.totalRounds && guard++ < 200) {
        var day = getGroupRoundDay(state, compId, comp, group, group.round, stage);
        if (targetDay < day) break;
        if (!simulateGroupRound(state, group, group.round, simFn, compId, false)) break;
      }
    }
    return groupsAllComplete(groups);
  }

  function alignOtherGroups(state, compId, groups, playerGroup, round, stage, simFn) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g || g === playerGroup) continue;
      var guard = 0;
      while (g.round <= round && g.round < g.totalRounds && guard++ < 100) {
        if (!simulateGroupRound(state, g, g.round, simFn, compId, false)) break;
      }
    }
  }

  function forceFinishGroups(state, compId, comp, groups, stage, simFn) {
    if (!groups) return;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g) continue;
      var guard = 0;
      while (g.round < g.totalRounds && guard++ < 200) {
        if (!simulateGroupRound(state, g, g.round, simFn, compId, false)) break;
      }
    }
  }

  // =========================================================================
  // Series / custom knockout helpers
  // =========================================================================
  function makeSeries(id, aId, bId, bestOf) {
    var bo = Math.max(1, toInt(bestOf, 1));
    return {
      id: String(id),
      aId: String(aId),
      bId: String(bId),
      bestOf: bo,
      winsA: 0,
      winsB: 0,
      games: [],
      winnerId: null
    };
  }

  function seriesWinsNeeded(s) {
    return Math.ceil(toInt(s.bestOf, 1) / 2);
  }

  function seriesGameTeams(s, gameNum) {
    var n = Math.max(1, toInt(gameNum, 1));
    var homeIsA = (n % 2 === 1);
    return {
      homeId: homeIsA ? s.aId : s.bId,
      awayId: homeIsA ? s.bId : s.aId,
      homeIsA: homeIsA
    };
  }

  function playSeriesGame(s, homeScore, awayScore, day, state) {
    var gameNum = s.games.length + 1;
    var tg = seriesGameTeams(s, gameNum);
    var hs = Math.max(0, Math.min(300, toInt(homeScore, 0)));
    var as = Math.max(0, Math.min(300, toInt(awayScore, 0)));
    if (hs === as) hs += 1;
    var winnerId = hs > as ? tg.homeId : tg.awayId;
    var game = {
      gameNum: gameNum,
      homeId: tg.homeId,
      awayId: tg.awayId,
      homeScore: hs,
      awayScore: as,
      winnerId: winnerId,
      day: Math.max(0, toInt(day, 0))
    };
    s.games.push(game);
    if (winnerId === s.aId) s.winsA = toInt(s.winsA, 0) + 1;
    else s.winsB = toInt(s.winsB, 0) + 1;
    var need = seriesWinsNeeded(s);
    if (s.winsA >= need) s.winnerId = s.aId;
    else if (s.winsB >= need) s.winnerId = s.bId;
    return game;
  }

  function simulateNextSeriesGame(state, compId, comp, stage, s, simFn, dayOverride, salt) {
    var info = getStageScheduleInfo(state, compId, comp, stage);
    var gameNum = s.games.length + 1;
    var day = (dayOverride !== null && typeof dayOverride !== 'undefined' && isFiniteNum(Number(dayOverride))) ? toInt(dayOverride, info.baseDay) : (info.baseDay + (gameNum - 1) * info.gap);
    var tg = seriesGameTeams(s, gameNum);
    var res = callSimFn(state, simFn, tg.homeId, tg.awayId, String(salt || '') + ':' + s.id + ':' + gameNum, true);
    return playSeriesGame(s, res.homeScore, res.awayScore, day, state);
  }

  function stageAllFinished(stage) {
    if (!stage || !Array.isArray(stage.matches) || !stage.matches.length) return false;
    for (var i = 0; i < stage.matches.length; i++) {
      if (!stage.matches[i] || !stage.matches[i].winnerId) return false;
    }
    return true;
  }

  function simulateSeriesStageAll(state, compId, comp, stage, simFn, salt) {
    if (!stage || !Array.isArray(stage.matches)) return;
    for (var i = 0; i < stage.matches.length; i++) {
      var s = stage.matches[i];
      if (!s) continue;
      var guard = 0;
      while (!s.winnerId && guard++ < 12) {
        simulateNextSeriesGame(state, compId, comp, stage, s, simFn, null, salt || (compId + ':' + stage.id));
      }
    }
  }

  function findPlayerSeries(stage, playerTeamId) {
    if (!stage || !Array.isArray(stage.matches) || !playerTeamId) return null;
    var pid = String(playerTeamId);
    for (var i = 0; i < stage.matches.length; i++) {
      var s = stage.matches[i];
      if (!s || s.winnerId) continue;
      if (String(s.aId) === pid || String(s.bId) === pid) return s;
    }
    return null;
  }

  function hasPlayerInStage(stage, playerTeamId) {
    return !!findPlayerSeries(stage, playerTeamId);
  }

  function recordSeriesStagePlayerRound(state, compId, comp, stage, fixture, homeScore, awayScore, simFn, salt) {
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!stage || !Array.isArray(stage.matches) || !playerTeamId) return null;
    var series = null;
    if (fixture && fixture.seriesId) {
      for (var i = 0; i < stage.matches.length; i++) {
        if (stage.matches[i] && String(stage.matches[i].id) === String(fixture.seriesId)) { series = stage.matches[i]; break; }
      }
    }
    if (!series) series = findPlayerSeries(stage, playerTeamId);
    if (!series || series.winnerId) return null;

    var scores = normalizePlayerScores(homeScore, awayScore, true);
    var gameNum = series.games.length + 1;
    var tg = seriesGameTeams(series, gameNum);
    var hs = scores.homeScore;
    var as = scores.awayScore;
    // orient to home/away of fixture if caller gave fixture orientation
    if (fixture && fixture.homeId && fixture.awayId) {
      if (String(fixture.homeId) === String(tg.awayId) && String(fixture.awayId) === String(tg.homeId)) {
        hs = scores.awayScore;
        as = scores.homeScore;
      }
    }
    var info = getStageScheduleInfo(state, compId, comp, stage);
    var day = (fixture && isFiniteNum(Number(fixture.day))) ? toInt(fixture.day, info.baseDay + (gameNum - 1) * info.gap) : (info.baseDay + (gameNum - 1) * info.gap);
    playSeriesGame(series, hs, as, day, state);

    // Advance one game for peer series in the same stage
    for (var j = 0; j < stage.matches.length; j++) {
      var other = stage.matches[j];
      if (!other || other === series || other.winnerId) continue;
      var oGameNum = other.games.length + 1;
      var oDay = info.baseDay + (oGameNum - 1) * info.gap;
      simulateNextSeriesGame(state, compId, comp, stage, other, simFn, oDay, salt || (compId + ':' + stage.id));
    }
    // If player's series is over, finish all remaining series so the stage transitions now
    if (series.winnerId) {
      for (var m = 0; m < stage.matches.length; m++) {
        var peer = stage.matches[m];
        if (!peer || peer === series || peer.winnerId) continue;
        var guard = 0;
        while (!peer.winnerId && guard++ < 12) {
          simulateNextSeriesGame(state, compId, comp, stage, peer, simFn, null, salt || (compId + ':' + stage.id));
        }
      }
    }
    return {
      series: series,
      stageFinished: stageAllFinished(stage),
      playerAlive: series.winnerId === playerTeamId,
      playerAdvanced: series.winnerId === playerTeamId
    };
  }

  // =========================================================================
  // Competition builders and transitions
  // =========================================================================
  function materializeIfPlayerInGroup(state, compId, group) {
    if (!state || !state.season || !state.season.europe) return;
    if (state.season.europe.playerCompId !== compId) return;
    var pid = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (pid && groupContainsTeam(group, pid)) materializePlayerFixtures(group);
  }

  function syncCompFinished(state, compId, comp) {
    if (!comp) return;
    comp.phase = 'finished';
    clearGroupFixturesForComp(comp);
    if (compId === 'euroleague' && comp.knockout) {
      comp.championId = comp.knockout.championId || null;
      comp.runnerUpId = comp.knockout.runnerUpId || null;
    } else if (comp.knockout) {
      comp.championId = comp.knockout.championId || null;
      comp.runnerUpId = comp.knockout.runnerUpId || null;
    }
  }

  function clearGroupFixturesForComp(comp) {
    if (!comp) return;
    clearFixtures(comp.groups);
    clearFixtures(comp.round16Groups);
    clearFixtures(comp.round2Groups);
  }

  // ---- EuroLeague ---------------------------------------------------------
  function buildEuroLeagueKnockout(state, comp, simFn) {
    var group = comp.groups && comp.groups[0];
    if (!group) return;
    sortStandings(group);
    var rows = [];
    for (var i = 0; i < group.standings.length; i++) {
      rows.push({ teamId: group.standings[i].teamId, pos: i + 1 });
    }
    var rules = getRules(state);
    var compact = isCompactRules(rules);
    var qfBest = compact ? 3 : 5;
    var pf = {
      type: 'playin_top10',
      directQualifiers: 6,
      playInRange: [7, 10],
      qfBestOf: qfBest,
      compactQfBestOf: 3,
      sfBestOf: 1,
      finalBestOf: 1,
      compactSfBestOf: 1,
      compactFinalBestOf: 1
    };
    var div = {
      id: 'euroleague',
      name: compNameFor('euroleague'),
      countryId: 'eur',
      playoffFormat: pf
    };
    var bracket = null;
    try {
      if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.createChampionshipPlayoff === 'function') {
        var euroPlayoffMode = compact ? 'compact' : ((rules && (rules.playoffMode === 'real' || rules.playoffMode === 'full')) ? rules.playoffMode : 'real');
        bracket = NSB.systems.playoffs.createChampionshipPlayoff(div, rows, { playoffMode: euroPlayoffMode }, {});
      }
    } catch (e) {
      bracket = null;
    }
    if (!bracket) bracket = fallbackEuroLeagueBracket(rows, qfBest);
    // Authentic Final Four Bo1 and QF Bo3/Bo5 override
    bracket.stageBestOfs = [qfBest, 1, 1];
    if (Array.isArray(bracket.stages)) {
      for (var s = 0; s < bracket.stages.length; s++) {
        var st = bracket.stages[s];
        var bo = s === 0 ? qfBest : 1;
        for (var m = 0; m < st.length; m++) {
          st[m].bestOf = bo;
          st[m].winsNeeded = Math.ceil(bo / 2);
        }
      }
    }
    bracket.nextMatchDay = 209;
    bracket.daySpacing = 2;
    comp.knockout = bracket;
    comp.phase = 'knockout';
    clearFixtures(comp.groups);
  }

  function fallbackEuroLeagueBracket(rows, qfBest) {
    // Minimal fallback shape compatible with playoffs helpers (if playoffs system absent)
    var seeds = rows.map(function (r) { return String(r.teamId); });
    var s7 = seeds[6] || null;
    var s8 = seeds[7] || null;
    var s9 = seeds[8] || null;
    var s10 = seeds[9] || null;
    return {
      kind: 'championship', competition: 'playoffs', divisionId: 'euroleague', countryId: 'eur',
      title: compNameFor('euroleague'), seeds: seeds, stageIndex: 0,
      stageNames: ['Quartos-de-Final', 'Meias-Finais', 'FINAL'], stageBestOfs: [qfBest, 1, 1],
      stages: [], nextMatchDay: 209, daySpacing: 2, finished: false, championId: null, runnerUpId: null,
      playIn: {
        active: true, finished: false, step: 0, seed7Id: null, seed8Id: null,
        top6Seeds: seeds.slice(0, 6),
        matches: [
          { id: 'pi-7v8', highSeedId: s7, lowSeedId: s8, highSeedNum: 7, lowSeedNum: 8, bestOf: 1, winsNeeded: 1, winsHigh: 0, winsLow: 0, games: [], winnerId: null, loserId: null, finished: false },
          { id: 'pi-9v10', highSeedId: s9, lowSeedId: s10, highSeedNum: 9, lowSeedNum: 10, bestOf: 1, winsNeeded: 1, winsHigh: 0, winsLow: 0, games: [], winnerId: null, loserId: null, finished: false }
        ]
      }
    };
  }

  function euroLeagueKnockoutDay(bracket, m) {
    if (m && m.seriesId === 'pi-7v8') return 209;
    if (m && m.seriesId === 'pi-9v10') return 209;
    if (m && m.seriesId === 'pi-8seed') return 211;
    var si = m && isFiniteNum(Number(m.stageIndex)) ? toInt(m.stageIndex, 0) : 0;
    if (si === 0) return 215 + 2 * (Math.max(1, toInt(m.gameNum, 1)) - 1);
    if (si === 1) return 228;
    if (si === 2) return 231;
    return 226;
  }

  function nextEuroLeagueStepDay(bracket) {
    if (!bracket || bracket.finished) return Infinity;
    if (bracket.playIn && bracket.playIn.active) {
      return (toInt(bracket.playIn.step, 0) >= 1) ? 211 : 209;
    }
    var si = toInt(bracket.stageIndex, 0);
    if (si === 0) {
      var bo = bracket.stageBestOfs && toInt(bracket.stageBestOfs[0], 3) === 5 ? 5 : 3;
      return 215 + 2 * (bo - 1);
    }
    if (si === 1) return 228;
    if (si === 2) return 231;
    return Infinity;
  }

  function getNextPlayerEuroLeagueMatch(state, comp, maxDay) {
    if (!comp) return null;
    var playerTeamId = state && state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!playerTeamId) return null;
    if (comp.phase === 'group') {
      var group = comp.groups && comp.groups[0];
      if (!group || !groupContainsTeam(group, playerTeamId)) return null;
      materializePlayerFixtures(group);
      for (var r = toInt(group.round, 0); r < group.totalRounds; r++) {
        var arr = group.fixtures && group.fixtures[r];
        if (!arr) continue;
        for (var i = 0; i < arr.length; i++) {
          var fx = arr[i];
          if (!fx || fx.played) continue;
          if (String(fx.homeId) !== playerTeamId && String(fx.awayId) !== playerTeamId) continue;
          var day = comp.roundDays && comp.roundDays.length ? comp.roundDays[Math.min(r, comp.roundDays.length - 1)] : (18 + r * 5);
          if (maxDay !== null && typeof maxDay !== 'undefined' && day > maxDay) return null;
          var isHome = String(fx.homeId) === playerTeamId;
          var opp = isHome ? String(fx.awayId) : String(fx.homeId);
          return {
            competition: 'euroleague',
            compName: compNameFor('euroleague'),
            stageName: group.name,
            label: group.name + ' · Jogo ' + (r + 1),
            shortLabel: group.name + ' · J' + (r + 1),
            day: day,
            homeId: String(fx.homeId),
            awayId: String(fx.awayId),
            isHome: isHome,
            opponentId: opp,
            bestOf: 1,
            gameNum: 1,
            seriesScore: '',
            isElimination: false,
            isFinal: false,
            stageKey: 'group',
            round: r,
            groupIndex: 0
          };
        }
      }
      return null;
    }
    if (comp.phase === 'knockout') {
      var bracket = comp.knockout;
      if (!bracket || bracket.finished) return null;
      var m = null;
      try {
        if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.getNextPlayerMatch === 'function') {
          m = NSB.systems.playoffs.getNextPlayerMatch(bracket, playerTeamId);
        }
      } catch (e) { m = null; }
      if (!m) return null;
      var kday = euroLeagueKnockoutDay(bracket, m);
      if (maxDay !== null && typeof maxDay !== 'undefined' && kday > maxDay) return null;
      var out = {
        competition: 'euroleague',
        compName: compNameFor('euroleague'),
        stageName: strOr(m.stageName, 'Knockout'),
        label: strOr(m.label, strOr(m.stageName, 'Knockout') + ' · J' + (toInt(m.gameNum, 1))),
        shortLabel: strOr(m.shortLabel, strOr(m.stageName, 'Knockout') + ' · J' + (toInt(m.gameNum, 1))),
        day: kday,
        homeId: String(m.homeId),
        awayId: String(m.awayId),
        isHome: !!m.isHome,
        opponentId: strOr(m.opponentId, m.isHome ? String(m.awayId) : String(m.homeId)),
        bestOf: toInt(m.bestOf, 1),
        gameNum: toInt(m.gameNum, 1),
        seriesScore: strOr(m.seriesScore, '0-0'),
        isElimination: !!m.isElimination,
        isFinal: !!m.isFinal,
        stageKey: 'knockout',
        seriesId: strOr(m.seriesId, ''),
        stageIndex: toInt(m.stageIndex, 0),
        winsHigh: toInt(m.winsHigh, 0),
        winsLow: toInt(m.winsLow, 0),
        highSeedId: strOr(m.highSeedId, ''),
        lowSeedId: strOr(m.lowSeedId, '')
      };
      if (out.isHome) {
        // ensure no empty extra ids where not needed
      }
      return out;
    }
    return null;
  }

  // ---- EuroCup ------------------------------------------------------------
  function buildEuroCupKnockout(state, comp, simFn) {
    var A = comp.groups && comp.groups[0] ? comp.groups[0].standings.slice().sort(compareStandings) : [];
    var B = comp.groups && comp.groups[1] ? comp.groups[1].standings.slice().sort(compareStandings) : [];
    sortStandings(comp.groups[0]);
    sortStandings(comp.groups[1]);
    A = comp.groups[0].standings;
    B = comp.groups[1].standings;
    function tid(rows, idx) { return rows[idx] ? String(rows[idx].teamId) : null; }
    var matches = [
      makeSeries('r16-0', tid(A, 2), tid(B, 5), 1),
      makeSeries('r16-1', tid(B, 3), tid(A, 4), 1),
      makeSeries('r16-2', tid(B, 2), tid(A, 5), 1),
      makeSeries('r16-3', tid(A, 3), tid(B, 4), 1)
    ];
    // Filter out invalid series if somehow missing teams
    matches = matches.filter(function (s) { return s.aId && s.bId && s.aId !== 'null' && s.bId !== 'null'; });
    comp.knockout = {
      stageIndex: 0,
      stages: [{ id: 'r16', name: 'Oitavos-de-Final', bestOf: 1, matches: matches }],
      finished: false,
      championId: null,
      runnerUpId: null
    };
    comp.phase = 'knockout';
    clearFixtures(comp.groups);
  }

  // ---- FIBA BCL -----------------------------------------------------------
  function buildBCLPlayin(state, comp, simFn) {
    sortStandings(comp.groups[0]); sortStandings(comp.groups[1]); sortStandings(comp.groups[2]); sortStandings(comp.groups[3]);
    sortStandings(comp.groups[4]); sortStandings(comp.groups[5]); sortStandings(comp.groups[6]); sortStandings(comp.groups[7]);
    var gs = comp.groups;
    function tid(gi, pos) { return gs[gi] && gs[gi].standings[pos] ? String(gs[gi].standings[pos].teamId) : null; }
    var compact = isCompactRules(getRules(state));
    var bo = compact ? 1 : 3;
    var pairs = [
      [tid(0, 1), tid(1, 2)], [tid(1, 1), tid(0, 2)],
      [tid(2, 1), tid(3, 2)], [tid(3, 1), tid(2, 2)],
      [tid(4, 1), tid(5, 2)], [tid(5, 1), tid(4, 2)],
      [tid(6, 1), tid(7, 2)], [tid(7, 1), tid(6, 2)]
    ];
    var matches = [];
    for (var i = 0; i < pairs.length; i++) {
      if (pairs[i][0] && pairs[i][1]) matches.push(makeSeries('playin-' + i, pairs[i][0], pairs[i][1], bo));
    }
    comp.playin = { id: 'playin', name: 'Play-In', bestOf: bo, matches: matches };
    comp.phase = 'playin';
    clearFixtures(comp.groups);
  }

  function buildBCLRound16(state, comp, simFn) {
    if (!comp.playin) return;
    var compact = isCompactRules(getRules(state));
    var legs = getCompLegsFromComp(comp);
    var winners = [];
    for (var i = 0; i < comp.playin.matches.length; i++) {
      var w = comp.playin.matches[i].winnerId;
      if (w) winners.push(String(w));
    }
    var groupWinners = [];
    for (var g = 0; g < comp.groups.length; g++) {
      sortStandings(comp.groups[g]);
      if (comp.groups[g].standings[0]) groupWinners.push(String(comp.groups[g].standings[0].teamId));
    }
    // Build 4 groups I..L, 2 group winners + 2 play-in winners each
    var seedBase = seedFor(state, 'bcl:r16');
    var pot1 = seededShuffle(groupWinners, seedBase);
    var pot2 = seededShuffle(winners, ((seedBase + 3571) >>> 0) || 1);
    var groups = [];
    var names = ['Grupo I', 'Grupo J', 'Grupo K', 'Grupo L'];
    for (var gi = 0; gi < 4; gi++) {
      var ids = [];
      if (pot1[gi]) ids.push(pot1[gi]);
      if (pot1[7 - gi]) ids.push(pot1[7 - gi]);
      if (pot2[gi]) ids.push(pot2[gi]);
      if (pot2[7 - gi]) ids.push(pot2[7 - gi]);
      // ensure 4 distinct
      var uniq = uniqueStrings(ids);
      // if any missing, fallback fill from all winners
      var pool = uniqueStrings(groupWinners.concat(winners));
      for (var k = 0; k < pool.length && uniq.length < 4; k++) {
        if (uniq.indexOf(pool[k]) < 0) uniq.push(pool[k]);
      }
      var grp = makeGroup(names[gi], uniq.slice(0, 4), legs, ((seedBase + gi * 7919) >>> 0) || 1, state.season.europe.playerCompId, 'fiba_bcl', state.player.teamId);
      groups.push(grp);
    }
    comp.round16Groups = groups;
    comp.phase = 'round16';
    clearFixtures(comp.groups);
  }

  function buildBCLKnockout(state, comp, simFn) {
    var gs = comp.round16Groups || [];
    for (var i = 0; i < gs.length; i++) sortStandings(gs[i]);
    function tid(gi, pos) { return gs[gi] && gs[gi].standings[pos] ? String(gs[gi].standings[pos].teamId) : null; }
    var qf = [
      makeSeries('qf-0', tid(0, 0), tid(1, 1), 3),
      makeSeries('qf-1', tid(1, 0), tid(0, 1), 3),
      makeSeries('qf-2', tid(2, 0), tid(3, 1), 3),
      makeSeries('qf-3', tid(3, 0), tid(2, 1), 3)
    ];
    comp.knockout = {
      stageIndex: 0,
      stages: [{ id: 'qf', name: 'Quartos-de-Final', bestOf: 3, matches: qf }],
      finished: false,
      championId: null,
      runnerUpId: null
    };
    comp.phase = 'knockout';
    clearFixtures(comp.round16Groups);
    clearFixtures(comp.groups);
  }

  // ---- FIBA Europe Cup ----------------------------------------------------
  function buildFECRound2(state, comp, simFn) {
    var gs = comp.groups || [];
    for (var i = 0; i < gs.length; i++) sortStandings(gs[i]);
    function tid(gi, pos) { return gs[gi] && gs[gi].standings[pos] ? String(gs[gi].standings[pos].teamId) : null; }
    var legs = getCompLegsFromComp(comp);
    var seedBase = seedFor(state, 'fec:r2');
    var names = ['Grupo I', 'Grupo J', 'Grupo K', 'Grupo L'];
    var groups = [];
    for (var gi = 0; gi < 4; gi++) {
      var a = gi * 2;
      var b = gi * 2 + 1;
      var ids = uniqueStrings([tid(a, 0), tid(a, 1), tid(b, 0), tid(b, 1)]);
      var grp = makeGroup(names[gi], ids, legs, ((seedBase + gi * 7919) >>> 0) || 1, state.season.europe.playerCompId, 'fiba_europe_cup', state.player.teamId);
      groups.push(grp);
    }
    comp.round2Groups = groups;
    comp.phase = 'round2';
    clearFixtures(comp.groups);
  }

  function buildFECKnockout(state, comp, simFn) {
    var gs = comp.round2Groups || [];
    for (var i = 0; i < gs.length; i++) sortStandings(gs[i]);
    function tid(gi, pos) { return gs[gi] && gs[gi].standings[pos] ? String(gs[gi].standings[pos].teamId) : null; }
    var compact = isCompactRules(getRules(state));
    var bo = compact ? 1 : 3;
    var qf = [
      makeSeries('qf-0', tid(0, 0), tid(1, 1), bo),
      makeSeries('qf-1', tid(1, 0), tid(0, 1), bo),
      makeSeries('qf-2', tid(2, 0), tid(3, 1), bo),
      makeSeries('qf-3', tid(3, 0), tid(2, 1), bo)
    ];
    comp.knockout = {
      stageIndex: 0,
      stages: [{ id: 'qf', name: 'Quartos-de-Final', bestOf: bo, matches: qf }],
      finished: false,
      championId: null,
      runnerUpId: null
    };
    comp.phase = 'knockout';
    clearFixtures(comp.round2Groups);
    clearFixtures(comp.groups);
  }

  // ---- Generic custom knockout stage progression ---------------------------
  function makeNextStageFromWinners(id, name, bestOf, pairings) {
    var matches = [];
    for (var i = 0; i < pairings.length; i++) {
      matches.push(makeSeries(id + '-' + i, pairings[i][0], pairings[i][1], bestOf));
    }
    return { id: id, name: name, bestOf: bestOf, matches: matches };
  }

  function advanceCustomKnockoutStage(state, compId, comp, simFn) {
    var ko = comp.knockout;
    if (!ko || ko.finished) return false;
    var stage = ko.stages[ko.stageIndex];
    if (!stage) return false;
    if (!stageAllFinished(stage)) return false;
    var si = ko.stageIndex;
    var next = null;
    var w = function (idx) { return stage.matches[idx] ? String(stage.matches[idx].winnerId) : null; };
    if (compId === 'eurocup') {
      if (si === 0) {
        // QF: A1 vs W(B4-A5)=r16-1, B2 vs W(A3-B6)=r16-0, B1 vs W(A4-B5)=r16-3, A2 vs W(B3-A6)=r16-2
        var A = comp.groups[0].standings;
        var B = comp.groups[1].standings;
        var a1 = String(A[0].teamId), a2 = String(A[1].teamId), b1 = String(B[0].teamId), b2 = String(B[1].teamId);
        next = makeNextStageFromWinners('qf', 'Quartos-de-Final', 1, [
          [a1, w(1)],
          [b2, w(0)],
          [b1, w(3)],
          [a2, w(2)]
        ]);
      } else if (si === 1) {
        next = makeNextStageFromWinners('sf', 'Meias-Finais', 3, [
          [w(0), w(1)],
          [w(2), w(3)]
        ]);
      } else if (si === 2) {
        next = makeNextStageFromWinners('final', 'FINAL', 3, [[w(0), w(1)]]);
      }
    } else if (compId === 'fiba_bcl') {
      if (si === 0) {
        next = makeNextStageFromWinners('sf', 'Final Four · Meias-Finais', 1, [
          [w(0), w(1)],
          [w(2), w(3)]
        ]);
      } else if (si === 1) {
        next = makeNextStageFromWinners('final', 'Final Four · FINAL', 1, [[w(0), w(1)]]);
      }
    } else if (compId === 'fiba_europe_cup') {
      var koBest = toInt(stage.bestOf, 1);
      if (si === 0) {
        next = makeNextStageFromWinners('sf', 'Meias-Finais', koBest, [
          [w(0), w(1)],
          [w(2), w(3)]
        ]);
      } else if (si === 1) {
        next = makeNextStageFromWinners('final', 'FINAL', koBest, [[w(0), w(1)]]);
      }
    }
    if (next) {
      // If somehow a pairing got null, avoid invalid series
      next.matches = next.matches.filter(function (s) { return s.aId && s.bId && s.aId !== 'null' && s.bId !== 'null'; });
      ko.stages.push(next);
      ko.stageIndex = ko.stages.length - 1;
      return true;
    }
    // Final finished
    var fm = stage.matches[0];
    var champ = fm && fm.winnerId ? String(fm.winnerId) : null;
    var runner = fm ? (champ === fm.aId ? fm.bId : (champ === fm.bId ? fm.aId : null)) : null;
    ko.finished = true;
    ko.championId = champ;
    ko.runnerUpId = runner ? String(runner) : null;
    comp.championId = champ;
    comp.runnerUpId = runner ? String(runner) : null;
    comp.phase = 'finished';
    clearGroupFixturesForComp(comp);
    return true;
  }

  function getCustomStagesCount(compId) {
    if (compId === 'eurocup') return 4;
    return 3;
  }

  function buildInitialCompState(state, compId, qualIds, euroLegs, playerCompId, playerTeamId) {
    var sn = getSeasonNumber(state);
    var seedBase = seedFor(state, compId + ':init');
    var comp = {
      id: compId,
      phase: 'group',
      groups: [],
      championId: null,
      runnerUpId: null
    };
    if (compId === 'euroleague') {
      comp.roundDays = midweekSlotDays(18, 205, 17 * euroLegs);
      comp.groups = drawGroups(qualIds, 1, ['Liga Regular'], euroLegs, seedBase, playerCompId, compId, playerTeamId);
      comp.knockout = null;
    } else if (compId === 'eurocup') {
      comp.groups = drawGroups(qualIds, 2, ['Grupo A', 'Grupo B'], euroLegs, seedBase, playerCompId, compId, playerTeamId);
      comp.knockout = null;
    } else if (compId === 'fiba_bcl') {
      comp.groups = drawGroups(qualIds, 8, ['Grupo A', 'Grupo B', 'Grupo C', 'Grupo D', 'Grupo E', 'Grupo F', 'Grupo G', 'Grupo H'], euroLegs, seedBase, playerCompId, compId, playerTeamId);
      comp.playin = null;
      comp.round16Groups = null;
      comp.knockout = null;
    } else if (compId === 'fiba_europe_cup') {
      comp.groups = drawGroups(qualIds, 8, ['Grupo A', 'Grupo B', 'Grupo C', 'Grupo D', 'Grupo E', 'Grupo F', 'Grupo G', 'Grupo H'], euroLegs, seedBase, playerCompId, compId, playerTeamId);
      comp.round2Groups = null;
      comp.knockout = null;
    }
    return comp;
  }

  function handleGroupsComplete(state, compId, comp, simFn) {
    if (compId === 'euroleague') {
      buildEuroLeagueKnockout(state, comp, simFn);
      return comp.phase;
    }
    if (compId === 'eurocup') {
      buildEuroCupKnockout(state, comp, simFn);
      return comp.phase;
    }
    if (compId === 'fiba_bcl') {
      if (comp.phase === 'group') {
        buildBCLPlayin(state, comp, simFn);
        return comp.phase;
      }
      if (comp.phase === 'round16') {
        buildBCLKnockout(state, comp, simFn);
        return comp.phase;
      }
    }
    if (compId === 'fiba_europe_cup') {
      if (comp.phase === 'group') {
        buildFECRound2(state, comp, simFn);
        return comp.phase;
      }
      if (comp.phase === 'round2') {
        buildFECKnockout(state, comp, simFn);
        return comp.phase;
      }
    }
    return comp.phase;
  }

  // =========================================================================
  // Europe season init
  // =========================================================================
  function initSeasonEurope(state) {
    ensureState(state);
    var rules = getRules(state);
    var euroLegs = getEuroLegs(rules);
    var qual = ensureQualifiers(state);
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    var playerCompId = null;
    var i, j;
    var qMap = { euroleague: qual.euroleague, eurocup: qual.eurocup, fiba_bcl: qual.bcl, fiba_europe_cup: qual.fec };
    if (playerTeamId) {
      for (i = 0; i < COMP_IDS.length; i++) {
        var cid = COMP_IDS[i];
        var arr = qMap[cid] || [];
        for (j = 0; j < arr.length; j++) {
          if (String(arr[j]) === playerTeamId) { playerCompId = cid; break; }
        }
        if (playerCompId) break;
      }
    }
    var europe = {
      playerCompId: playerCompId,
      euroleague: buildInitialCompState(state, 'euroleague', qual.euroleague, euroLegs, playerCompId, playerTeamId),
      eurocup: buildInitialCompState(state, 'eurocup', qual.eurocup, euroLegs, playerCompId, playerTeamId),
      fiba_bcl: buildInitialCompState(state, 'fiba_bcl', qual.bcl, euroLegs, playerCompId, playerTeamId),
      fiba_europe_cup: buildInitialCompState(state, 'fiba_europe_cup', qual.fec, euroLegs, playerCompId, playerTeamId)
    };
    state.season.europe = europe;
    initSeasonFiba(state);
    return europe;
  }

  // =========================================================================
  // FIBA windows + overlap rule
  // =========================================================================
  function initSeasonFiba(state) {
    ensureState(state);
    var p = state.player || {};
    var natVal = p.nationality || p.countryId || 'prt';
    if (typeof natVal !== 'string') natVal = String(natVal);
    var playerNat = getPlayerNationalTeam(state);
    var playerNatId = playerNat ? String(playerNat.id) : 'nt-prt';
    var all = getAllNationalTeams();
    var europeans = all.filter(function (t) { return t.european === true; });
    var candidates = europeans.filter(function (t) { return t.id !== playerNatId; }).map(function (t) { return t.id; });
    if (candidates.length < 4) {
      candidates = europeans.map(function (t) { return t.id; });
    }
    var seedBase = seedFor(state, 'fiba:windows:' + natVal);
    var shuffled = seededShuffle(candidates, seedBase);
    var opps = [];
    for (var i = 0; i < shuffled.length && opps.length < 4; i++) opps.push(String(shuffled[i]));
    // Fallback if pool somehow small
    while (opps.length < 4) opps.push(String(europeans[opps.length % Math.max(1, europeans.length)].id || 'nt-prt'));

    var winDefs = [
      { id: 'win-nov', name: 'Janela de Novembro', days: [56, 59], opps: [opps[0], opps[1]] },
      { id: 'win-feb', name: 'Janela de Fevereiro', days: [154, 157], opps: [opps[2], opps[3]] }
    ];
    var windows = [];
    for (var w = 0; w < winDefs.length; w++) {
      var def = winDefs[w];
      var matches = [];
      for (var m = 0; m < 2; m++) {
        var isHome = ((w + m) % 2 === 0);
        var opp = def.opps[m];
        var homeId = isHome ? playerNatId : opp;
        var awayId = isHome ? opp : playerNatId;
        matches.push({
          id: def.id + '-m' + (m + 1),
          day: def.days[m],
          opponentId: opp,
          homeId: homeId,
          awayId: awayId,
          isHome: isHome,
          played: false,
          homeScore: null,
          awayScore: null
        });
      }
      windows.push({
        id: def.id,
        name: def.name,
        days: [def.days[0], def.days[1]],
        matches: matches,
        playedCount: 0,
        finished: false,
        overlapOffered: false
      });
    }
    var sn = getSeasonNumber(state);
    var mod = sn % 4;
    var summerType = null;
    if (mod === 1) summerType = 'fiba_eurobasket';
    else if (mod === 3) summerType = 'fiba_world_cup';
    else if (mod === 0) summerType = 'fiba_olympics';
    state.season.intl = {
      nationality: natVal,
      windows: windows,
      summerType: summerType,
      summerTournament: null
    };
    return state.season.intl;
  }

  function makeWindowFixture(intl, win, winIndex, match, matchIndex) {
    var isHome = !!match.isHome;
    return {
      competition: 'fiba_windows',
      compName: compNameFor('fiba_windows'),
      stageName: strOr(win.name, 'Janela Internacional'),
      label: strOr(win.name, 'Janela Internacional') + ' · Jogo ' + (matchIndex + 1),
      shortLabel: (win.id === 'win-nov' ? 'Nov' : (win.id === 'win-feb' ? 'Fev' : 'INT')) + ' · J' + (matchIndex + 1),
      day: toInt(match.day, 56),
      homeId: String(match.homeId),
      awayId: String(match.awayId),
      isHome: isHome,
      opponentId: String(match.opponentId),
      bestOf: 1,
      gameNum: 1,
      seriesScore: '',
      isElimination: false,
      isFinal: false,
      windowId: String(win.id),
      windowIndex: winIndex,
      matchId: String(match.id),
      matchIndex: matchIndex
    };
  }

  function getNextPlayerFibaWindowMatch(state, maxDay) {
    ensureState(state);
    if (!state.season.intl) initSeasonFiba(state);
    var intl = state.season.intl;
    if (!intl) return null;
    var cap = (maxDay === null || typeof maxDay === 'undefined') ? null : Number(maxDay);
    if (cap !== null && !isFinite(cap)) cap = null;
    var wins = intl.windows || [];
    for (var w = 0; w < wins.length; w++) {
      var win = wins[w];
      if (!win) continue;
      var matches = win.matches || [];
      for (var m = 0; m < matches.length; m++) {
        var mt = matches[m];
        if (!mt || mt.played) continue;
        var day = toInt(mt.day, 56);
        if (cap !== null && day > cap) continue;
        return makeWindowFixture(intl, win, w, mt, m);
      }
    }
    return null;
  }

  function recordPlayerFibaWindowResult(state, fixture, homeScore, awayScore) {
    ensureState(state);
    if (!state.season.intl) initSeasonFiba(state);
    var intl = state.season.intl;
    if (!intl || !fixture) return null;
    var wins = intl.windows || [];
    var foundWin = null, foundMatch = null, foundIdx = -1;
    for (var w = 0; w < wins.length; w++) {
      var win = wins[w];
      if (!win) continue;
      var matches = win.matches || [];
      for (var m = 0; m < matches.length; m++) {
        var mt = matches[m];
        if (!mt) continue;
        var matchById = fixture.matchId && String(mt.id) === String(fixture.matchId);
        var winById = (!fixture.windowId || String(win.id) === String(fixture.windowId));
        var matchByOpp = fixture.opponentId && String(mt.opponentId) === String(fixture.opponentId) && toInt(mt.day, 0) === toInt(fixture.day, 0);
        if (matchById || (winById && matchByOpp)) {
          foundWin = win; foundMatch = mt; foundIdx = m; break;
        }
      }
      if (foundMatch) break;
    }
    if (!foundMatch) return null;
    if (foundMatch.played) return makeWindowFixture(intl, foundWin, wins.indexOf(foundWin), foundMatch, foundIdx);
    var scores = normalizePlayerScores(homeScore, awayScore, true);
    var hs = scores.homeScore, as = scores.awayScore;
    if (fixture.homeId && fixture.awayId) {
      if (String(fixture.homeId) === String(foundMatch.awayId) && String(fixture.awayId) === String(foundMatch.homeId)) {
        hs = scores.awayScore; as = scores.homeScore;
      }
    }
    foundMatch.homeScore = hs;
    foundMatch.awayScore = as;
    foundMatch.played = true;
    var cnt = 0;
    for (var k = 0; k < foundWin.matches.length; k++) if (foundWin.matches[k].played) cnt++;
    foundWin.playedCount = cnt;
    foundWin.finished = cnt >= foundWin.matches.length;
    return makeWindowFixture(intl, foundWin, wins.indexOf(foundWin), foundMatch, foundIdx);
  }

  function checkEuroFibaOverlap(state, euroMatch, fibaMatch, opts) {
    var res = { hasOverlap: false, blockedByContract: false, canReschedule: false };
    if (!state || !euroMatch || !fibaMatch) return res;
    var dEuro = Number(euroMatch.day);
    var dFiba = Number(fibaMatch.day);
    if (!isFinite(dEuro) || !isFinite(dFiba)) return res;
    if (Math.abs(dEuro - dFiba) > 1) return res;
    var forceOverlap = Boolean(opts && opts.forceOverlap);
    if (!forceOverlap) {
      var europe = state.season && state.season.europe ? state.season.europe : null;
      var playerCompId = europe ? europe.playerCompId : null;
      if (!playerCompId && euroMatch.competition === 'euroleague') playerCompId = 'euroleague';
      if (playerCompId !== 'euroleague') return res;
      // Skip if this FIBA window already triggered an overlap dilemma
      var intlCheck = state.season && state.season.intl ? state.season.intl : null;
      if (intlCheck && Array.isArray(intlCheck.windows)) {
        for (var wc = 0; wc < intlCheck.windows.length; wc++) {
          var wCheck = intlCheck.windows[wc];
          if (!wCheck || !wCheck.overlapOffered || !Array.isArray(wCheck.matches)) continue;
          for (var mc = 0; mc < wCheck.matches.length; mc++) {
            var mtc = wCheck.matches[mc];
            if (!mtc) continue;
            var hit = (fibaMatch.matchId && String(mtc.id) === String(fibaMatch.matchId)) ||
              (toInt(mtc.day, -1) === Math.floor(dFiba) && String(mtc.opponentId) === String(fibaMatch.opponentId));
            if (hit) return res;
          }
        }
      }
      var sn = getSeasonNumber(state);
      var pTeam = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : '';
      var seed = 'overlap:' + sn + ':' + Math.floor(dEuro) + ':' + Math.floor(dFiba) + ':' + pTeam + ':' + strOr(euroMatch.opponentId, '') + ':' + strOr(fibaMatch.opponentId, '');
      var roll = hashString(seed) % 100;
      if (roll >= 18) return res;
    }
    res.hasOverlap = true;
    var clause = state.player && state.player.contract ? state.player.contract.fibaReleaseClause : null;
    if (!clause && state.player && state.player.fibaReleaseClause) clause = state.player.fibaReleaseClause;
    res.blockedByContract = (clause === 'club_priority');
    res.canReschedule = !res.blockedByContract;
    // Mark overlapOffered on the matching window (kept compact)
    try {
      var intl = state.season && state.season.intl ? state.season.intl : null;
      if (intl && Array.isArray(intl.windows)) {
        for (var w = 0; w < intl.windows.length; w++) {
          var win = intl.windows[w];
          if (!win || !Array.isArray(win.matches)) continue;
          for (var m = 0; m < win.matches.length; m++) {
            var mt = win.matches[m];
            if (!mt) continue;
            var sameMatch = (fibaMatch.matchId && String(mt.id) === String(fibaMatch.matchId)) ||
              (toInt(mt.day, -1) === Math.floor(dFiba) && String(mt.opponentId) === String(fibaMatch.opponentId));
            if (sameMatch) {
              win.overlapOffered = true;
              break;
            }
          }
        }
      }
    } catch (e) { /* ignore */ }
    return res;
  }

  // =========================================================================
  // Player match getters (Europe)
  // =========================================================================
  function getNextPlayerGroupFixture(state, compId, comp, groups, stage, maxDay) {
    if (!groups || !groups.length) return null;
    var playerTeamId = state && state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!playerTeamId) return null;
    for (var gi = 0; gi < groups.length; gi++) {
      var group = groups[gi];
      if (!group || !groupContainsTeam(group, playerTeamId)) continue;
      if (toInt(group.round, 0) >= toInt(group.totalRounds, 0)) return null;
      materializePlayerFixtures(group);
      for (var r = toInt(group.round, 0); r < group.totalRounds; r++) {
        var arr = group.fixtures && group.fixtures[r];
        if (!arr) continue;
        for (var i = 0; i < arr.length; i++) {
          var fx = arr[i];
          if (!fx || fx.played) continue;
          if (String(fx.homeId) !== playerTeamId && String(fx.awayId) !== playerTeamId) continue;
          var day = getGroupRoundDay(state, compId, comp, group, r, stage);
          if (maxDay !== null && typeof maxDay !== 'undefined' && day > maxDay) return null;
          var isHome = String(fx.homeId) === playerTeamId;
          var opp = isHome ? String(fx.awayId) : String(fx.homeId);
          var stageKey = 'group';
          if (stage === 'round16') stageKey = 'round16';
          else if (stage === 'round2') stageKey = 'round2';
          return {
            competition: compId,
            compName: compNameFor(compId),
            stageName: group.name,
            label: group.name + ' · Jogo ' + (r + 1),
            shortLabel: group.name + ' · J' + (r + 1),
            day: day,
            homeId: String(fx.homeId),
            awayId: String(fx.awayId),
            isHome: isHome,
            opponentId: opp,
            bestOf: 1,
            gameNum: 1,
            seriesScore: '',
            isElimination: false,
            isFinal: false,
            stageKey: stageKey,
            round: r,
            groupIndex: gi
          };
        }
      }
      return null;
    }
    return null;
  }

  function getNextPlayerCustomKnockoutFixture(state, compId, comp, maxDay) {
    var ko = comp && comp.knockout ? comp.knockout : null;
    if (!ko || ko.finished) return null;
    var playerTeamId = state && state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!playerTeamId) return null;
    var stage = ko.stages && ko.stages[ko.stageIndex];
    if (!stage) return null;
    var series = findPlayerSeries(stage, playerTeamId);
    if (!series) return null;
    var gameNum = series.games.length + 1;
    if (gameNum > series.bestOf) return null;
    var tg = seriesGameTeams(series, gameNum);
    var info = getStageScheduleInfo(state, compId, comp, stage);
    var day = info.baseDay + (gameNum - 1) * info.gap;
    if (maxDay !== null && typeof maxDay !== 'undefined' && day > maxDay) return null;
    var isHome = String(tg.homeId) === playerTeamId;
    var opp = isHome ? String(tg.awayId) : String(tg.homeId);
    var need = seriesWinsNeeded(series);
    var scoreStr = String(series.winsA) + '-' + String(series.winsB);
    return {
      competition: compId,
      compName: compNameFor(compId),
      stageName: stage.name,
      label: stage.name + ' · Jogo ' + gameNum + ' · ' + scoreStr,
      shortLabel: stage.name + ' · J' + gameNum,
      day: day,
      homeId: String(tg.homeId),
      awayId: String(tg.awayId),
      isHome: isHome,
      opponentId: opp,
      bestOf: toInt(series.bestOf, 1),
      gameNum: gameNum,
      seriesScore: scoreStr,
      isElimination: (series.winsA === need - 1 || series.winsB === need - 1),
      isFinal: stage.id === 'final',
      stageKey: 'knockout',
      stageIndex: ko.stageIndex,
      stageId: String(stage.id),
      seriesId: String(series.id),
      winsA: toInt(series.winsA, 0),
      winsB: toInt(series.winsB, 0)
    };
  }

  function getNextPlayerPlayinFixture(state, compId, comp, maxDay) {
    var stage = comp && comp.playin ? comp.playin : null;
    if (!stage) return null;
    var playerTeamId = state && state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!playerTeamId) return null;
    var series = findPlayerSeries(stage, playerTeamId);
    if (!series) return null;
    var gameNum = series.games.length + 1;
    var info = getStageScheduleInfo(state, compId, comp, stage);
    var day = info.baseDay + (gameNum - 1) * info.gap;
    if (maxDay !== null && typeof maxDay !== 'undefined' && day > maxDay) return null;
    var tg = seriesGameTeams(series, gameNum);
    var isHome = String(tg.homeId) === playerTeamId;
    var opp = isHome ? String(tg.awayId) : String(tg.homeId);
    var need = seriesWinsNeeded(series);
    var scoreStr = String(series.winsA) + '-' + String(series.winsB);
    return {
      competition: compId,
      compName: compNameFor(compId),
      stageName: stage.name,
      label: stage.name + ' · Jogo ' + gameNum + ' · ' + scoreStr,
      shortLabel: stage.name + ' · J' + gameNum,
      day: day,
      homeId: String(tg.homeId),
      awayId: String(tg.awayId),
      isHome: isHome,
      opponentId: opp,
      bestOf: toInt(series.bestOf, 1),
      gameNum: gameNum,
      seriesScore: scoreStr,
      isElimination: (series.winsA === need - 1 || series.winsB === need - 1),
      isFinal: false,
      stageKey: 'playin',
      stageIndex: 0,
      seriesId: String(series.id),
      winsA: toInt(series.winsA, 0),
      winsB: toInt(series.winsB, 0)
    };
  }

  function getNextPlayerEuroMatch(state, maxDay) {
    ensureState(state);
    if (!state.season.europe) initSeasonEurope(state);
    var europe = state.season.europe;
    if (!europe) return null;
    var compId = europe.playerCompId;
    if (!compId) return null;
    var comp = europe[compId];
    if (!comp || comp.phase === 'finished') return null;
    var cap = (maxDay === null || typeof maxDay === 'undefined') ? null : Number(maxDay);
    if (cap !== null && !isFinite(cap)) cap = null;

    if (compId === 'euroleague') {
      return getNextPlayerEuroLeagueMatch(state, comp, cap);
    }
    if (compId === 'eurocup') {
      if (comp.phase === 'group') return getNextPlayerGroupFixture(state, compId, comp, comp.groups, 'group', cap);
      if (comp.phase === 'knockout') return getNextPlayerCustomKnockoutFixture(state, compId, comp, cap);
      return null;
    }
    if (compId === 'fiba_bcl') {
      if (comp.phase === 'group') return getNextPlayerGroupFixture(state, compId, comp, comp.groups, 'group', cap);
      if (comp.phase === 'playin') return getNextPlayerPlayinFixture(state, compId, comp, cap);
      if (comp.phase === 'round16') return getNextPlayerGroupFixture(state, compId, comp, comp.round16Groups || [], 'round16', cap);
      if (comp.phase === 'knockout') return getNextPlayerCustomKnockoutFixture(state, compId, comp, cap);
      return null;
    }
    if (compId === 'fiba_europe_cup') {
      if (comp.phase === 'group') return getNextPlayerGroupFixture(state, compId, comp, comp.groups, 'group', cap);
      if (comp.phase === 'round2') return getNextPlayerGroupFixture(state, compId, comp, comp.round2Groups || [], 'round2', cap);
      if (comp.phase === 'knockout') return getNextPlayerCustomKnockoutFixture(state, compId, comp, cap);
      return null;
    }
    return null;
  }

  // =========================================================================
  // Europe result recording
  // =========================================================================
  function awardPlayerTrophy(state, title, compId, teamId, medal) {
    if (!state || !state.player) return;
    var p = state.player;
    if (!p.careerStats || typeof p.careerStats !== 'object') p.careerStats = {};
    if (!isFiniteNum(p.careerStats.trophies)) p.careerStats.trophies = 0;
    p.careerStats.trophies = p.careerStats.trophies + 1;
    if (!Array.isArray(p.trophyHistory)) p.trophyHistory = [];
    p.trophyHistory.push({
      season: getSeasonNumber(state),
      comp: String(compId),
      title: String(title),
      teamId: teamId !== null && typeof teamId !== 'undefined' ? String(teamId) : null,
      medal: medal || null
    });
  }

  function recordGroupPhasePlayerResult(state, compId, comp, fixture, homeScore, awayScore, simFn, groups, stage) {
    var playerTeamId = String(state.player.teamId);
    var playerGroup = null;
    for (var i = 0; i < groups.length; i++) {
      if (groupContainsTeam(groups[i], playerTeamId)) { playerGroup = groups[i]; break; }
    }
    if (!playerGroup) return { ok: false, allComplete: false, round: -1 };
    var rec = recordGroupPlayerRound(state, compId, playerGroup, fixture, homeScore, awayScore, simFn, stage);
    if (!rec.ok) return { ok: false, allComplete: groupsAllComplete(groups), round: rec.round };
    alignOtherGroups(state, compId, groups, playerGroup, rec.round, stage, simFn);
    return { ok: true, allComplete: groupsAllComplete(groups), round: rec.round, group: playerGroup };
  }

  function needEuroLeagueAiFinish(bracket) {
    if (!bracket || bracket.finished) return false;
    if (bracket.playIn && bracket.playIn.active) return true;
    var stage = bracket.stages && bracket.stages[bracket.stageIndex];
    if (!stage || !stage.length) return false;
    for (var i = 0; i < stage.length; i++) {
      if (!stage[i].finished) return true;
    }
    return false;
  }

  function getPlayerCompId(state) {
    return state && state.season && state.season.europe ? state.season.europe.playerCompId : null;
  }

  function recordEuroLeaguePlayerResult(state, comp, fixture, homeScore, awayScore, simFn) {
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    if (!playerTeamId) return null;
    if (comp.phase === 'group') {
      var rec = recordGroupPhasePlayerResult(state, 'euroleague', comp, fixture, homeScore, awayScore, simFn, comp.groups, 'group');
      if (rec.ok && rec.allComplete) {
        buildEuroLeagueKnockout(state, comp, simFn);
      }
      return { recorded: !!rec.ok, phase: comp.phase, championId: null, playerWonTitle: false };
    }
    if (comp.phase !== 'knockout') return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
    var bracket = comp.knockout;
    if (!bracket || bracket.finished) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
    var actual = null;
    try {
      if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.getNextPlayerMatch === 'function') {
        actual = NSB.systems.playoffs.getNextPlayerMatch(bracket, playerTeamId);
      }
    } catch (e) { actual = null; }
    if (!actual) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };

    var scores = normalizePlayerScores(homeScore, awayScore, true);
    var hs = scores.homeScore, as = scores.awayScore;
    if (fixture && fixture.homeId && fixture.awayId) {
      if (String(fixture.homeId) === String(actual.awayId) && String(fixture.awayId) === String(actual.homeId)) {
        hs = scores.awayScore; as = scores.homeScore;
      }
    }
    if (fixture && isFiniteNum(Number(fixture.day))) actual.day = toInt(fixture.day, actual.day);

    var self = state;
    var wrappedSim = function (h, a) {
      return callSimFn(self, simFn, h, a, 'euroleague:ko', true);
    };
    var helperRes = null;
    try {
      if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.advanceStageWithPlayerResult === 'function') {
        helperRes = NSB.systems.playoffs.advanceStageWithPlayerResult(bracket, actual, hs, as, wrappedSim);
      }
    } catch (e) {
      helperRes = null;
    }
    if (!helperRes) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };

    var nextAfter = null;
    try {
      nextAfter = NSB.systems.playoffs && NSB.systems.playoffs.getNextPlayerMatch ? NSB.systems.playoffs.getNextPlayerMatch(bracket, playerTeamId) : null;
    } catch (e2) { nextAfter = null; }
    var inPlayinStep = bracket.playIn && bracket.playIn.active;
    if (!bracket.finished && !nextAfter && needEuroLeagueAiFinish(bracket) &&
        (!helperRes.stageAdvanced || helperRes.playerStillAlive || inPlayinStep)) {
      try {
        if (NSB.systems.playoffs && typeof NSB.systems.playoffs.advanceAiOnlyStage === 'function') {
          NSB.systems.playoffs.advanceAiOnlyStage(bracket, wrappedSim);
        }
      } catch (e3) { /* ignore */ }
    }
    var won = false;
    if (bracket.finished) {
      var wasFinished = comp.phase === 'finished';
      comp.phase = 'finished';
      comp.championId = bracket.championId || null;
      comp.runnerUpId = bracket.runnerUpId || null;
      clearFixtures(comp.groups);
      if (!wasFinished && comp.championId && String(comp.championId) === playerTeamId && getPlayerCompId(state) === 'euroleague') {
        awardPlayerTrophy(state, compNameFor('euroleague') + ' · Campeão', 'euroleague', playerTeamId, null);
        won = true;
      }
    }
    return { recorded: true, phase: comp.phase, championId: comp.championId || null, playerWonTitle: won };
  }

  function recordCustomKnockoutPlayerResult(state, compId, comp, fixture, homeScore, awayScore, simFn) {
    var ko = comp.knockout;
    if (!ko || ko.finished) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
    var stage = ko.stages && ko.stages[ko.stageIndex];
    if (!stage) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
    var playerTeamId = String(state.player.teamId);
    var res = recordSeriesStagePlayerRound(state, compId, comp, stage, fixture, homeScore, awayScore, simFn, compId + ':' + stage.id);
    if (!res) return { recorded: false, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
    if (res.stageFinished) {
      var guard = 0;
      while (!ko.finished && guard++ < 8) {
        var stageNow = ko.stages[ko.stageIndex];
        if (!stageNow || !stageAllFinished(stageNow)) break;
        advanceCustomKnockoutStage(state, compId, comp, simFn);
      }
    }
    // Trophy award is finalised by the caller once comp.phase changed to 'finished'
    return { recorded: true, phase: comp.phase, championId: comp.championId || null, playerWonTitle: false };
  }

  function recordPlayerEuroResult(state, fixture, homeScore, awayScore, simFn) {
    ensureState(state);
    if (!state.season.europe) initSeasonEurope(state);
    var europe = state.season.europe;
    if (!europe || !fixture) return null;
    var compId = fixture.competition;
    if (!compId || COMP_IDS.indexOf(compId) < 0) compId = europe.playerCompId;
    if (!compId) return null;
    var comp = europe[compId];
    if (!comp) return null;
    var beforePhase = comp.phase;
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    var summary = { recorded: false, competition: compId, phaseBefore: beforePhase, phaseAfter: beforePhase, championId: null, playerWonTitle: false };

    if (compId === 'euroleague') {
      var rEL = recordEuroLeaguePlayerResult(state, comp, fixture, homeScore, awayScore, simFn);
      summary = {
        recorded: !!(rEL && rEL.recorded),
        competition: compId,
        phaseBefore: beforePhase,
        phaseAfter: (rEL && rEL.phase) || comp.phase,
        phase: (rEL && rEL.phase) || comp.phase,
        championId: (rEL && rEL.championId) || comp.championId || null,
        playerWonTitle: !!(rEL && rEL.playerWonTitle)
      };
    } else if (compId === 'eurocup') {
      if (comp.phase === 'group') {
        var recEC = recordGroupPhasePlayerResult(state, 'eurocup', comp, fixture, homeScore, awayScore, simFn, comp.groups, 'group');
        if (recEC.ok && recEC.allComplete) buildEuroCupKnockout(state, comp, simFn);
        summary = { recorded: !!recEC.ok, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'knockout') {
        var rEC = recordCustomKnockoutPlayerResult(state, 'eurocup', comp, fixture, homeScore, awayScore, simFn);
        if (beforePhase !== 'finished' && comp.phase === 'finished' && comp.championId && String(comp.championId) === playerTeamId && getPlayerCompId(state) === compId) {
          awardPlayerTrophy(state, compNameFor(compId) + ' · Campeão', compId, playerTeamId, null);
          rEC.playerWonTitle = true;
        }
        summary = { recorded: rEC.recorded, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: comp.championId || null, playerWonTitle: !!rEC.playerWonTitle };
      }
    } else if (compId === 'fiba_bcl') {
      if (comp.phase === 'group') {
        var recG = recordGroupPhasePlayerResult(state, 'fiba_bcl', comp, fixture, homeScore, awayScore, simFn, comp.groups, 'group');
        if (recG.ok && recG.allComplete) buildBCLPlayin(state, comp, simFn);
        summary = { recorded: !!recG.ok, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'playin') {
        var rPI = recordSeriesStagePlayerRound(state, 'fiba_bcl', comp, comp.playin, fixture, homeScore, awayScore, simFn, 'fiba_bcl:playin');
        if (rPI && rPI.stageFinished) buildBCLRound16(state, comp, simFn);
        summary = { recorded: !!rPI, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'round16') {
        var recR16 = recordGroupPhasePlayerResult(state, 'fiba_bcl', comp, fixture, homeScore, awayScore, simFn, comp.round16Groups || [], 'round16');
        if (recR16.ok && recR16.allComplete) buildBCLKnockout(state, comp, simFn);
        summary = { recorded: !!recR16.ok, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'knockout') {
        var rBCL = recordCustomKnockoutPlayerResult(state, 'fiba_bcl', comp, fixture, homeScore, awayScore, simFn);
        if (beforePhase !== 'finished' && comp.phase === 'finished' && comp.championId && String(comp.championId) === playerTeamId && getPlayerCompId(state) === compId) {
          awardPlayerTrophy(state, compNameFor(compId) + ' · Campeão', compId, playerTeamId, null);
          rBCL.playerWonTitle = true;
        }
        summary = { recorded: rBCL.recorded, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: comp.championId || null, playerWonTitle: !!rBCL.playerWonTitle };
      }
    } else if (compId === 'fiba_europe_cup') {
      if (comp.phase === 'group') {
        var recFG = recordGroupPhasePlayerResult(state, 'fiba_europe_cup', comp, fixture, homeScore, awayScore, simFn, comp.groups, 'group');
        if (recFG.ok && recFG.allComplete) buildFECRound2(state, comp, simFn);
        summary = { recorded: !!recFG.ok, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'round2') {
        var recFR2 = recordGroupPhasePlayerResult(state, 'fiba_europe_cup', comp, fixture, homeScore, awayScore, simFn, comp.round2Groups || [], 'round2');
        if (recFR2.ok && recFR2.allComplete) buildFECKnockout(state, comp, simFn);
        summary = { recorded: !!recFR2.ok, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: null, playerWonTitle: false };
      } else if (comp.phase === 'knockout') {
        var rFEC = recordCustomKnockoutPlayerResult(state, 'fiba_europe_cup', comp, fixture, homeScore, awayScore, simFn);
        if (beforePhase !== 'finished' && comp.phase === 'finished' && comp.championId && String(comp.championId) === playerTeamId && getPlayerCompId(state) === compId) {
          awardPlayerTrophy(state, compNameFor(compId) + ' · Campeão', compId, playerTeamId, null);
          rFEC.playerWonTitle = true;
        }
        summary = { recorded: rFEC.recorded, competition: compId, phaseBefore: beforePhase, phaseAfter: comp.phase, championId: comp.championId || null, playerWonTitle: !!rFEC.playerWonTitle };
      }
    }
    return summary;
  }

  // =========================================================================
  // Advance Europe to day (AI only, never player's unplayed match)
  // =========================================================================
  function getNextPlayerEuroLeagueMatchRaw(state, comp, playerTeamId) {
    var bracket = comp && comp.knockout ? comp.knockout : null;
    if (!bracket || bracket.finished) return null;
    try {
      if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.getNextPlayerMatch === 'function') {
        return NSB.systems.playoffs.getNextPlayerMatch(bracket, playerTeamId);
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function advanceEuroLeagueAiStep(state, comp, simFn) {
    var bracket = comp.knockout;
    if (!bracket || bracket.finished) return;
    var self = state;
    var wrappedSim = function (h, a) {
      return callSimFn(self, simFn, h, a, 'euroleague:ko', true);
    };
    try {
      if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.advanceAiOnlyStage === 'function') {
        NSB.systems.playoffs.advanceAiOnlyStage(bracket, wrappedSim);
      } else if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.simulateBracketComplete === 'function') {
        NSB.systems.playoffs.simulateBracketComplete(bracket, wrappedSim);
      }
    } catch (e) { /* ignore */ }
    if (bracket.finished) {
      comp.phase = 'finished';
      comp.championId = bracket.championId || null;
      comp.runnerUpId = bracket.runnerUpId || null;
      clearFixtures(comp.groups);
    }
  }

  function advanceCompToDay(state, compId, comp, targetDay, simFn) {
    if (!comp) return;
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    var playerCompId = getPlayerCompId(state);
    var guard = 0;
    while (guard++ < 60) {
      var phase = comp.phase;
      if (phase === 'finished') break;
      if (phase === 'group' || phase === 'round2' || phase === 'round16') {
        var info = activeGroupsInfo(compId, comp);
        if (!info) break;
        var all = advanceGroupsByDay(state, compId, comp, info.groups, info.stage, targetDay, simFn);
        if (all) {
          var newPhase = handleGroupsComplete(state, compId, comp, simFn);
          if (newPhase === phase) break;
          continue;
        }
        break;
      }
      if (phase === 'playin' && compId === 'fiba_bcl') {
        if (comp.playin && hasPlayerInStage(comp.playin, playerTeamId)) break;
        var piInfo = getStageScheduleInfo(state, compId, comp, comp.playin);
        if (targetDay < piInfo.endDay) break;
        simulateSeriesStageAll(state, compId, comp, comp.playin, simFn, 'fiba_bcl:playin');
        buildBCLRound16(state, comp, simFn);
        continue;
      }
      if (phase === 'knockout') {
        if (compId === 'euroleague') {
          var br = comp.knockout;
          if (!br) break;
          if (br.finished) {
            comp.phase = 'finished';
            comp.championId = br.championId || null;
            comp.runnerUpId = br.runnerUpId || null;
            clearFixtures(comp.groups);
            break;
          }
          var hasPlayer = (playerCompId === 'euroleague' && playerTeamId) ? getNextPlayerEuroLeagueMatchRaw(state, comp, playerTeamId) : null;
          if (hasPlayer) break;
          var stepDay = nextEuroLeagueStepDay(br);
          if (targetDay < stepDay) break;
          advanceEuroLeagueAiStep(state, comp, simFn);
          continue;
        }
        var ko = comp.knockout;
        if (!ko) break;
        if (ko.finished) {
          syncCompFinished(state, compId, comp);
          break;
        }
        if (playerCompId === compId && playerTeamId) {
          var activeStage = ko.stages && ko.stages[ko.stageIndex];
          if (activeStage && findPlayerSeries(activeStage, playerTeamId)) break;
        }
        var stage = ko.stages && ko.stages[ko.stageIndex];
        if (!stage) break;
        var sInfo = getStageScheduleInfo(state, compId, comp, stage);
        if (targetDay < sInfo.endDay) break;
        simulateSeriesStageAll(state, compId, comp, stage, simFn, compId + ':' + stage.id);
        advanceCustomKnockoutStage(state, compId, comp, simFn);
        continue;
      }
      break;
    }
  }

  function advanceEuropeToDay(state, targetDay, simFn) {
    ensureState(state);
    if (!state.season.europe) initSeasonEurope(state);
    var europe = state.season.europe;
    if (!europe) return null;
    var day = toNum(targetDay, 0);
    for (var i = 0; i < COMP_IDS.length; i++) {
      var cid = COMP_IDS[i];
      advanceCompToDay(state, cid, europe[cid], day, simFn);
    }
    return europe;
  }

  // =========================================================================
  // Summer FIBA tournament
  // =========================================================================
  function getPlayerStars(state) {
    var p = state && state.player ? state.player : {};
    if (isFiniteNum(p.stars)) return p.stars;
    try {
      if (NSB.core && typeof NSB.core.getStarRating === 'function') {
        var s = NSB.core.getStarRating(state);
        if (isFiniteNum(s)) return s;
      }
    } catch (e) { /* ignore */ }
    try {
      if (NSB.core && typeof NSB.core.getPlayerOvr === 'function') {
        var ovr = NSB.core.getPlayerOvr(state);
        if (isFiniteNum(ovr)) return ovr / 30;
      }
    } catch (e2) { /* ignore */ }
    return 1.8;
  }

  function sortTeamsByRating(teams) {
    return teams.slice().sort(function (a, b) {
      var ra = toNum(a.rating, 0), rb = toNum(b.rating, 0);
      if (rb !== ra) return rb - ra;
      var ia = String(a.id), ib = String(b.id);
      return ia < ib ? -1 : (ia > ib ? 1 : 0);
    });
  }

  function selectSummerTeams(state, summerType) {
    var all = getAllNationalTeams();
    var playerNat = getPlayerNationalTeam(state);
    var playerNatId = playerNat ? String(playerNat.id) : null;
    var def = SUMMER_DEFS[summerType];
    var selected = [];
    var i;
    if (summerType === 'fiba_eurobasket') {
      var europeans = all.filter(function (t) { return t.european === true; });
      selected = sortTeamsByRating(europeans);
    } else {
      var sorted = sortTeamsByRating(all);
      var take = def ? def.teamCount : 16;
      selected = sorted.slice(0, take);
      if (playerNatId) {
        var has = false;
        for (i = 0; i < selected.length; i++) if (String(selected[i].id) === playerNatId) { has = true; break; }
        if (!has) {
          // Replace lowest-rated selected team with player's nation
          selected = selected.slice(0, Math.max(0, take - 1));
          var pteam = findFibaTeamByIdExact(playerNatId);
          if (pteam) selected.push(pteam);
          selected = sortTeamsByRating(selected).slice(0, take);
        }
      }
    }
    return selected;
  }

  function makeSummerGroups(state, teams, groupCount, summerType) {
    var ids = teams.map(function (t) { return String(t.id); });
    var seedBase = seedFor(state, 'summer:' + summerType);
    var names = [];
    for (var i = 0; i < groupCount; i++) names.push('Grupo ' + String.fromCharCode(65 + i));
    // Use draw without player fixtures (summer keeps no fixtures)
    return drawGroups(ids, groupCount, names, 1, seedBase, null, null, null);
  }

  function summerGroupDay(round) {
    return 260 + toInt(round, 0) * 2;
  }

  function summerStageInfo(stage) {
    var id = stage && stage.id ? String(stage.id) : '';
    if (id === 'qf') return { baseDay: 267, gap: 1, bestOf: 1, endDay: 267 };
    if (id === 'sf') return { baseDay: 269, gap: 1, bestOf: 1, endDay: 269 };
    if (id === 'final') return { baseDay: 271, gap: 1, bestOf: 1, endDay: 271 };
    return { baseDay: 267, gap: 1, bestOf: 1, endDay: 267 };
  }

  function simulateSummerGroupRound(state, t, group, round, simFn) {
    if (!group) return false;
    var r = toInt(round, -1);
    if (r < 0 || r >= group.totalRounds || group.round > r) return false;
    var pairs = pairingsForGroup(group, r);
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      var res = callSimFn(state, simFn, p.homeId, p.awayId, 'summer:' + String(t.id) + ':' + group.name + ':' + r, true);
      applyResultToStandings(group, p.homeId, p.awayId, res.homeScore, res.awayScore);
    }
    group.round = r + 1;
    sortStandings(group);
    return true;
  }

  function buildSummerQualifiers(t) {
    var groups = t.groups || [];
    var winners = [];
    var runners = [];
    var thirds = [];
    var i;
    for (i = 0; i < groups.length; i++) {
      var st = groups[i].standings;
      if (st[0]) winners.push(st[0]);
      if (st[1]) runners.push(st[1]);
      if (st[2]) thirds.push(st[2]);
    }
    winners.sort(compareStandings);
    runners.sort(compareStandings);
    thirds.sort(compareStandings);
    var seeds = [];
    var wIds = winners.map(function (r) { return String(r.teamId); });
    var rIds = runners.map(function (r) { return String(r.teamId); });
    var tIds = thirds.map(function (r) { return String(r.teamId); });
    if (groups.length === 4) {
      // 16 teams -> top 2 from each group = 8
      seeds = wIds.concat(rIds);
    } else {
      // 12 teams -> 3 winners + 3 runners-up + best 2 third-placed = 8
      seeds = wIds.concat(rIds).concat(tIds.slice(0, 2));
    }
    return seeds.slice(0, 8);
  }

  function buildSummerKnockout(state, t) {
    var seeds = buildSummerQualifiers(t);
    while (seeds.length < 8) seeds.push(null);
    var qfPairings = [
      [seeds[0], seeds[7]],
      [seeds[3], seeds[4]],
      [seeds[1], seeds[6]],
      [seeds[2], seeds[5]]
    ];
    var matches = [];
    for (var i = 0; i < qfPairings.length; i++) {
      if (!qfPairings[i][0] || !qfPairings[i][1]) continue;
      matches.push({
        id: 'qf-' + i,
        homeId: String(qfPairings[i][0]),
        awayId: String(qfPairings[i][1]),
        played: false,
        homeScore: null,
        awayScore: null,
        winnerId: null
      });
    }
    t.bracket = {
      stageIndex: 0,
      stages: [{ id: 'qf', name: 'Quartos-de-Final', matches: matches }],
      finished: false,
      championId: null,
      runnerUpId: null
    };
    t.phase = 'knockout';
  }

  function makeSummerMatch(id, homeId, awayId) {
    return {
      id: String(id),
      homeId: String(homeId),
      awayId: String(awayId),
      played: false,
      homeScore: null,
      awayScore: null,
      winnerId: null
    };
  }

  function buildSummerNextStage(state, t) {
    var br = t.bracket;
    if (!br || br.finished) return false;
    var stage = br.stages[br.stageIndex];
    if (!stage) return false;
    var i;
    for (i = 0; i < stage.matches.length; i++) {
      if (!stage.matches[i].played) return false;
    }
    var w = function (idx) { return stage.matches[idx] ? String(stage.matches[idx].winnerId) : null; };
    if (stage.id === 'qf') {
      var sfMatches = [
        makeSummerMatch('sf-0', w(0), w(1)),
        makeSummerMatch('sf-1', w(2), w(3))
      ].filter(function (m) { return m.homeId && m.awayId && m.homeId !== 'null' && m.awayId !== 'null'; });
      br.stages.push({ id: 'sf', name: 'Meias-Finais', matches: sfMatches });
      br.stageIndex = br.stages.length - 1;
      return true;
    }
    if (stage.id === 'sf') {
      var finalMatch = makeSummerMatch('final-0', w(0), w(1));
      if (finalMatch.homeId && finalMatch.awayId && finalMatch.homeId !== 'null' && finalMatch.awayId !== 'null') {
        br.stages.push({ id: 'final', name: 'FINAL', matches: [finalMatch] });
        br.stageIndex = br.stages.length - 1;
        return true;
      }
      return false;
    }
    if (stage.id === 'final') {
      var fm = stage.matches[0];
      var champ = fm && fm.winnerId ? String(fm.winnerId) : null;
      var runner = fm ? (champ === fm.homeId ? fm.awayId : fm.homeId) : null;
      br.finished = true;
      br.championId = champ;
      br.runnerUpId = runner ? String(runner) : null;
      t.championId = champ;
      t.runnerUpId = runner ? String(runner) : null;
      t.phase = 'finished';
      return true;
    }
    return false;
  }

  function simulateSummerRest(state, t, simFn) {
    if (!t) return;
    var guard = 0;
    while (guard++ < 80) {
      if (t.phase === 'finished' && t.bracket && t.bracket.finished) break;
      if (!t.bracket) {
        var groupsDone = true;
        for (var g = 0; g < t.groups.length; g++) {
          if (t.groups[g].round < t.groups[g].totalRounds) { groupsDone = false; break; }
        }
        if (!groupsDone) {
          for (var g2 = 0; g2 < t.groups.length; g2++) {
            var grp = t.groups[g2];
            var gg = 0;
            while (grp.round < grp.totalRounds && gg++ < 10) simulateSummerGroupRound(state, t, grp, grp.round, simFn);
          }
          continue;
        }
        buildSummerKnockout(state, t);
        continue;
      }
      var br = t.bracket;
      if (br.finished) { t.phase = 'finished'; break; }
      var stage = br.stages[br.stageIndex];
      if (!stage) break;
      var info = summerStageInfo(stage);
      for (var m = 0; m < stage.matches.length; m++) {
        var mt = stage.matches[m];
        if (mt.played) continue;
        var res = callSimFn(state, simFn, mt.homeId, mt.awayId, 'summer:' + String(t.id) + ':' + stage.id + ':' + m, true);
        mt.homeScore = res.homeScore;
        mt.awayScore = res.awayScore;
        mt.played = true;
        mt.winnerId = res.homeScore > res.awayScore ? mt.homeId : mt.awayId;
      }
      buildSummerNextStage(state, t);
      if (t.phase === 'finished') break;
    }
  }

  function startSummerTournament(state, simFn) {
    ensureState(state);
    if (!state.season.intl) initSeasonFiba(state);
    var intl = state.season.intl;
    if (!intl) return null;
    if (!intl.summerType) {
      intl.summerTournament = null;
      return null;
    }
    if (intl.summerTournament && typeof intl.summerTournament === 'object') return intl.summerTournament;
    var def = SUMMER_DEFS[intl.summerType];
    if (!def) {
      intl.summerTournament = null;
      return null;
    }
    var playerNat = getPlayerNationalTeam(state);
    var playerNatId = playerNat ? String(playerNat.id) : null;
    var selected = selectSummerTeams(state, intl.summerType);
    var groups = makeSummerGroups(state, selected, def.groupCount, intl.summerType);
    var inField = false;
    for (var i = 0; i < groups.length; i++) {
      if (playerNatId && groupContainsTeam(groups[i], playerNatId)) { inField = true; break; }
    }
    var stars = getPlayerStars(state);
    var calledUp = inField && stars >= 2.2;
    var sn = getSeasonNumber(state);
    var t = {
      id: intl.summerType,
      compName: def.compName,
      shortName: def.shortName,
      season: sn,
      playerTeamId: playerNatId,
      playerCalledUp: !!calledUp,
      phase: 'group',
      groups: groups,
      bracket: null,
      championId: null,
      runnerUpId: null,
      playerMedal: null
    };
    intl.summerTournament = t;
    if (!calledUp) {
      simulateSummerRest(state, t, typeof simFn === 'function' ? simFn : null);
      t.phase = 'finished';
    }
    return t;
  }

  function getNextPlayerSummerMatch(state) {
    ensureState(state);
    if (!state.season.intl) initSeasonFiba(state);
    var intl = state.season.intl;
    if (!intl || !intl.summerTournament) return null;
    var t = intl.summerTournament;
    if (!t || !t.playerCalledUp || t.phase === 'finished') return null;
    var playerTeamId = t.playerTeamId ? String(t.playerTeamId) : null;
    if (!playerTeamId) return null;
    if (t.phase === 'group') {
      var group = null;
      var gIdx = -1;
      for (var i = 0; i < t.groups.length; i++) {
        if (groupContainsTeam(t.groups[i], playerTeamId)) { group = t.groups[i]; gIdx = i; break; }
      }
      if (!group) return null;
      if (group.round >= group.totalRounds) return null;
      var round = group.round;
      var pairs = pairingsForGroup(group, round);
      for (var p = 0; p < pairs.length; p++) {
        var pair = pairs[p];
        if (String(pair.homeId) !== playerTeamId && String(pair.awayId) !== playerTeamId) continue;
        var isHome = String(pair.homeId) === playerTeamId;
        var opp = isHome ? String(pair.awayId) : String(pair.homeId);
        return {
          competition: t.id,
          compName: t.compName,
          stageName: group.name,
          label: group.name + ' · Jogo ' + (round + 1),
          shortLabel: group.name + ' · J' + (round + 1),
          day: summerGroupDay(round),
          homeId: String(pair.homeId),
          awayId: String(pair.awayId),
          isHome: isHome,
          opponentId: opp,
          bestOf: 1,
          gameNum: 1,
          seriesScore: '',
          isElimination: false,
          isFinal: false,
          stage: 'group',
          round: round,
          groupIndex: gIdx
        };
      }
      return null;
    }
    if (t.phase === 'knockout') {
      var br = t.bracket;
      if (!br || br.finished) return null;
      var stage = br.stages[br.stageIndex];
      if (!stage) return null;
      for (var m = 0; m < stage.matches.length; m++) {
        var mt = stage.matches[m];
        if (!mt || mt.played) continue;
        if (String(mt.homeId) !== playerTeamId && String(mt.awayId) !== playerTeamId) continue;
        var isHomeK = String(mt.homeId) === playerTeamId;
        var oppK = isHomeK ? String(mt.awayId) : String(mt.homeId);
        var info = summerStageInfo(stage);
        return {
          competition: t.id,
          compName: t.compName,
          stageName: stage.name,
          label: stage.name + ' · ' + (br.stageIndex + 1),
          shortLabel: stage.name,
          day: info.baseDay,
          homeId: String(mt.homeId),
          awayId: String(mt.awayId),
          isHome: isHomeK,
          opponentId: oppK,
          bestOf: 1,
          gameNum: 1,
          seriesScore: '',
          isElimination: true,
          isFinal: stage.id === 'final',
          stage: 'knockout',
          stageId: String(stage.id),
          stageIndex: br.stageIndex,
          matchId: String(mt.id)
        };
      }
      return null;
    }
    return null;
  }

  function awardSummerMedal(state, t, medal) {
    if (!t || !t.playerCalledUp) return;
    if (t.playerMedal === medal) return;
    t.playerMedal = medal;
    var label = medal === 'gold' ? 'Medalha de Ouro' : (medal === 'silver' ? 'Medalha de Prata' : 'Medalha de Bronze');
    awardPlayerTrophy(state, label + ' · ' + t.compName, t.id, t.playerTeamId, medal);
  }

  function recordPlayerSummerResult(state, fixture, homeScore, awayScore, simFn) {
    ensureState(state);
    if (!state.season.intl) initSeasonFiba(state);
    var intl = state.season.intl;
    if (!intl || !intl.summerTournament) return null;
    var t = intl.summerTournament;
    if (!t || !t.playerCalledUp || t.phase === 'finished' || !fixture) return null;
    var playerTeamId = t.playerTeamId ? String(t.playerTeamId) : null;
    if (!playerTeamId) return null;
    var scores = normalizePlayerScores(homeScore, awayScore, true);

    if (t.phase === 'group') {
      var group = null, gIdx = -1;
      for (var i = 0; i < t.groups.length; i++) {
        if (groupContainsTeam(t.groups[i], playerTeamId)) { group = t.groups[i]; gIdx = i; break; }
      }
      if (!group) return null;
      var round = fixture && isFiniteNum(Number(fixture.round)) ? toInt(fixture.round, group.round) : group.round;
      if (round < 0) round = 0;
      if (round >= group.totalRounds) round = group.totalRounds - 1;
      if (round < group.round) return null;
      var pairs = pairingsForGroup(group, round);
      var playerPair = null;
      for (var p = 0; p < pairs.length; p++) {
        if (String(pairs[p].homeId) === playerTeamId || String(pairs[p].awayId) === playerTeamId) { playerPair = pairs[p]; break; }
      }
      if (!playerPair) return null;
      var hs = scores.homeScore, as = scores.awayScore;
      if (fixture && fixture.homeId && fixture.awayId) {
        if (String(fixture.homeId) === String(playerPair.awayId) && String(fixture.awayId) === String(playerPair.homeId)) {
          hs = scores.awayScore; as = scores.homeScore;
        }
      }
      // Apply player's match in their group
      applyResultToStandings(group, playerPair.homeId, playerPair.awayId, hs, as);
      // Simulate other matches of the same round in player's group
      for (var q = 0; q < pairs.length; q++) {
        var op = pairs[q];
        if (op === playerPair || (String(op.homeId) === String(playerPair.homeId) && String(op.awayId) === String(playerPair.awayId))) continue;
        var res = callSimFn(state, simFn, op.homeId, op.awayId, 'summer:' + String(t.id) + ':' + group.name + ':' + round, true);
        applyResultToStandings(group, op.homeId, op.awayId, res.homeScore, res.awayScore);
      }
      if (group.round <= round) group.round = round + 1;
      sortStandings(group);
      // Advance other groups to the same round
      for (var g = 0; g < t.groups.length; g++) {
        var grp = t.groups[g];
        if (!grp || grp === group) continue;
        var guard = 0;
        while (grp.round <= round && grp.round < grp.totalRounds && guard++ < 10) {
          simulateSummerGroupRound(state, t, grp, grp.round, simFn);
        }
      }
      var allDone = true;
      for (var gd = 0; gd < t.groups.length; gd++) {
        if (t.groups[gd].round < t.groups[gd].totalRounds) { allDone = false; break; }
      }
      var playerQualified = false;
      if (allDone) {
        buildSummerKnockout(state, t);
        var br0 = t.bracket;
        var st0 = br0 && br0.stages && br0.stages[br0.stageIndex];
        if (st0 && st0.matches) {
          for (var mm = 0; mm < st0.matches.length; mm++) {
            var mt0 = st0.matches[mm];
            if (String(mt0.homeId) === playerTeamId || String(mt0.awayId) === playerTeamId) { playerQualified = true; break; }
          }
        }
        if (!playerQualified) {
          simulateSummerRest(state, t, simFn);
          t.phase = 'finished';
        }
      }
      return { recorded: true, phase: t.phase, playerQualified: playerQualified || !allDone, championId: t.championId || null, medal: t.playerMedal || null };
    }

    if (t.phase === 'knockout') {
      var br = t.bracket;
      if (!br || br.finished) return null;
      var stage = br.stages[br.stageIndex];
      if (!stage) return null;
      var playerMatch = null;
      for (var m = 0; m < stage.matches.length; m++) {
        var mt = stage.matches[m];
        if (!mt || mt.played) continue;
        if (String(mt.homeId) === playerTeamId || String(mt.awayId) === playerTeamId) { playerMatch = mt; break; }
      }
      if (!playerMatch) {
        simulateSummerRest(state, t, simFn);
        return { recorded: false, phase: t.phase, championId: t.championId || null, medal: t.playerMedal || null };
      }
      var hsK = scores.homeScore, asK = scores.awayScore;
      if (fixture && fixture.homeId && fixture.awayId) {
        if (String(fixture.homeId) === String(playerMatch.awayId) && String(fixture.awayId) === String(playerMatch.homeId)) {
          hsK = scores.awayScore; asK = scores.homeScore;
        }
      }
      if (hsK === asK) hsK += 1;
      playerMatch.homeScore = hsK;
      playerMatch.awayScore = asK;
      playerMatch.played = true;
      playerMatch.winnerId = hsK > asK ? String(playerMatch.homeId) : String(playerMatch.awayId);
      var playerWonMatch = playerMatch.winnerId === playerTeamId;
      // Simulate other matches in this stage
      for (var mm2 = 0; mm2 < stage.matches.length; mm2++) {
        var om = stage.matches[mm2];
        if (!om || om.played) continue;
        var ores = callSimFn(state, simFn, om.homeId, om.awayId, 'summer:' + String(t.id) + ':' + stage.id + ':' + mm2, true);
        om.homeScore = ores.homeScore;
        om.awayScore = ores.awayScore;
        om.played = true;
        om.winnerId = ores.homeScore > ores.awayScore ? String(om.homeId) : String(om.awayId);
      }
      if (stage.id === 'final') {
        var fm = stage.matches[0];
        var champ = String(fm.winnerId);
        var runner = champ === String(fm.homeId) ? String(fm.awayId) : String(fm.homeId);
        br.finished = true;
        br.championId = champ;
        br.runnerUpId = runner;
        t.championId = champ;
        t.runnerUpId = runner;
        t.phase = 'finished';
        if (playerWonMatch) awardSummerMedal(state, t, 'gold');
        else awardSummerMedal(state, t, 'silver');
        return { recorded: true, phase: t.phase, championId: t.championId, medal: t.playerMedal };
      }
      // QF or SF finished -> build next stage
      buildSummerNextStage(state, t);
      if (!playerWonMatch) {
        // Player eliminated; if SF loss -> bronze
        if (stage.id === 'sf') awardSummerMedal(state, t, 'bronze');
        simulateSummerRest(state, t, simFn);
        t.phase = 'finished';
        // Ensure SF loser medal wasn't overwritten; simulateSummerRest doesn't award
        return { recorded: true, phase: t.phase, championId: t.championId || null, medal: t.playerMedal || null };
      }
      return { recorded: true, phase: t.phase, championId: t.championId || null, medal: t.playerMedal || null };
    }
    return null;
  }

  // =========================================================================
  // Finalize all Europe + history entry
  // =========================================================================
  function forceFinishComp(state, compId, comp, simFn) {
    if (!comp) return;
    var guard = 0;
    while (guard++ < 80) {
      var phase = comp.phase;
      if (phase === 'finished') break;
      if (phase === 'group' || phase === 'round2' || phase === 'round16') {
        var info = activeGroupsInfo(compId, comp);
        if (!info) break;
        forceFinishGroups(state, compId, comp, info.groups, info.stage, simFn);
        var newPhase = handleGroupsComplete(state, compId, comp, simFn);
        if (newPhase === phase) break;
        continue;
      }
      if (phase === 'playin' && compId === 'fiba_bcl') {
        simulateSeriesStageAll(state, compId, comp, comp.playin, simFn, 'fiba_bcl:playin');
        buildBCLRound16(state, comp, simFn);
        continue;
      }
      if (phase === 'knockout') {
        if (compId === 'euroleague') {
          var br = comp.knockout;
          if (!br) { comp.phase = 'finished'; break; }
          if (!br.finished) {
            var self = state;
            var wrappedSim = function (h, a) { return callSimFn(self, simFn, h, a, 'euroleague:ko', true); };
            try {
              if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.simulateBracketComplete === 'function') {
                NSB.systems.playoffs.simulateBracketComplete(br, wrappedSim);
              }
            } catch (e) { /* ignore */ }
            if (!br.finished) {
              var aiGuard = 0;
              while (!br.finished && aiGuard++ < 20) {
                try {
                  if (NSB.systems && NSB.systems.playoffs && typeof NSB.systems.playoffs.advanceAiOnlyStage === 'function') {
                    NSB.systems.playoffs.advanceAiOnlyStage(br, wrappedSim);
                  } else break;
                } catch (e2) { break; }
              }
            }
          }
          comp.phase = 'finished';
          comp.championId = br.championId || null;
          comp.runnerUpId = br.runnerUpId || null;
          clearFixtures(comp.groups);
          break;
        }
        var ko = comp.knockout;
        if (!ko) { comp.phase = 'finished'; break; }
        if (!ko.finished) {
          var kGuard = 0;
          while (!ko.finished && kGuard++ < 20) {
            var stage = ko.stages && ko.stages[ko.stageIndex];
            if (!stage) break;
            simulateSeriesStageAll(state, compId, comp, stage, simFn, compId + ':' + stage.id);
            if (!advanceCustomKnockoutStage(state, compId, comp, simFn)) break;
          }
        }
        syncCompFinished(state, compId, comp);
        break;
      }
      break;
    }
  }

  function finalizeAllEurope(state, simFn) {
    ensureState(state);
    if (!state.season.europe) initSeasonEurope(state);
    if (!state.season.intl) initSeasonFiba(state);
    var europe = state.season.europe;
    var playerTeamId = state.player && state.player.teamId !== null && typeof state.player.teamId !== 'undefined' ? String(state.player.teamId) : null;
    var playerCompId = getPlayerCompId(state);
    var i;
    for (i = 0; i < COMP_IDS.length; i++) {
      var cid = COMP_IDS[i];
      var comp = europe[cid];
      if (!comp) continue;
      var before = comp.phase;
      if (before !== 'finished') {
        forceFinishComp(state, cid, comp, simFn);
        if (comp.phase === 'finished' && comp.championId && playerTeamId && playerCompId === cid && String(comp.championId) === playerTeamId) {
          awardPlayerTrophy(state, compNameFor(cid) + ' · Campeão', cid, playerTeamId, null);
        }
      }
      if (comp.phase !== 'finished') {
        comp.phase = 'finished';
      }
      clearGroupFixturesForComp(comp);
    }
    var intl = state.season.intl;
    if (intl && intl.summerType) {
      if (!intl.summerTournament) startSummerTournament(state);
      var st = intl.summerTournament;
      if (st && st.phase !== 'finished') {
        simulateSummerRest(state, st, simFn);
        st.phase = 'finished';
      }
    }
    var summerType = intl && intl.summerType ? intl.summerType : null;
    var summerWinner = null;
    if (intl && intl.summerTournament && intl.summerTournament.championId) summerWinner = String(intl.summerTournament.championId);
    var entry = {
      season: getSeasonNumber(state),
      euroleague: europe.euroleague && europe.euroleague.championId ? String(europe.euroleague.championId) : null,
      eurocup: europe.eurocup && europe.eurocup.championId ? String(europe.eurocup.championId) : null,
      bcl: europe.fiba_bcl && europe.fiba_bcl.championId ? String(europe.fiba_bcl.championId) : null,
      fec: europe.fiba_europe_cup && europe.fiba_europe_cup.championId ? String(europe.fiba_europe_cup.championId) : null,
      summerType: summerType,
      summerWinner: summerWinner
    };
    var hist = state.world.history.euroWinnersBySeason;
    var replaced = false;
    for (i = 0; i < hist.length; i++) {
      if (hist[i] && toNum(hist[i].season, -1) === entry.season) {
        hist[i] = entry;
        replaced = true;
        break;
      }
    }
    if (!replaced) hist.push(entry);
    return entry;
  }

  // =========================================================================
  // Public API
  // =========================================================================
  ensureFibaTeams();
  patchGetTeamById();

  NSB.systems.europe = {
    FIBA_EXTRA_TEAMS: FIBA_EXTRA_TEAMS,
    getNationalTeam: getNationalTeam,
    getPlayerNationalTeam: getPlayerNationalTeam,
    allocateEuropeanSpots: allocateEuropeanSpots,
    initSeasonEurope: initSeasonEurope,
    initSeasonFiba: initSeasonFiba,
    getNextPlayerEuroMatch: getNextPlayerEuroMatch,
    advanceEuropeToDay: advanceEuropeToDay,
    recordPlayerEuroResult: recordPlayerEuroResult,
    finalizeAllEurope: finalizeAllEurope,
    getNextPlayerFibaWindowMatch: getNextPlayerFibaWindowMatch,
    recordPlayerFibaWindowResult: recordPlayerFibaWindowResult,
    checkEuroFibaOverlap: checkEuroFibaOverlap,
    startSummerTournament: startSummerTournament,
    getNextPlayerSummerMatch: getNextPlayerSummerMatch,
    recordPlayerSummerResult: recordPlayerSummerResult
  };

  // Also expose the lookup helper on NSB.data for convenience
  NSB.data.getNationalTeam = getNationalTeam;

})(window.NSB);
