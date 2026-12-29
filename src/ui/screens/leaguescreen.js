(function (NSB) {
  'use strict';

  var subTab = 'table'; // 'table' | 'playoffs' | 'cup' | 'scorers' | 'career'
  var CUP_STAGE_NAMES = ['Quartos-de-Final', 'Meias-Finais', 'FINAL DA TAÇA'];
  var PLAYOFF_STAGE_FALLBACK = ['Quartos-de-Final', 'Meias-Finais', 'FINAL'];
  var viewCountryId = null;
  var viewDivisionId = null;
  var viewEuroCompId = null;
  var lastCareerKey = null;
  var EURO_COMP_IDS = ['euroleague', 'eurocup', 'fiba_bcl', 'fiba_europe_cup'];
  var EURO_COMP_FALLBACK_NAMES = {
    euroleague: 'Liga Continental Elite',
    eurocup: 'Taça Continental',
    fiba_bcl: 'Liga dos Campeões Europa',
    fiba_europe_cup: 'Taça Europa Clubes'
  };
  var EURO_COMP_FALLBACK_SHORT = {
    euroleague: 'EL',
    eurocup: 'EC',
    fiba_bcl: 'BCL',
    fiba_europe_cup: 'FEC'
  };
  var SUMMER_LABELS = {
    fiba_eurobasket: 'FIBA EuroBasket',
    fiba_world_cup: 'FIBA World Cup',
    fiba_olympics: 'Olympic Basketball'
  };

  function esc(value) {
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function numOr(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function resolveTeam(teamId) {
    var team = null;
    if (teamId !== undefined && teamId !== null) {
      if (NSB.data && typeof NSB.data.getTeamById === 'function') {
        team = NSB.data.getTeamById(teamId);
      }
      if (!team && NSB.data && typeof NSB.data.getWorldClub === 'function') {
        team = NSB.data.getWorldClub(teamId);
      }
    }
    if (!team) {
      team = { id: teamId, name: 'Equipa', short: '—', rating: 0 };
    }
    return team;
  }

  function resolveDivisionById(divId, isWorld) {
    if (divId === undefined || divId === null) return null;
    var div = null;
    if (isWorld && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
      div = NSB.data.getWorldDivision(divId);
    }
    if (!div && NSB.data && typeof NSB.data.getDivision === 'function') {
      div = NSB.data.getDivision(divId);
    }
    return div;
  }

  function getDivisionsForCountry(countryId) {
    if (countryId === undefined || countryId === null) return [];
    if (!NSB.data || typeof NSB.data.getWorldDivisions !== 'function') return [];
    var list = NSB.data.getWorldDivisions(countryId) || [];
    return list.slice().sort(function (a, b) {
      var ta = numOr(a && a.tier, 99);
      var tb = numOr(b && b.tier, 99);
      if (ta !== tb) return ta - tb;
      var na = a && a.name !== undefined && a.name !== null ? String(a.name) : '';
      var nb = b && b.name !== undefined && b.name !== null ? String(b.name) : '';
      return na < nb ? -1 : (na > nb ? 1 : 0);
    });
  }

  function divisionOptionLabel(div) {
    if (!div) return '';
    var name = div.name !== undefined && div.name !== null ? String(div.name) : '';
    var tier = numOr(div.tier, 0);
    if (tier > 0 && name) {
      var prefix = tier + 'ª';
      if (name.indexOf(prefix) !== 0) return prefix + ' · ' + name;
      return name;
    }
    if (name) return name;
    return div.shortName !== undefined && div.shortName !== null ? String(div.shortName) : '';
  }

  function firstDefined(obj, keys) {
    if (!obj || typeof obj !== 'object') return undefined;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var val = obj[key];
      if (val !== undefined && val !== null && val !== '') return val;
    }
    return undefined;
  }

  function teamFullName(team, fallback) {
    if (team) {
      if (team.name !== undefined && team.name !== null && String(team.name) !== '') return String(team.name);
      if (team.short !== undefined && team.short !== null && String(team.short) !== '') return String(team.short);
    }
    return fallback || 'Equipa';
  }

  function resolveTeamIdFromRef(ref) {
    if (ref === undefined || ref === null || ref === '') return null;
    if (typeof ref === 'object') {
      if (ref.teamId !== undefined && ref.teamId !== null) return ref.teamId;
      if (ref.id !== undefined && ref.id !== null) return ref.id;
      return null;
    }
    return ref;
  }

  function teamNameFromId(id, fallback) {
    if (id === undefined || id === null || id === '') return fallback || 'Equipa';
    var team = null;
    if (NSB.data && typeof NSB.data.getTeamById === 'function') team = NSB.data.getTeamById(id);
    if (!team && NSB.data && typeof NSB.data.getWorldClub === 'function') team = NSB.data.getWorldClub(id);
    if (!team && NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getNationalTeam === 'function') {
      try { team = NSB.systems.europe.getNationalTeam(id); } catch (e) { team = null; }
    }
    if (team) {
      var name = teamFullName(team, '');
      if (name) return name;
    }
    if (typeof id === 'string' && id.trim() !== '') return id.trim();
    return fallback || 'Equipa';
  }

  function teamNameFromRef(ref) {
    var id = resolveTeamIdFromRef(ref);
    var team = null;
    if (id !== undefined && id !== null && id !== '') {
      if (NSB.data && typeof NSB.data.getTeamById === 'function') team = NSB.data.getTeamById(id);
      if (!team && NSB.data && typeof NSB.data.getWorldClub === 'function') team = NSB.data.getWorldClub(id);
      if (!team && NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getNationalTeam === 'function') {
        try { team = NSB.systems.europe.getNationalTeam(id); } catch (e) { team = null; }
      }
    }
    if (team) {
      var tname = teamFullName(team, '');
      if (tname) return tname;
    }
    if (typeof ref === 'string' && ref.trim() !== '') return ref.trim();
    if (ref && typeof ref === 'object') {
      var nm = firstDefined(ref, ['name', 'shortName', 'short', 'title']);
      if (nm !== undefined) return String(nm);
    }
    if (id !== undefined && id !== null && String(id) !== '') return String(id);
    return 'Equipa';
  }

  function getIntlFlag(state) {
    var isWorld = Boolean(NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state));
    var p = (state && state.player) || {};
    if (p.countryId && NSB.data && typeof NSB.data.getCountry === 'function') {
      var c = NSB.data.getCountry(p.countryId);
      if (c && c.flag) return String(c.flag);
    }
    if (!isWorld || p.countryId === 'prt') return '🇵🇹';
    return '🌍';
  }

  function ruleTextFromRaw(raw) {
    if (raw === undefined || raw === null) return '';
    if (typeof raw === 'object') {
      var objType = raw.type !== undefined && raw.type !== null ? String(raw.type).toLowerCase() : '';
      var range = Array.isArray(raw.playInRange) && raw.playInRange.length >= 2 ? raw.playInRange : null;
      if (objType === 'playin_top10') {
        return 'Top 6 + Play-In (7.º–10.º)';
      }
      if (objType === 'top8') {
        return 'Top 8';
      }
      if (objType === 'promo_top9') {
        return '1.º Direto + Playoffs 2.º–9.º';
      }
      if (objType === 'promo_top8') {
        if (Number(raw.directQualifiers) === 1) return '1.º Direto + Playoffs 2.º–8.º';
        return 'Top 8 (Playoffs Subida)';
      }
      if (objType === 'promo_top4') {
        return 'Top 4 (Playoffs Subida)';
      }
      if (range && Number(raw.directQualifiers) > 0 && objType.indexOf('playin') >= 0) {
        return 'Top ' + raw.directQualifiers + ' + Play-In (' + range[0] + '.º–' + range[1] + '.º)';
      }
      var nested = firstDefined(raw, ['label', 'name', 'title', 'text', 'description', 'code', 'type', 'mode', 'format', 'policy', 'id']);
      return ruleTextFromRaw(nested);
    }
    var text = String(raw).trim();
    if (!text) return '';
    var low = text.toLowerCase();
    if (low === 'none' || low === 'no_promotion' || low === 'sem_subida') return 'Sem subida';
    if (low === 'playin_top10') return 'Top 6 + Play-In (7.º–10.º)';
    if (low === 'promo_top9') return '1.º Direto + Playoffs 2.º–9.º';
    if (low === 'promo_top8') return 'Top 8 (Playoffs Subida)';
    if (low === 'promo_top4') return 'Top 4 (Playoffs Subida)';
    if (low === 'direct_plus_playoff') return '1.º Direto + Playoffs';
    if (low === 'playoff_finalists') return 'Finalistas sobem';
    if (low === 'playoff_champion') return 'Campeão dos Playoffs sobe';
    if (/^[a-z0-9_\-]+$/.test(low)) {
      if (/top[\s_-]*6/.test(low) || (/play[\s_-]*in/.test(low) && /6/.test(low))) return 'Top 6 + Play-In';
      if (/top[\s_-]*8/.test(low) || low === '8') return 'Top 8';
      if (/top[\s_-]*4/.test(low) || low === '4') return 'Top 4';
      if (/top[\s_-]*2/.test(low) || low === '2') return 'Top 2';
      if (/finalist/.test(low)) return 'Finalistas sobem';
      if (/champion|campe/.test(low)) return 'Campeão sobe';
      if (/direct/.test(low) && /playoff/.test(low)) return '1.º Subida Direta + Playoffs 2.º–9.º';
      return text.replace(/[_-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    if (/^top\s*6\s*\+\s*play[\s-]*in$/i.test(text)) return 'Top 6 + Play-In';
    if (/^top\s*8$/i.test(text)) return 'Top 8';
    if (/^top\s*4$/i.test(text)) return 'Top 4';
    if (/^top\s*2$/i.test(text)) return 'Top 2';
    return text;
  }

  function getPlayoffSpots(div, formatRaw) {
    var direct = firstDefined(div, ['playoffTeams', 'playoffSpots', 'playoffSize', 'playoffCount']);
    if (direct !== undefined) {
      var dn = Number(direct);
      if (isFinite(dn) && dn > 0) return Math.floor(dn);
    }
    if (formatRaw && typeof formatRaw === 'object') {
      var fmtType = formatRaw.type !== undefined && formatRaw.type !== null ? String(formatRaw.type).toLowerCase() : '';
      if (fmtType === 'playin_top10') return 6;
      if (fmtType === 'top8') return 8;
      if (fmtType === 'promo_top9') return 9;
      if (fmtType === 'promo_top8') return 8;
      if (fmtType === 'promo_top4') return 4;
      if (Array.isArray(formatRaw.playInRange) && formatRaw.playInRange.length >= 2) {
        var upper = Number(formatRaw.playInRange[1]);
        if (isFinite(upper) && upper > 0) {
          return fmtType.indexOf('playin') >= 0 && Number(formatRaw.directQualifiers) > 0
            ? Math.floor(Number(formatRaw.directQualifiers))
            : Math.floor(upper);
        }
      }
      var dirQ = Number(formatRaw.directQualifiers);
      if (isFinite(dirQ) && dirQ > 0) return Math.floor(dirQ);
    }
    var text = '';
    if (formatRaw !== undefined && formatRaw !== null) {
      if (typeof formatRaw === 'object') {
        var nested = firstDefined(formatRaw, ['label', 'name', 'title', 'type', 'code', 'teams', 'spots', 'size']);
        text = nested !== undefined ? String(nested) : '';
      } else {
        text = String(formatRaw);
      }
    }
    var low = text.toLowerCase();
    if (/play[\s_-]*in/.test(low) || /top[\s_-]*6/.test(low)) return 6;
    if (/top[\s_-]*9/.test(low)) return 9;
    if (/top[\s_-]*4/.test(low)) return 4;
    if (/top[\s_-]*2/.test(low)) return 2;
    if (/top[\s_-]*8/.test(low)) return 8;
    var tier = numOr(div && div.tier, 0);
    if (tier === 1) {
      var promo = Math.floor(numOr(div && div.promoSpots, 0));
      return promo > 0 ? promo : 8;
    }
    return 8;
  }

  function getPlayoffFormatLabel(div) {
    var raw = (div && div.playoffFormat !== undefined && div.playoffFormat !== null && div.playoffFormat !== '')
      ? div.playoffFormat
      : firstDefined(div, ['playoffFormatLabel', 'playoffRule', 'playoffRules']);
    var label = ruleTextFromRaw(raw);
    if (label) return label;
    var spots = getPlayoffSpots(div, raw);
    if (spots === 6) return 'Top 6 + Play-In';
    if (spots === 4) return 'Top 4';
    if (spots === 2) return 'Top 2';
    return spots > 0 ? ('Top ' + spots) : 'Top 8';
  }

  function getPromotionPolicyLabel(div) {
    var raw = (div && div.promotionPolicy !== undefined && div.promotionPolicy !== null && div.promotionPolicy !== '')
      ? div.promotionPolicy
      : (div && div.playoffFormat && typeof div.playoffFormat === 'object' && div.playoffFormat.promoPolicy
        ? div.playoffFormat.promoPolicy
        : firstDefined(div, ['promoPolicy', 'promotionRule', 'promotionRules', 'promotionLabel', 'promoLabel']));
    var label = ruleTextFromRaw(raw);
    if (label) return label;
    var tier = numOr(div && div.tier, 0);
    var promo = Math.floor(numOr(div && div.promoSpots, 0));
    if (tier === 1) return 'Campeão Nacional';
    if (promo === 1) return 'Campeão sobe';
    if (promo === 2) return 'Finalistas sobem';
    if (promo > 2) return 'Top ' + promo + ' sobem';
    return 'Campeão sobe';
  }

  function mapStageKey(key) {
    if (key === undefined || key === null) return '';
    var k = String(key).toLowerCase();
    if (!k) return '';
    if (k === 'final4' || k === 'final_four' || k.indexOf('finalfour') >= 0 || k.indexOf('final four') >= 0) return 'Final Four';
    if (k.indexOf('third') >= 0 || k.indexOf('bronze') >= 0 || k.indexOf('3.') >= 0) return '3.º Lugar';
    if (k === 'qf' || k.indexOf('qf') === 0 || k === 'quarters' || k.indexOf('quart') >= 0) return 'Quartos-de-Final';
    if (k === 'sf' || k.indexOf('sf') === 0 || k === 'semis' || k.indexOf('meia') >= 0 || k.indexOf('semi') >= 0) return 'Meias-Finais';
    if (k === 'f' || k === 'final' || k.indexOf('final') >= 0) return 'FINAL';
    if (k.indexOf('play') >= 0) return 'Play-In';
    return '';
  }

  function seriesHighId(s) {
    if (!s) return null;
    var v = firstDefined(s, ['highId', 'highTeamId', 'teamAId', 'homeId', 'team1Id']);
    return v === undefined ? null : v;
  }

  function seriesLowId(s) {
    if (!s) return null;
    var v = firstDefined(s, ['lowId', 'lowTeamId', 'teamBId', 'awayId', 'team2Id']);
    return v === undefined ? null : v;
  }

  function seriesSeed(s, which) {
    if (!s) return null;
    var keys = which === 'high'
      ? ['highSeed', 'highNum', 'seedHigh', 'highRank', 'homeSeed']
      : ['lowSeed', 'lowNum', 'seedLow', 'lowRank', 'awaySeed'];
    var v = firstDefined(s, keys);
    if (v === undefined) return null;
    var n = Number(v);
    return isFinite(n) ? Math.floor(n) : null;
  }

  function pickNumeric(obj, keys) {
    if (!obj || typeof obj !== 'object') return null;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var val = obj[key];
      if (val !== undefined && val !== null && val !== '') {
        var n = Number(val);
        if (isFinite(n)) return n;
      }
    }
    return null;
  }

  function parseScorePair(raw, highId) {
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw === 'string') {
      var m = raw.match(/(\d+)\s*[-–—:xX]\s*(\d+)/);
      if (m) return [Number(m[1]), Number(m[2])];
      return null;
    }
    if (Array.isArray(raw)) {
      if (raw.length >= 2) {
        var a = Number(raw[0]);
        var b = Number(raw[1]);
        if (isFinite(a) && isFinite(b)) return [a, b];
      }
      return null;
    }
    if (typeof raw === 'object') {
      if (raw.score !== undefined) {
        var nested = parseScorePair(raw.score, highId);
        if (nested) return nested;
      }
      var hs = pickNumeric(raw, ['highScore', 'scoreHigh', 'highPts', 'highPoints', 'high', 'teamA', 'a', 'h']);
      var ls = pickNumeric(raw, ['lowScore', 'scoreLow', 'lowPts', 'lowPoints', 'low', 'teamB', 'b', 'l']);
      if (hs !== null && ls !== null) return [hs, ls];
      var homeScore = pickNumeric(raw, ['homeScore', 'homePts', 'ptsHome']);
      var awayScore = pickNumeric(raw, ['awayScore', 'awayPts', 'ptsAway']);
      if (homeScore !== null && awayScore !== null) {
        var hid = firstDefined(raw, ['highId', 'homeId']);
        if (highId !== undefined && highId !== null && hid !== undefined && hid !== null &&
            String(hid) !== String(highId)) {
          return [awayScore, homeScore];
        }
        return [homeScore, awayScore];
      }
    }
    return null;
  }

  function seriesGameScores(s) {
    if (!s || typeof s !== 'object') return [];
    var keys = ['games', 'gameScores', 'scores', 'results', 'playedGames', 'gameResults', 'matchScores'];
    var raw = null;
    for (var i = 0; i < keys.length; i++) {
      var candidate = s[keys[i]];
      if (Array.isArray(candidate) && candidate.length) { raw = candidate; break; }
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate) && Object.keys(candidate).length) { raw = candidate; break; }
    }
    if (!raw) return [];
    var highId = seriesHighId(s);
    var out = [];
    if (Array.isArray(raw)) {
      for (var j = 0; j < raw.length; j++) {
        var pair = parseScorePair(raw[j], highId);
        if (pair) out.push(pair);
      }
    } else {
      var objKeys = Object.keys(raw);
      for (var k = 0; k < objKeys.length; k++) {
        var pair2 = parseScorePair(raw[objKeys[k]], highId);
        if (pair2) out.push(pair2);
      }
    }
    return out;
  }

  function seriesWins(s) {
    if (!s || typeof s !== 'object') return [0, 0];
    var highId = seriesHighId(s);
    var games = seriesGameScores(s);
    var hw = null;
    var lw = null;

    var winsVal = s.wins !== undefined ? s.wins : (s.seriesWins !== undefined ? s.seriesWins : s.record);
    if (Array.isArray(winsVal) && winsVal.length >= 2) {
      var wh0 = Number(winsVal[0]);
      var wl0 = Number(winsVal[1]);
      if (isFinite(wh0) && isFinite(wl0)) { hw = wh0; lw = wl0; }
    } else if (winsVal && typeof winsVal === 'object') {
      var wh = pickNumeric(winsVal, ['high', 'highWins', 'a', 'h']);
      var wl = pickNumeric(winsVal, ['low', 'lowWins', 'b', 'l']);
      if (wh !== null && wl !== null) { hw = wh; lw = wl; }
    }
    if (hw === null) hw = pickNumeric(s, ['highWins', 'winsHigh', 'highSeriesWins', 'seriesWinsHigh', 'highVictories']);
    if (lw === null) lw = pickNumeric(s, ['lowWins', 'winsLow', 'lowSeriesWins', 'seriesWinsLow', 'lowVictories']);
    if (hw === null || lw === null) {
      var scoreRaw = s.seriesScore !== undefined ? s.seriesScore : (s.score !== undefined ? s.score : s.seriesResult);
      var parsed = parseScorePair(scoreRaw, highId);
      if (parsed) {
        if (hw === null) hw = parsed[0];
        if (lw === null) lw = parsed[1];
      }
    }
    if (hw === null || lw === null) {
      var hs = pickNumeric(s, ['highScore', 'scoreHigh']);
      var ls = pickNumeric(s, ['lowScore', 'scoreLow']);
      if (hs !== null && ls !== null) {
        if (hw === null) hw = hs;
        if (lw === null) lw = ls;
      }
    }
    if ((hw === null || lw === null) && games.length) {
      var ch = 0;
      var cl = 0;
      for (var gi = 0; gi < games.length; gi++) {
        if (games[gi][0] > games[gi][1]) ch++;
        else if (games[gi][1] > games[gi][0]) cl++;
      }
      if (hw === null) hw = ch;
      if (lw === null) lw = cl;
    }

    return [
      hw === null || !isFinite(hw) ? 0 : Math.max(0, Math.floor(hw)),
      lw === null || !isFinite(lw) ? 0 : Math.max(0, Math.floor(lw))
    ];
  }

  function seriesBestOf(s, stageBestOf) {
    var raw = s && s.bestOf !== undefined && s.bestOf !== null && s.bestOf !== ''
      ? s.bestOf
      : (s && s.best_of !== undefined && s.best_of !== null && s.best_of !== ''
          ? s.best_of
          : (s && s.bo !== undefined && s.bo !== null && s.bo !== '' ? s.bo : stageBestOf));
    var n = Number(raw);
    if (!isFinite(n) || n <= 1) return 1;
    if (n <= 3) return 3;
    return 5;
  }

  function isSeriesObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    if (Array.isArray(obj.series) || Array.isArray(obj.matchups) || Array.isArray(obj.matches)) return false;
    return ('highId' in obj) || ('lowId' in obj) || ('highSeed' in obj) || ('lowSeed' in obj) ||
      ('highNum' in obj) || ('lowNum' in obj) || ('highWins' in obj) || ('lowWins' in obj) ||
      ('winsHigh' in obj) || ('winsLow' in obj) || ('teamAId' in obj) || ('teamBId' in obj);
  }

  function renderPlayoffSeriesCard(series, stageBestOf, playerTeamId, extraTag) {
    if (!series || typeof series !== 'object') return '';
    var highId = seriesHighId(series);
    var lowId = seriesLowId(series);
    var highName = highId === null || highId === undefined ? 'A definir' : teamNameFromId(highId, 'Equipa');
    var lowName = lowId === null || lowId === undefined ? 'A definir' : teamNameFromId(lowId, 'Equipa');
    var highSeed = seriesSeed(series, 'high');
    var lowSeed = seriesSeed(series, 'low');
    var wins = seriesWins(series);
    var bestOf = seriesBestOf(series, stageBestOf !== undefined ? stageBestOf : 3);
    var games = seriesGameScores(series);
    var isMine = playerTeamId !== undefined && playerTeamId !== null && (
      (highId !== undefined && highId !== null && String(highId) === String(playerTeamId)) ||
      (lowId !== undefined && lowId !== null && String(lowId) === String(playerTeamId))
    );
    var scoreText = wins[0] + ' - ' + wins[1];
    var gamesText = games.map(function (g) { return g[0] + '-' + g[1]; }).join(', ');
    var boLabel = bestOf > 1 ? ('Bo' + bestOf) : 'Jogo Único';
    var rankTag = extraTag
      ? '<span class="pill pill-dark" style="font-size:9px;padding:1px 5px;flex-shrink:0;">' + esc(extraTag) + '</span>'
      : '';
    var seedHighHtml = highSeed !== null
      ? ' <span style="color:var(--text-muted);font-weight:700;">(#' + esc(highSeed) + ')</span>'
      : '';
    var seedLowHtml = lowSeed !== null
      ? ' <span style="color:var(--text-muted);font-weight:700;">(#' + esc(lowSeed) + ')</span>'
      : '';

    return (
      '<div style="padding:7px 8px;border-bottom:1px solid var(--border-subtle);' +
        (isMine ? 'background:#FFF1EB;border-left:3px solid var(--orange);' : '') + '">' +
        '<div class="flex-between" style="gap:6px;align-items:center;">' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;min-width:0;">' +
            rankTag +
            '<span style="font-size:12px;font-weight:800;">' + esc(highName) + seedHighHtml + '</span>' +
            '<span style="font-size:10.5px;color:var(--text-muted);font-weight:800;">vs</span>' +
            '<span style="font-size:12px;font-weight:800;">' + esc(lowName) + seedLowHtml + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:4px;align-items:center;flex-shrink:0;">' +
            '<span class="pill pill-dark" style="font-size:10px;padding:1px 6px;">' + esc(scoreText) + '</span>' +
            '<span class="pill pill-orange" style="font-size:9px;padding:1px 5px;">' + esc(boLabel) + '</span>' +
          '</div>' +
        '</div>' +
        (gamesText
          ? '<div style="font-size:10.5px;font-weight:700;color:var(--text-muted);margin-top:3px;">' + esc(gamesText) + '</div>'
          : '') +
      '</div>'
    );
  }

  function playInSeriesLabel(key, series) {
    var k = String(key || '').toLowerCase();
    if (series && (series.isDecider || series.decider)) return '#8 Decider';
    if (k.indexOf('decider') >= 0) return '#8 Decider';
    if (k.indexOf('78') >= 0 || k.indexOf('7v8') >= 0 || k.indexOf('7-8') >= 0) return '7.º vs 8.º';
    if (k.indexOf('910') >= 0 || k.indexOf('9v10') >= 0 || k.indexOf('9-10') >= 0) return '9.º vs 10.º';
    return '';
  }

  function renderPlayInCard(playIn, playerTeamId) {
    if (!playIn) return '';
    var items = [];
    var deciderItems = [];
    var seen = [];
    function addSeries(series, label) {
      if (!isSeriesObject(series)) return;
      if (seen.indexOf(series) >= 0) return;
      seen.push(series);
      var item = { series: series, label: label || '' };
      if (item.label === '#8 Decider') deciderItems.push(item);
      else items.push(item);
    }
    if (Array.isArray(playIn)) {
      for (var i = 0; i < playIn.length; i++) addSeries(playIn[i], '');
    } else if (typeof playIn === 'object') {
      var keys = Object.keys(playIn);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var val = playIn[key];
        if (Array.isArray(val)) {
          for (var j = 0; j < val.length; j++) addSeries(val[j], '');
        } else if (isSeriesObject(val)) {
          addSeries(val, playInSeriesLabel(key, val));
        }
      }
    }
    items = items.concat(deciderItems);
    if (!items.length) return '';

    var html =
      '<div class="card" style="margin-bottom:10px;">' +
        '<div class="card-title-row" style="margin-bottom:6px;">' +
          '<h3 class="card-title">Play-In Showdown</h3>' +
          '<span class="pill pill-orange" style="font-size:9.5px;padding:1px 6px;">7v8 · 9v10 · #8 Decider</span>' +
        '</div>';
    for (var n = 0; n < items.length; n++) {
      var item = items[n];
      var series = item.series;
      var lbl = item.label;
      if (!lbl && series) {
        if (series.isDecider || series.decider) lbl = '#8 Decider';
        var hs = seriesSeed(series, 'high');
        var ls = seriesSeed(series, 'low');
        if (hs === 7 && ls === 8) lbl = '7.º vs 8.º';
        else if (hs === 9 && ls === 10) lbl = '9.º vs 10.º';
      }
      if (!lbl && Array.isArray(playIn) && playIn.length >= 3 && n === 2) lbl = '#8 Decider';
      html += renderPlayoffSeriesCard(series, 1, playerTeamId, lbl);
    }
    html += '</div>';
    return html;
  }

  function normalizePlayoffStages(bracket) {
    if (!bracket || typeof bracket !== 'object') return [];
    var raw = bracket.stages;
    if (!raw || (Array.isArray(raw) && !raw.length)) raw = bracket.rounds;
    if (!raw || (Array.isArray(raw) && !raw.length)) raw = bracket.phases;
    if (Array.isArray(raw) && !raw.length) raw = null;
    var out = [];

    function stageSeriesOf(obj) {
      if (Array.isArray(obj)) return obj;
      if (!obj || typeof obj !== 'object') return [];
      if (isSeriesObject(obj)) return [obj];
      var candidates = ['series', 'matchups', 'matches', 'pairs', 'ties', 'seriesList', 'results'];
      for (var i = 0; i < candidates.length; i++) {
        if (Array.isArray(obj[candidates[i]])) return obj[candidates[i]];
      }
      return [];
    }

    function stageNameOf(obj, idx) {
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        var n = firstDefined(obj, ['name', 'label', 'title', 'stageName', 'roundName']);
        if (n !== undefined) return String(n);
        var key = firstDefined(obj, ['key', 'code', 'stage', 'round', 'id']);
        var mapped = mapStageKey(key);
        if (mapped) return mapped;
      }
      return PLAYOFF_STAGE_FALLBACK[idx] || ('Fase ' + (idx + 1));
    }

    function pushStage(name, obj) {
      var seriesList = stageSeriesOf(obj);
      var list = [];
      for (var i = 0; i < seriesList.length; i++) {
        if (isSeriesObject(seriesList[i])) list.push(seriesList[i]);
      }
      out.push({
        name: name,
        series: list,
        bestOf: firstDefined(obj, ['bestOf', 'bo', 'best_of'])
      });
    }

    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var st = raw[i];
        if (Array.isArray(st)) {
          pushStage(PLAYOFF_STAGE_FALLBACK[i] || ('Fase ' + (i + 1)), st);
        } else if (isSeriesObject(st)) {
          pushStage(stageNameOf(st, i), [st]);
        } else if (st && typeof st === 'object') {
          pushStage(stageNameOf(st, i), st);
        }
      }
    } else if (raw && typeof raw === 'object') {
      var keys = Object.keys(raw);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var val = raw[key];
        var name = '';
        if (val && typeof val === 'object' && !Array.isArray(val) && !isSeriesObject(val)) {
          var nm = firstDefined(val, ['name', 'label', 'title', 'stageName', 'roundName']);
          if (nm !== undefined) name = String(nm);
        } else if (isSeriesObject(val)) {
          var nmS = firstDefined(val, ['stageName', 'stage', 'roundName', 'round']);
          if (nmS !== undefined) {
            var mappedS = mapStageKey(nmS);
            name = mappedS || String(nmS);
          }
        }
        if (!name) name = mapStageKey(key) || ('Fase ' + (k + 1));
        pushStage(name, val);
      }
    } else {
      var topKeys = ['qf', 'quarters', 'quarterFinals', 'sf', 'semis', 'semiFinals', 'finalFour', 'final_four', 'final4', 'final', 'f', 'thirdPlace', 'third', 'bronze'];
      for (var t = 0; t < topKeys.length; t++) {
        var tk = topKeys[t];
        if (bracket[tk] === undefined || bracket[tk] === null) continue;
        var tv = bracket[tk];
        var tName = mapStageKey(tk);
        if (tv && typeof tv === 'object' && !Array.isArray(tv) && !isSeriesObject(tv)) {
          var tnm = firstDefined(tv, ['name', 'label', 'title', 'stageName']);
          if (tnm !== undefined) tName = String(tnm);
        }
        pushStage(tName, tv);
      }
    }

    if (!out.length && Array.isArray(bracket.series) && bracket.series.length) {
      var groups = [];
      var groupMap = {};
      for (var s = 0; s < bracket.series.length; s++) {
        var sr = bracket.series[s];
        if (!isSeriesObject(sr)) continue;
        var rawStage = firstDefined(sr, ['stageName', 'stage', 'roundName', 'round', 'phase']);
        var gName = mapStageKey(rawStage) || (rawStage !== undefined ? String(rawStage) : 'Playoffs');
        var gKey = 'k:' + gName;
        if (!groupMap[gKey]) {
          groupMap[gKey] = { name: gName, series: [], bestOf: firstDefined(sr, ['bestOf', 'bo']) };
          groups.push(groupMap[gKey]);
        }
        groupMap[gKey].series.push(sr);
      }
      out = groups;
    }

    return out;
  }

  function playoffsBracketOf(playoffs) {
    if (!playoffs || typeof playoffs !== 'object') return null;
    if (playoffs.bracket && typeof playoffs.bracket === 'object') return playoffs.bracket;
    if (playoffs.playIn || playoffs.stages || playoffs.rounds || playoffs.phases ||
        playoffs.qf || playoffs.sf || playoffs.final || playoffs.finished || playoffs.championId) {
      return playoffs;
    }
    return null;
  }

  function getPlayoffChampionId(bracket, stages) {
    if (!bracket || typeof bracket !== 'object') return null;
    var direct = firstDefined(bracket, ['championId', 'championTeamId', 'champion', 'winnerId', 'winner']);
    if (direct !== undefined) return resolveTeamIdFromRef(direct);
    if (Array.isArray(stages)) {
      for (var i = stages.length - 1; i >= 0; i--) {
        var list = stages[i] && Array.isArray(stages[i].series) ? stages[i].series : [];
        for (var j = list.length - 1; j >= 0; j--) {
          var sr = list[j];
          if (!isSeriesObject(sr)) continue;
          var w = firstDefined(sr, ['winnerId', 'winner', 'winningTeamId']);
          if (w !== undefined) return resolveTeamIdFromRef(w);
          var stageBo = stages[i].bestOf !== undefined ? stages[i].bestOf : 3;
          var bo = seriesBestOf(sr, stageBo);
          var wins = seriesWins(sr);
          var need = bo > 1 ? (Math.floor(bo / 2) + 1) : 1;
          if (wins[0] >= need && wins[0] > wins[1]) return seriesHighId(sr);
          if (wins[1] >= need && wins[1] > wins[0]) return seriesLowId(sr);
        }
      }
    }
    return null;
  }

  function getPromotedIds(bracket, playoffs) {
    var sources = [bracket, playoffs];
    var keys = ['promotedIds', 'promotedTeamIds', 'promotedClubs', 'promotedTeams', 'promoted', 'promotions', 'promotedNames'];
    for (var s = 0; s < sources.length; s++) {
      var src = sources[s];
      if (!src || typeof src !== 'object') continue;
      for (var k = 0; k < keys.length; k++) {
        var val = src[keys[k]];
        if (val === undefined || val === null || val === '') continue;
        var arr = Array.isArray(val) ? val : [val];
        var out = [];
        for (var i = 0; i < arr.length; i++) {
          var ref = arr[i];
          if (ref === undefined || ref === null || ref === '') continue;
          var id = resolveTeamIdFromRef(ref);
          if ((id === null || id === undefined) && ref && typeof ref === 'object') {
            var nm = firstDefined(ref, ['name', 'shortName', 'short']);
            if (nm !== undefined) id = nm;
          }
          if (id === null || id === undefined || id === '') continue;
          var key = String(id);
          var dup = false;
          for (var o = 0; o < out.length; o++) {
            if (String(out[o]) === key) { dup = true; break; }
          }
          if (!dup) out.push(id);
        }
        if (out.length) return out;
      }
    }
    return [];
  }

  function renderPlayoffsSubTab(viewedLeague, viewedDiv, player) {
    player = player || {};
    var playerTeamId = player.teamId;
    var standings = viewedLeague && Array.isArray(viewedLeague.standings) ? viewedLeague.standings : [];
    var playoffs = viewedLeague && viewedLeague.playoffs ? viewedLeague.playoffs : null;
    var bracket = playoffsBracketOf(playoffs);
    var stages = bracket ? normalizePlayoffStages(bracket) : [];
    var playIn = bracket ? bracket.playIn : (playoffs ? playoffs.playIn : null);
    var bracketFinished = Boolean(bracket && bracket.finished) || Boolean(playoffs && playoffs.finished);
    var started = Boolean(bracket) &&
      !(playoffs && (playoffs.started === false || playoffs.active === false) && !bracketFinished);
    var html = '';

    if (!started) {
      var formatRaw = (viewedDiv && viewedDiv.playoffFormat !== undefined && viewedDiv.playoffFormat !== null && viewedDiv.playoffFormat !== '')
        ? viewedDiv.playoffFormat
        : firstDefined(viewedDiv, ['playoffFormatLabel', 'playoffRule', 'playoffRules']);
      var spots = getPlayoffSpots(viewedDiv, formatRaw);
      var formatLabel = getPlayoffFormatLabel(viewedDiv);
      var policyLabel = getPromotionPolicyLabel(viewedDiv);
      var hasPlayIn = /play[\s_-]*in/i.test(formatLabel) || spots === 6;
      var showCount = hasPlayIn ? Math.max(10, spots + 4) : spots;
      if (standings.length) showCount = Math.min(showCount, standings.length);
      else showCount = 0;

      var projectedRows = [];
      for (var i = 0; i < showCount; i++) {
        var row = standings[i];
        if (!row) continue;
        var teamName = teamNameFromId(row.teamId, teamFullName(resolveTeam(row.teamId), 'Equipa'));
        var isMe = playerTeamId !== undefined && playerTeamId !== null && String(row.teamId) === String(playerTeamId);
        var rowTag = (hasPlayIn && i >= spots)
          ? '<span class="pill pill-orange" style="font-size:9px;padding:1px 5px;">Play-In</span>'
          : '<span class="pill pill-green" style="font-size:9px;padding:1px 5px;">' + (hasPlayIn ? 'QF Direto' : 'Apuração') + '</span>';
        projectedRows.push(
          '<div class="flex-between" style="font-size:12px;padding:5px 6px;border-bottom:1px solid var(--border-subtle);gap:6px;' +
            (isMe ? 'background:#FFF1EB;border-left:3px solid var(--orange);font-weight:800;' : '') + '">' +
            '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
              '<strong style="margin-right:5px;">' + (i + 1) + '.º</strong>' + esc(teamName) + (isMe ? ' ★' : '') +
            '</span>' +
            '<span style="display:flex;gap:5px;align-items:center;flex-shrink:0;">' +
              rowTag +
              '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 5px;">' +
                esc(numOr(row.wins, 0) + '-' + numOr(row.losses, 0)) + ' · ' + esc(numOr(row.pts, 0)) + ' PTS' +
              '</span>' +
            '</span>' +
          '</div>'
        );
      }
      var projectedHtml = projectedRows.length
        ? projectedRows.join('')
        : '<div style="font-size:11.5px;color:var(--text-muted);padding:6px;">Classificação ainda não disponível.</div>';

      html +=
        '<div class="card" style="margin-bottom:10px;">' +
          '<div class="card-title-row" style="margin-bottom:8px;">' +
            '<h3 class="card-title">Playoffs · Em breve</h3>' +
            '<span class="pill pill-orange">Fase Regular</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">' +
            '<div style="padding:8px;border:1.5px solid var(--border-ink);background:#F4F1EA;">' +
              '<div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--text-muted);margin-bottom:2px;">Formato Playoffs</div>' +
              '<div style="font-family:var(--font-display);font-size:15px;font-weight:900;">' + esc(formatLabel) + '</div>' +
            '</div>' +
            '<div style="padding:8px;border:1.5px solid var(--border-ink);background:#F4F1EA;">' +
              '<div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--text-muted);margin-bottom:2px;">Subidas</div>' +
              '<div style="font-family:var(--font-display);font-size:15px;font-weight:900;">' + esc(policyLabel) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;">Projeção atual dos qualificados (com base na classificação):</div>' +
          '<div>' + projectedHtml + '</div>' +
        '</div>';
      return html;
    }

    var divName = viewedDiv && viewedDiv.name !== undefined && viewedDiv.name !== null ? String(viewedDiv.name) : 'Liga';
    html +=
      '<div class="card-dark" style="margin-bottom:10px;">' +
        '<div class="flex-between" style="gap:8px;">' +
          '<div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">Playoffs · ' + esc(divName) + '</div>' +
            '<div style="font-size:11.5px;color:var(--text-light-muted);">' + esc(getPlayoffFormatLabel(viewedDiv)) + ' · ' + esc(getPromotionPolicyLabel(viewedDiv)) + '</div>' +
          '</div>' +
          '<span class="pill ' + (bracketFinished ? 'pill-gold' : 'pill-green') + '">' + (bracketFinished ? 'CONCLUÍDO' : 'EM CURSO') + '</span>' +
        '</div>' +
      '</div>';

    if (bracketFinished) {
      var championId = getPlayoffChampionId(bracket, stages);
      if ((championId === null || championId === undefined) && playoffs && playoffs !== bracket) {
        var poChampion = firstDefined(playoffs, ['championId', 'championTeamId', 'champion', 'winnerId', 'winner']);
        if (poChampion !== undefined) championId = resolveTeamIdFromRef(poChampion);
      }
      var championName = championId !== null && championId !== undefined ? teamNameFromRef(championId) : '';
      var promotedIds = getPromotedIds(bracket, playoffs);
      var promotedNames = [];
      for (var p = 0; p < promotedIds.length; p++) {
        var promoName = teamNameFromRef(promotedIds[p]);
        if (promoName && promotedNames.indexOf(promoName) < 0) promotedNames.push(promoName);
      }
      html +=
        '<div class="card" style="margin-bottom:10px;background:#FEF3C7;border-left:3px solid var(--gold-dark);">' +
          '<div class="card-title-row" style="margin-bottom:4px;">' +
            '<h3 class="card-title">🏆 Campeão dos Playoffs</h3>' +
            (championName ? '<span class="pill pill-gold">' + esc(championName) + '</span>' : '') +
          '</div>' +
          (promotedNames.length
            ? '<div style="font-size:12px;font-weight:800;margin-top:4px;">Subidas: ' + esc(promotedNames.join(', ')) + '</div>'
            : '') +
        '</div>';
    }

    html += renderPlayInCard(playIn, playerTeamId);

    var renderedStages = 0;
    for (var sIdx = 0; sIdx < stages.length; sIdx++) {
      var stage = stages[sIdx];
      if (!stage || !Array.isArray(stage.series) || !stage.series.length) continue;
      renderedStages++;
      var stageBoNum = Number(stage.bestOf);
      var stageBoLabel = isFinite(stageBoNum) && stageBoNum > 1 ? ('Bo' + Math.floor(stageBoNum)) : 'Série';
      html +=
        '<div class="card" style="margin-bottom:10px;">' +
          '<div class="card-title-row" style="margin-bottom:6px;">' +
            '<h3 class="card-title">' + esc(stage.name) + '</h3>' +
            '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 6px;">' + esc(stageBoLabel) + '</span>' +
          '</div>';
      for (var j = 0; j < stage.series.length; j++) {
        html += renderPlayoffSeriesCard(stage.series[j], isFinite(stageBoNum) ? stageBoNum : 3, playerTeamId, '');
      }
      html += '</div>';
    }

    if (!renderedStages && !playIn) {
      html += '<div class="card"><div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">Playoffs ainda sem encontros definidos.</div></div>';
    }

    return html;
  }

  function isWorldV3State(state) {
    if (!state || !state.season) return false;
    if (state.season.europe && typeof state.season.europe === 'object') return true;
    if (state.world && (Number(state.world.version) === 3 || Number(state.world.saveVersion) === 3 || state.world.v3 === true)) return true;
    if (Number(state.version) === 3 || Number(state.saveVersion) === 3 || Number(state.worldVersion) === 3) return true;
    return false;
  }

  function getCompetitionInfo(id) {
    if (id === undefined || id === null || id === '') return {};
    if (NSB.data && typeof NSB.data.getCompetition === 'function') {
      try {
        var raw = NSB.data.getCompetition(id);
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw === 'string' && raw !== '') return { name: raw };
      } catch (e) {
        return {};
      }
    }
    return {};
  }

  function getCompName(id, fallback) {
    var info = getCompetitionInfo(id);
    var name = firstDefined(info, ['name', 'fullName', 'title', 'label', 'displayName']);
    if (name !== undefined && name !== null && String(name) !== '') return String(name);
    return fallback || EURO_COMP_FALLBACK_NAMES[id] || id || 'Competição';
  }

  function getCompShortName(id, fallback) {
    var info = getCompetitionInfo(id);
    var short = firstDefined(info, ['shortName', 'short', 'abbr', 'badge']);
    if (short !== undefined && short !== null && String(short) !== '') return String(short);
    return fallback || EURO_COMP_FALLBACK_SHORT[id] || '—';
  }

  function numField(obj, keys, fallback) {
    var n = pickNumeric(obj, keys);
    return n === null ? fallback : n;
  }

  function isStandingRow(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return obj.teamId !== undefined || obj.team !== undefined || obj.clubId !== undefined ||
      obj.club !== undefined || obj.pf !== undefined || obj.pa !== undefined ||
      obj.wins !== undefined || obj.losses !== undefined || obj.played !== undefined ||
      obj.pts !== undefined || obj.points !== undefined;
  }

  function normalizeRowsFromGroup(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'object') return [];
    if (isStandingRow(raw)) return [raw];
    var keys = ['standings', 'rows', 'table', 'teams', 'results', 'classification'];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(raw[keys[i]])) return raw[keys[i]];
    }
    var out = [];
    var objKeys = Object.keys(raw);
    for (var j = 0; j < objKeys.length; j++) {
      var val = raw[objKeys[j]];
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      if (!isStandingRow(val)) continue;
      var row = val;
      if (row.teamId === undefined && row.team === undefined) {
        row = {};
        for (var rk in val) {
          if (Object.prototype.hasOwnProperty.call(val, rk)) row[rk] = val[rk];
        }
        row.teamId = objKeys[j];
      }
      out.push(row);
    }
    return out;
  }

  function groupLetterLabel(idx) {
    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    return idx >= 0 && idx < letters.length ? letters.charAt(idx) : String(idx + 1);
  }

  function extractGroups(raw) {
    if (!raw) return [];
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.groups && !isStandingRow(raw)) {
      return extractGroups(raw.groups);
    }
    var groups = [];
    if (Array.isArray(raw)) {
      if (raw.length && isStandingRow(raw[0])) {
        return [{ label: 'A', rows: raw }];
      }
      for (var i = 0; i < raw.length; i++) {
        var item = raw[i];
        if (!item) continue;
        if (Array.isArray(item)) {
          groups.push({ label: groupLetterLabel(i), rows: normalizeRowsFromGroup(item) });
        } else if (typeof item === 'object') {
          var rows = normalizeRowsFromGroup(item);
          var lbl = firstDefined(item, ['label', 'name', 'group', 'groupName', 'id', 'key']);
          if (lbl === undefined || lbl === null || String(lbl) === '') lbl = groupLetterLabel(i);
          groups.push({ label: String(lbl), rows: rows });
        }
      }
      return groups;
    }
    if (typeof raw === 'object') {
      var keys = Object.keys(raw);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var val = raw[key];
        if (val === undefined || val === null) continue;
        if (Array.isArray(val)) {
          groups.push({ label: String(key), rows: normalizeRowsFromGroup(val) });
        } else if (typeof val === 'object') {
          var rows2 = normalizeRowsFromGroup(val);
          var lbl2 = firstDefined(val, ['label', 'name', 'group', 'groupName', 'id']);
          if (lbl2 === undefined || lbl2 === null || String(lbl2) === '') lbl2 = key;
          groups.push({ label: String(lbl2), rows: rows2 });
        }
      }
    }
    return groups;
  }

  function getCompGroups(comp, keys) {
    if (!comp || typeof comp !== 'object') return [];
    var list = keys && keys.length ? keys : ['groups', 'groupStage', 'groupStandings', 'groupsStandings', 'groupPhase'];
    for (var i = 0; i < list.length; i++) {
      var raw = comp[list[i]];
      if (raw === undefined || raw === null || raw === '') continue;
      var groups = extractGroups(raw);
      if (groups.length) return groups;
    }
    return [];
  }

  function getCompStandings(comp) {
    if (!comp || typeof comp !== 'object') return [];
    var raw = firstDefined(comp, ['standings', 'table', 'leagueTable', 'leagueStandings']);
    if (raw === undefined || raw === null) return [];
    return normalizeRowsFromGroup(raw);
  }

  function standingTeamId(row) {
    if (!row || typeof row !== 'object') return null;
    var ref = firstDefined(row, ['teamId', 'team', 'clubId', 'club', 'ref']);
    if (ref === undefined) ref = row.id;
    if (ref === undefined) return null;
    return resolveTeamIdFromRef(ref);
  }

  function standingTeamName(row) {
    var id = standingTeamId(row);
    if (id !== null && id !== undefined) return teamNameFromId(id, 'Equipa');
    var nm = firstDefined(row, ['teamName', 'name', 'shortName', 'short']);
    return nm !== undefined && nm !== null && String(nm) !== '' ? String(nm) : 'Equipa';
  }

  function standingDiff(row) {
    var pf = pickNumeric(row, ['pf', 'pointsFor', 'points_for', 'scored', 'for', 'pointsScored']);
    var pa = pickNumeric(row, ['pa', 'pointsAgainst', 'points_against', 'allowed', 'against', 'pointsAllowed']);
    if (pf !== null && pa !== null) return pf - pa;
    var d = pickNumeric(row, ['diff', 'pointDiff', 'pointDifference', 'pd', 'dif']);
    return d === null ? 0 : d;
  }

  function renderStandingsTable(rows, playerTeamId, opts) {
    opts = opts || {};
    var isEuroLeague = Boolean(opts.euroLeague);
    var rowsHtml = rows.map(function (row, idx) {
      var teamId = standingTeamId(row);
      var teamName = standingTeamName(row);
      var isMe = playerTeamId !== undefined && playerTeamId !== null && teamId !== null && teamId !== undefined &&
        String(teamId) === String(playerTeamId);
      var cls = [];
      if (isMe) cls.push('row-player');
      if (isEuroLeague) {
        if (idx < 6) cls.push('row-promo');
        else if (idx < 10) cls.push('row-playin');
      }
      var style = '';
      if (isEuroLeague && idx >= 6 && idx < 10 && !isMe) style = 'border-left:3px solid var(--gold-dark);';
      var played = numField(row, ['played', 'games', 'p', 'j', 'matches'], 0);
      var wins = numField(row, ['wins', 'w', 'v', 'victories'], 0);
      var losses = numField(row, ['losses', 'l', 'd', 'defeats'], 0);
      var diff = standingDiff(row);
      var pts = numField(row, ['pts', 'points', 'leaguePoints', 'tablePoints', 'pointsTable'], 0);
      if (played === 0 && (wins !== 0 || losses !== 0)) played = wins + losses;
      return '<tr class="' + cls.join(' ') + '"' + (style ? ' style="' + style + '"' : '') + '>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td>' + esc(teamName) + (isMe ? ' ★' : '') + '</td>' +
        '<td class="num-col">' + esc(played) + '</td>' +
        '<td class="num-col">' + esc(wins) + '</td>' +
        '<td class="num-col">' + esc(losses) + '</td>' +
        '<td class="num-col">' + (diff >= 0 ? '+' + diff : diff) + '</td>' +
        '<td class="num-col"><strong>' + esc(pts) + '</strong></td>' +
      '</tr>';
    }).join('');

    var legendHtml = '';
    if (isEuroLeague) {
      legendHtml = '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:10.5px;font-weight:700;color:var(--text-muted);padding:8px 10px;background:#F4F1EA;border-top:1.5px solid var(--border-ink);">' +
        'Top 6: Playoffs · 7–10: Play-In' +
      '</div>';
    } else if (opts.legend) {
      legendHtml = '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:10.5px;font-weight:700;color:var(--text-muted);padding:8px 10px;background:#F4F1EA;border-top:1.5px solid var(--border-ink);">' +
        esc(opts.legend) +
      '</div>';
    }

    return '<div class="card league-table-card">' +
      '<table class="league-table">' +
        '<thead><tr>' +
          '<th>#</th><th>Equipa</th><th class="num-col">J</th><th class="num-col">V</th><th class="num-col">D</th><th class="num-col">Dif</th><th class="num-col">PTS</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>' +
      legendHtml +
    '</div>';
  }

  function renderGroupCard(group, playerTeamId) {
    var label = group && group.label !== undefined && group.label !== null && String(group.label) !== ''
      ? String(group.label)
      : 'A';
    var labelText = label;
    if (!/^(grupo|group)\b/i.test(labelText) && !/^round/i.test(labelText) && !/^fase/i.test(labelText)) {
      labelText = 'Grupo ' + labelText;
    }
    var rows = Array.isArray(group && group.rows) ? group.rows : [];
    var rowsHtml = rows.map(function (row, idx) {
      var teamId = standingTeamId(row);
      var teamName = standingTeamName(row);
      var isMe = playerTeamId !== undefined && playerTeamId !== null && teamId !== null && teamId !== undefined &&
        String(teamId) === String(playerTeamId);
      var played = numField(row, ['played', 'games', 'p', 'j', 'matches'], 0);
      var wins = numField(row, ['wins', 'w', 'v', 'victories'], 0);
      var losses = numField(row, ['losses', 'l', 'd', 'defeats'], 0);
      var diff = standingDiff(row);
      var pts = numField(row, ['pts', 'points', 'leaguePoints', 'tablePoints', 'pointsTable'], 0);
      if (played === 0 && (wins !== 0 || losses !== 0)) played = wins + losses;
      return '<tr class="' + (isMe ? 'row-player' : '') + '">' +
        '<td>' + (idx + 1) + '</td>' +
        '<td>' + esc(teamName) + (isMe ? ' ★' : '') + '</td>' +
        '<td class="num-col">' + esc(played) + '</td>' +
        '<td class="num-col">' + esc(wins) + '</td>' +
        '<td class="num-col">' + esc(losses) + '</td>' +
        '<td class="num-col">' + (diff >= 0 ? '+' + diff : diff) + '</td>' +
        '<td class="num-col"><strong>' + esc(pts) + '</strong></td>' +
      '</tr>';
    }).join('');
    if (!rowsHtml) {
      rowsHtml = '<tr><td colspan="7" style="font-size:11px;color:var(--text-muted);padding:6px;">Sem classificação.</td></tr>';
    }
    return '<div class="card" style="margin-bottom:0;padding:10px;">' +
      '<div class="card-title-row" style="margin-bottom:6px;">' +
        '<h3 class="card-title" style="font-size:13px;">' + esc(labelText) + '</h3>' +
        '<span class="pill pill-dark" style="font-size:9px;padding:1px 5px;">' + esc(rows.length) + '</span>' +
      '</div>' +
      '<table class="league-table" style="font-size:10.5px;">' +
        '<thead><tr>' +
          '<th>#</th><th>Equipa</th><th class="num-col">J</th><th class="num-col">V</th><th class="num-col">D</th><th class="num-col">Dif</th><th class="num-col">PTS</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>' +
    '</div>';
  }

  function renderGroupCards(groups, playerTeamId, title) {
    if (!groups || !groups.length) return '';
    var cards = '';
    for (var i = 0; i < groups.length; i++) cards += renderGroupCard(groups[i], playerTeamId);
    return '<div style="margin-bottom:10px;">' +
      (title
        ? '<div class="card-title-row" style="margin-bottom:6px;"><h3 class="card-title">' + esc(title) + '</h3></div>'
        : '') +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;">' +
        cards +
      '</div>' +
    '</div>';
  }

  function getEuroChampionId(comp) {
    if (!comp || typeof comp !== 'object') return null;
    var direct = firstDefined(comp, ['championId', 'championTeamId', 'champion', 'winnerId', 'winner']);
    if (direct !== undefined) return resolveTeamIdFromRef(direct);
    if (comp.medals) {
      if (Array.isArray(comp.medals) && comp.medals.length) return resolveTeamIdFromRef(comp.medals[0]);
      if (typeof comp.medals === 'object' && comp.medals.gold !== undefined) return resolveTeamIdFromRef(comp.medals.gold);
    }
    return null;
  }

  function getEuroPhaseLabel(comp, compId) {
    if (!comp) return 'Liga Regular';
    var ph = comp.phase !== undefined && comp.phase !== null ? String(comp.phase).toLowerCase() : '';
    var finished = Boolean(comp.finished) || ph === 'finished' || ph === 'complete' || ph === 'completed' || ph === 'done' || ph === 'ended';
    if (finished) return 'Concluída';
    if (ph === 'final4' || ph === 'final_four' || ph === 'finalfour' ||
        ph.indexOf('final four') >= 0 || (ph.indexOf('final') >= 0 && ph.indexOf('four') >= 0)) return 'Final Four';
    if (ph.indexOf('playin') >= 0 || ph.indexOf('play-in') >= 0 || ph.indexOf('play_in') >= 0) return 'Play-In';
    if (ph.indexOf('playoff') >= 0 || ph.indexOf('knockout') >= 0 || ph.indexOf('semi') >= 0 ||
        ph.indexOf('quarter') >= 0 || ph === 'qf' || ph === 'sf' || ph === 'final') return 'Playoffs';
    if (ph.indexOf('group') >= 0) return 'Fase de Grupos';
    if (ph.indexOf('league') >= 0 || ph.indexOf('regular') >= 0) return 'Liga Regular';
    if (comp.knockout && !comp.playIn) return 'Playoffs';
    if (comp.playIn) return 'Play-In';
    return compId === 'euroleague' ? 'Liga Regular' : 'Fase de Grupos';
  }

  function isEuroFinished(comp, phaseLabel) {
    if (!comp) return false;
    var ph = comp.phase !== undefined && comp.phase !== null ? String(comp.phase).toLowerCase() : '';
    return Boolean(comp.finished) || ph === 'finished' || ph === 'complete' || ph === 'completed' ||
      ph === 'done' || ph === 'ended' || phaseLabel === 'Concluída';
  }

  function getExtraEuroGroupSections(comp) {
    var sections = [];
    var defs = [
      { title: 'Round of 16', keys: ['roundOf16Groups', 'roundOf16', 'r16Groups', 'r16', 'top16Groups', 'top16'] },
      { title: 'Round 2', keys: ['round2Groups', 'round2', 'roundTwoGroups', 'groupsRound2', 'secondPhaseGroups', 'secondPhase'] }
    ];
    for (var i = 0; i < defs.length; i++) {
      var groups = getCompGroups(comp, defs[i].keys);
      if (groups.length) sections.push({ title: defs[i].title, groups: groups });
    }
    return sections;
  }

  function normalizeEuroStages(bracket, labelMap) {
    if (!bracket || typeof bracket !== 'object') return [];
    var mapLabel = function (name) {
      if (!name) return 'Playoffs';
      if (typeof labelMap === 'function') {
        var mapped = labelMap(String(name));
        if (mapped) return mapped;
      }
      return String(name);
    };
    var stages = [];
    function addStage(name, seriesList, bestOf) {
      var list = [];
      if (Array.isArray(seriesList)) {
        for (var i = 0; i < seriesList.length; i++) {
          if (isSeriesObject(seriesList[i])) list.push(seriesList[i]);
        }
      }
      if (!list.length) return;
      stages.push({ name: mapLabel(name), series: list, bestOf: bestOf });
    }
    function seriesOf(obj) {
      if (Array.isArray(obj)) return obj;
      if (!obj || typeof obj !== 'object') return [];
      if (isSeriesObject(obj)) return [obj];
      var candidates = ['series', 'matchups', 'matches', 'pairs', 'ties', 'seriesList', 'results'];
      for (var i = 0; i < candidates.length; i++) {
        if (Array.isArray(obj[candidates[i]])) return obj[candidates[i]];
      }
      return [];
    }

    var normalized = normalizePlayoffStages(bracket);
    if (normalized && normalized.length) {
      for (var n = 0; n < normalized.length; n++) {
        var st = normalized[n];
        if (st && Array.isArray(st.series) && st.series.length) {
          addStage(st.name, st.series, st.bestOf);
        }
      }
      if (stages.length) return stages;
    }

    if (Array.isArray(bracket)) {
      for (var a = 0; a < bracket.length; a++) {
        var entry = bracket[a];
        if (!entry) continue;
        if (isSeriesObject(entry)) {
          addStage('Playoffs', [entry], 1);
        } else if (typeof entry === 'object') {
          var nm = firstDefined(entry, ['name', 'label', 'title', 'stageName', 'roundName', 'round', 'stage']);
          if (nm === undefined || nm === null || String(nm) === '') nm = 'Playoffs';
          addStage(String(nm), seriesOf(entry), firstDefined(entry, ['bestOf', 'bo', 'best_of']));
        }
      }
      if (stages.length) return stages;
    }

    var groupDefs = [
      { keys: ['playIn', 'play_in', 'playin'], label: 'Play-In' },
      { keys: ['roundOf16', 'round_of_16', 'r16', 'top16'], label: 'Round of 16' },
      { keys: ['quarterFinals', 'quarterfinals', 'quarters', 'qf'], label: 'Quartos-de-Final' },
      { keys: ['semiFinals', 'semifinals', 'semis', 'sf'], label: 'Meias-Finais' },
      { keys: ['finalFour', 'final_four', 'final4'], label: 'Final Four' },
      { keys: ['final', 'f'], label: 'FINAL' },
      { keys: ['thirdPlace', 'third_place', 'third', 'bronze'], label: '3.º Lugar' }
    ];
    for (var g = 0; g < groupDefs.length; g++) {
      var def = groupDefs[g];
      var found = false;
      for (var k = 0; k < def.keys.length && !found; k++) {
        var key = def.keys[k];
        if (bracket[key] === undefined || bracket[key] === null) continue;
        found = true;
        var val = bracket[key];
        if (val && typeof val === 'object' && !Array.isArray(val) && !isSeriesObject(val)) {
          if (def.label === 'Final Four') {
            var subKeys = [
              { keys: ['semiFinals', 'semifinals', 'semis', 'sf'], label: 'Meias-Finais' },
              { keys: ['final', 'f'], label: 'FINAL' }
            ];
            var handled = false;
            for (var sk = 0; sk < subKeys.length; sk++) {
              for (var si = 0; si < subKeys[sk].keys.length; si++) {
                var skey = subKeys[sk].keys[si];
                if (val[skey] === undefined || val[skey] === null) continue;
                addStage(subKeys[sk].label, seriesOf(val[skey]), firstDefined(val, ['bestOf', 'bo', 'best_of']));
                handled = true;
                break;
              }
            }
            if (handled) continue;
          }
          var nm2 = firstDefined(val, ['name', 'label', 'title', 'stageName', 'roundName']);
          var stageLabel = nm2 !== undefined && nm2 !== null && String(nm2) !== '' ? String(nm2) : def.label;
          var lst2 = seriesOf(val);
          if (lst2.length) addStage(stageLabel, lst2, firstDefined(val, ['bestOf', 'bo', 'best_of']));
        } else {
          var lst3 = seriesOf(val);
          if (lst3.length) addStage(def.label, lst3, firstDefined(bracket, ['bestOf', 'bo', 'best_of']));
        }
      }
    }
    return stages;
  }

  function renderEuroStages(stages, playerTeamId, defaultBestOf) {
    if (!stages || !stages.length) return '';
    var html = '';
    for (var i = 0; i < stages.length; i++) {
      var stage = stages[i];
      if (!stage || !Array.isArray(stage.series) || !stage.series.length) continue;
      var boNum = Number(stage.bestOf);
      var hasBo = isFinite(boNum) && boNum > 0;
      var boLabel = hasBo ? (boNum > 1 ? ('Bo' + Math.floor(boNum)) : 'Jogo Único') : 'Série';
      html +=
        '<div class="card" style="margin-bottom:10px;">' +
          '<div class="card-title-row" style="margin-bottom:6px;">' +
            '<h3 class="card-title">' + esc(stage.name) + '</h3>' +
            '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 6px;">' + esc(boLabel) + '</span>' +
          '</div>';
      for (var j = 0; j < stage.series.length; j++) {
        html += renderPlayoffSeriesCard(stage.series[j], hasBo ? boNum : defaultBestOf, playerTeamId, '');
      }
      html += '</div>';
    }
    return html;
  }

  function renderEuropeSubTab(state, player, season, europe) {
    player = player || {};
    europe = europe || {};
    var playerCompId = europe.playerCompId ? String(europe.playerCompId) : null;
    if (!viewEuroCompId || EURO_COMP_IDS.indexOf(viewEuroCompId) < 0) {
      viewEuroCompId = (playerCompId && EURO_COMP_IDS.indexOf(playerCompId) >= 0) ? playerCompId : 'euroleague';
    }
    var options = EURO_COMP_IDS.map(function (id) {
      var label = getCompName(id) + (playerCompId && playerCompId === id ? ' ★' : '');
      return '<option value="' + esc(id) + '"' + (viewEuroCompId === id ? ' selected' : '') + '>' +
        esc(label) +
      '</option>';
    }).join('');

    var html =
      '<div class="card" style="margin-bottom:10px;padding:10px;">' +
        '<div class="form-group" style="margin-bottom:0;">' +
          '<label class="form-label" for="lg-euro-comp-select">Competição Europeia</label>' +
          '<select id="lg-euro-comp-select" class="input-retro">' + options + '</select>' +
        '</div>' +
      '</div>';

    var compId = viewEuroCompId;
    var comp = europe[compId] || {};
    var compName = getCompName(compId);
    var phase = getEuroPhaseLabel(comp, compId);
    var finished = isEuroFinished(comp, phase);
    var championId = getEuroChampionId(comp);
    var championName = championId !== null && championId !== undefined ? teamNameFromRef(championId) : '';

    html +=
      '<div class="card-dark" style="margin-bottom:10px;">' +
        '<div class="flex-between" style="gap:8px;">' +
          '<div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">' + esc(compName) + '</div>' +
            '<div style="font-size:11.5px;color:var(--text-light-muted);">Fase atual: ' + esc(phase) + '</div>' +
          '</div>' +
          '<span class="pill ' + (finished ? 'pill-gold' : 'pill-green') + '">' + (finished ? 'CONCLUÍDA' : 'EM CURSO') + '</span>' +
        '</div>' +
      '</div>';

    if (finished && championName) {
      html +=
        '<div class="card" style="margin-bottom:10px;background:#FEF3C7;border-left:3px solid var(--gold-dark);">' +
          '<div class="card-title-row" style="margin-bottom:4px;">' +
            '<h3 class="card-title">🏆 Campeão</h3>' +
            '<span class="pill pill-gold">' + esc(championName) + '</span>' +
          '</div>' +
        '</div>';
    }

    if (compId === 'euroleague') {
      var standings = getCompStandings(comp);
      if (standings.length) {
        html += renderStandingsTable(standings, player.teamId, { euroLeague: true });
      } else {
        var elGroups = getEuroGroups(comp);
        if (elGroups.length) html += renderGroupCards(elGroups, player.teamId, '');
        else html += '<div class="card"><div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">Classificação ainda não disponível.</div></div>';
      }
    } else {
      var groups = getEuroGroups(comp);
      if (groups.length) {
        html += renderGroupCards(groups, player.teamId, '');
      } else {
        var fallbackStandings = getCompStandings(comp);
        if (fallbackStandings.length) html += renderStandingsTable(fallbackStandings, player.teamId, { euroLeague: false });
        else html += '<div class="card"><div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">Fase de grupos ainda não disponível.</div></div>';
      }
      var extraSections = getExtraEuroGroupSections(comp);
      for (var e = 0; e < extraSections.length; e++) {
        html += renderGroupCards(extraSections[e].groups, player.teamId, extraSections[e].title);
      }
    }

    var hasPlayIn = comp.playIn !== undefined && comp.playIn !== null;
    var hasKnockout = comp.knockout !== undefined && comp.knockout !== null;
    if (hasPlayIn || hasKnockout) {
      if (hasPlayIn) {
        var playInHtml = renderPlayInCard(comp.playIn, player.teamId);
        if (!playInHtml) {
          var playInStages = normalizeEuroStages(comp.playIn);
          if (playInStages.length) playInHtml = renderEuroStages(playInStages, player.teamId, 1);
        }
        html += playInHtml;
      }
      if (hasKnockout) {
        var koStages = normalizeEuroStages(comp.knockout);
        if (koStages.length) html += renderEuroStages(koStages, player.teamId, 1);
      }
    }

    return html;
  }

  function getEuroGroups(comp) {
    return getCompGroups(comp, ['groups', 'groupStage', 'groupStandings', 'groupsStandings', 'groupPhase']);
  }

  function normalizeSummerType(t) {
    if (!t) return null;
    var s = String(t).toLowerCase();
    if (s.indexOf('eurobasket') >= 0 || s.indexOf('euro') >= 0) return 'fiba_eurobasket';
    if (s.indexOf('world') >= 0 || s.indexOf('mundial') >= 0) return 'fiba_world_cup';
    if (s.indexOf('olymp') >= 0 || s.indexOf('olim') >= 0 || s.indexOf('jogos') >= 0) return 'fiba_olympics';
    return s;
  }

  function getSummerLabel(summerType) {
    var t = normalizeSummerType(summerType);
    if (!t) return 'Verão Livre · Janelas de Qualificação';
    return SUMMER_LABELS[t] || 'Verão Livre · Janelas de Qualificação';
  }

  function isMatchObject(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
    return m.homeId !== undefined || m.awayId !== undefined || m.homeTeamId !== undefined ||
      m.awayTeamId !== undefined || m.home !== undefined || m.away !== undefined ||
      m.teamAId !== undefined || m.teamBId !== undefined;
  }

  function normalizeWindowLabel(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback || '';
    var s = String(raw).toLowerCase();
    if (s.indexOf('nov') >= 0) return 'Nov';
    if (s.indexOf('fev') >= 0 || s.indexOf('feb') >= 0) return 'Fev';
    if (s === '1' || s === 'window1') return 'Nov';
    if (s === '2' || s === 'window2') return 'Fev';
    if (s.indexOf('jan') >= 0) return 'Jan';
    return String(raw);
  }

  function collectWindowMatches(intl) {
    var out = [];
    if (!intl || typeof intl !== 'object') return out;
    var seen = [];
    function addMatch(m, winLabel) {
      if (!isMatchObject(m)) return;
      if (seen.indexOf(m) >= 0) return;
      seen.push(m);
      var win = m.window !== undefined ? m.window :
        (m.windowId !== undefined ? m.windowId :
          (m.windowName !== undefined ? m.windowName : (m.phase !== undefined ? m.phase : null)));
      out.push({ match: m, window: normalizeWindowLabel(win, normalizeWindowLabel(winLabel, '')) });
    }
    function collect(raw, defaultWin, depth) {
      if (depth > 4 || raw === undefined || raw === null) return;
      if (Array.isArray(raw)) {
        for (var i = 0; i < raw.length; i++) {
          var item = raw[i];
          if (!item) continue;
          if (isMatchObject(item)) {
            addMatch(item, defaultWin);
          } else if (typeof item === 'object') {
            var itemLabel = item.window !== undefined ? item.window :
              (item.name !== undefined ? item.name :
                (item.label !== undefined ? item.label :
                  (item.id !== undefined ? item.id : (item.key !== undefined ? item.key : defaultWin))));
            if (item.matches !== undefined) collect(item.matches, itemLabel, depth + 1);
            else if (item.games !== undefined) collect(item.games, itemLabel, depth + 1);
            else if (item.fixtures !== undefined) collect(item.fixtures, itemLabel, depth + 1);
            else collect(item, defaultWin, depth + 1);
          }
        }
        return;
      }
      if (typeof raw === 'object') {
        if (isMatchObject(raw)) {
          addMatch(raw, defaultWin);
          return;
        }
        var baseLabel = raw.window !== undefined ? raw.window :
          (raw.name !== undefined ? raw.name :
            (raw.label !== undefined ? raw.label :
              (raw.id !== undefined ? raw.id : (raw.key !== undefined ? raw.key : defaultWin))));
        if (raw.matches !== undefined) { collect(raw.matches, baseLabel, depth + 1); if (raw.fixtures === undefined && raw.games === undefined) return; }
        if (raw.games !== undefined) { collect(raw.games, baseLabel, depth + 1); if (raw.fixtures === undefined) return; }
        if (raw.fixtures !== undefined) { collect(raw.fixtures, baseLabel, depth + 1); return; }
        var keys = Object.keys(raw);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          var val = raw[key];
          if (val === undefined || val === null || typeof val !== 'object') continue;
          collect(val, normalizeWindowLabel(key, defaultWin), depth + 1);
        }
      }
    }
    var candidateKeys = ['windowMatches', 'windows', 'fibaWindows', 'fibaWindowMatches', 'qualifyingMatches',
      'qualifiers', 'fibaWindow', 'window', 'qualificationMatches', 'fibaQualifiers'];
    for (var i = 0; i < candidateKeys.length; i++) {
      var key = candidateKeys[i];
      if (intl[key] !== undefined && intl[key] !== null) {
        collect(intl[key], '', 0);
        if (out.length) return out;
      }
    }
    if (!out.length) {
      var intlKeys = Object.keys(intl);
      for (var j = 0; j < intlKeys.length; j++) {
        var ik = intlKeys[j];
        if (ik === 'summerTournament' || ik === 'summerType') continue;
        var val = intl[ik];
        if (val && typeof val === 'object') collect(val, ik, 0);
      }
    }
    return out;
  }

  function renderFibaWindowsCard(matches, ntId) {
    matches = Array.isArray(matches) ? matches : [];
    var grouped = {};
    var extras = [];
    var order = ['Nov', 'Fev', 'Jan'];
    for (var i = 0; i < matches.length; i++) {
      var w = matches[i] && matches[i].window ? String(matches[i].window) : 'Janela';
      if (!grouped[w]) {
        grouped[w] = [];
        if (order.indexOf(w) < 0) extras.push(w);
      }
      grouped[w].push(matches[i]);
    }
    var labels = [];
    for (var o = 0; o < order.length; o++) if (grouped[order[o]]) labels.push(order[o]);
    for (var e = 0; e < extras.length; e++) labels.push(extras[e]);
    var rows = '';
    for (var l = 0; l < labels.length; l++) {
      var lbl = labels[l];
      var list = grouped[lbl] || [];
      if (!list.length) continue;
      rows += '<div style="padding:4px 0;font-size:10px;font-weight:900;text-transform:uppercase;color:var(--text-muted);letter-spacing:0.5px;">' + esc(lbl) + '</div>';
      for (var m = 0; m < list.length; m++) {
        var match = list[m].match || {};
        var homeId = resolveTeamIdFromRef(firstDefined(match, ['homeId', 'homeTeamId', 'home', 'teamAId']));
        var awayId = resolveTeamIdFromRef(firstDefined(match, ['awayId', 'awayTeamId', 'away', 'teamBId']));
        var homeName = homeId !== undefined && homeId !== null ? teamNameFromId(homeId, 'Equipa') : 'Equipa';
        var awayName = awayId !== undefined && awayId !== null ? teamNameFromId(awayId, 'Equipa') : 'Equipa';
        var hs = pickNumeric(match, ['homeScore', 'homePts', 'scoreHome', 'homePoints']);
        var as = pickNumeric(match, ['awayScore', 'awayPts', 'scoreAway', 'awayPoints']);
        var played = match.played !== false && hs !== null && as !== null;
        var scoreHtml = played
          ? '<span class="pill pill-dark">' + esc(hs) + ' - ' + esc(as) + '</span>'
          : '<span class="pill pill-orange">A JOGAR</span>';
        var dayLabel = '';
        if (match.dateLabel !== undefined && match.dateLabel !== null && String(match.dateLabel) !== '') dayLabel = String(match.dateLabel);
        else if (match.day !== undefined && match.day !== null && isFinite(Number(match.day))) dayLabel = 'Dia ' + Math.floor(Number(match.day));
        var isPlayer = ntId !== undefined && ntId !== null &&
          ((homeId !== undefined && homeId !== null && String(homeId) === String(ntId)) ||
           (awayId !== undefined && awayId !== null && String(awayId) === String(ntId)));
        rows +=
          '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);gap:6px;' +
            (isPlayer ? 'background:#FFF1EB;border-left:3px solid var(--orange);' : '') + '">' +
            (dayLabel ? '<span style="font-size:10px;font-weight:800;color:var(--text-muted);width:44px;flex-shrink:0;">' + esc(dayLabel) + '</span>' : '') +
            '<span style="font-size:12px;font-weight:700;flex:1;min-width:0;">' + esc(homeName) +
              ' <span style="color:var(--text-muted);">vs</span> ' + esc(awayName) + '</span>' +
            scoreHtml +
          '</div>';
      }
    }
    if (!rows) {
      rows = '<div style="font-size:11.5px;color:var(--text-muted);padding:6px 2px;">Sem jogos de qualificação agendados. As janelas decorrem em Novembro e Fevereiro.</div>';
    }
    return '<div class="card" style="margin-bottom:10px;">' +
      '<div class="card-title-row" style="margin-bottom:6px;">' +
        '<h3 class="card-title">Janelas de Qualificação (Nov &amp; Fev)</h3>' +
        '<span class="pill pill-dark">' + esc(matches.length) + ' jogos</span>' +
      '</div>' +
      rows +
    '</div>';
  }

  function getSummerGroups(st) {
    if (!st || typeof st !== 'object') return [];
    return getCompGroups(st, ['groups', 'groupStage', 'groupStandings', 'groupsStandings', 'groupPhase', 'standings']);
  }

  function summerHasData(st) {
    if (!st || typeof st !== 'object') return false;
    if (getSummerGroups(st).length) return true;
    if (st.knockout || st.bracket || st.playoffs || st.knockoutStage || st.stages || st.rounds || st.qf || st.sf || st.final || st.series) return true;
    if (getEuroChampionId(st) !== null) return true;
    var phase = st.phase !== undefined && st.phase !== null ? String(st.phase).toLowerCase() : '';
    return Boolean(phase && phase !== 'upcoming' && phase !== 'scheduled' && phase !== 'not_started' && phase !== 'preview' && phase !== 'pending');
  }

  function fibaStageLabel(name) {
    var s = String(name || '').toLowerCase();
    if (s.indexOf('final four') >= 0 || s.indexOf('final4') >= 0 || s.indexOf('final_four') >= 0) return 'Final Four';
    if (s.indexOf('3.') >= 0 || s.indexOf('terceiro') >= 0 || s.indexOf('bronze') >= 0 || s.indexOf('third') >= 0) return '3.º Lugar';
    if (s.indexOf('quart') >= 0 || s.indexOf('qf') >= 0) return 'Quartos';
    if (s.indexOf('meia') >= 0 || s.indexOf('semi') >= 0 || s === 'sf') return 'Meias';
    if (s.indexOf('final') >= 0) return 'FINAL';
    return name;
  }

  function getStageSeriesWinner(series, stageBestOf) {
    if (!series || typeof series !== 'object') return null;
    var w = firstDefined(series, ['winnerId', 'winner', 'winningTeamId']);
    if (w !== undefined) return resolveTeamIdFromRef(w);
    var wins = seriesWins(series);
    var bo = seriesBestOf(series, stageBestOf);
    var need = bo > 1 ? Math.floor(bo / 2) + 1 : 1;
    if (wins[0] >= need && wins[0] > wins[1]) return seriesHighId(series);
    if (wins[1] >= need && wins[1] > wins[0]) return seriesLowId(series);
    return null;
  }

  function getMedalIds(st, stages) {
    var ids = [null, null, null];
    if (st && typeof st === 'object') {
      var direct = getEuroChampionId(st);
      if (direct !== null && direct !== undefined) ids[0] = direct;
      var r = firstDefined(st, ['runnerUpId', 'runnerUp', 'secondId', 'second', 'silverId', 'silver']);
      if (r !== undefined) ids[1] = resolveTeamIdFromRef(r);
      var t = firstDefined(st, ['thirdPlaceId', 'thirdId', 'thirdPlace', 'third', 'bronzeId', 'bronze']);
      if (t !== undefined) ids[2] = resolveTeamIdFromRef(t);
      if (st.medals) {
        if (Array.isArray(st.medals)) {
          if (ids[0] === null && st.medals[0] !== undefined) ids[0] = resolveTeamIdFromRef(st.medals[0]);
          if (ids[1] === null && st.medals[1] !== undefined) ids[1] = resolveTeamIdFromRef(st.medals[1]);
          if (ids[2] === null && st.medals[2] !== undefined) ids[2] = resolveTeamIdFromRef(st.medals[2]);
        } else if (typeof st.medals === 'object') {
          if (ids[0] === null && st.medals.gold !== undefined) ids[0] = resolveTeamIdFromRef(st.medals.gold);
          if (ids[1] === null && st.medals.silver !== undefined) ids[1] = resolveTeamIdFromRef(st.medals.silver);
          if (ids[2] === null && st.medals.bronze !== undefined) ids[2] = resolveTeamIdFromRef(st.medals.bronze);
        }
      }
      if (st.podium && Array.isArray(st.podium)) {
        if (ids[0] === null && st.podium[0] !== undefined) ids[0] = resolveTeamIdFromRef(st.podium[0]);
        if (ids[1] === null && st.podium[1] !== undefined) ids[1] = resolveTeamIdFromRef(st.podium[1]);
        if (ids[2] === null && st.podium[2] !== undefined) ids[2] = resolveTeamIdFromRef(st.podium[2]);
      }
    }
    if (stages && stages.length) {
      var finalStage = null;
      var thirdStage = null;
      for (var i = 0; i < stages.length; i++) {
        var stage = stages[i] || {};
        var nm = String(stage.name || '');
        var low = nm.toLowerCase();
        if (low.indexOf('3.') >= 0 || low.indexOf('third') >= 0 || low.indexOf('bronze') >= 0 || low.indexOf('terceiro') >= 0) {
          thirdStage = stage;
        }
        if (low.indexOf('final') >= 0 && low.indexOf('four') < 0 && low.indexOf('semi') < 0) {
          finalStage = stage;
        }
      }
      if (!finalStage && stages.length) finalStage = stages[stages.length - 1];
      if (finalStage && Array.isArray(finalStage.series) && finalStage.series.length) {
        var finalSeries = finalStage.series[finalStage.series.length - 1];
        var winner = getStageSeriesWinner(finalSeries, finalStage.bestOf);
        if (winner !== null && winner !== undefined) {
          if (ids[0] === null || ids[0] === undefined) ids[0] = winner;
          if (ids[1] === null || ids[1] === undefined) {
            var highId = seriesHighId(finalSeries);
            var lowId = seriesLowId(finalSeries);
            if (String(highId) === String(winner)) ids[1] = lowId;
            else if (String(lowId) === String(winner)) ids[1] = highId;
          }
        }
      }
      if (thirdStage && Array.isArray(thirdStage.series) && thirdStage.series.length) {
        var thirdWinner = getStageSeriesWinner(thirdStage.series[thirdStage.series.length - 1], thirdStage.bestOf);
        if (ids[2] === null && thirdWinner !== null && thirdWinner !== undefined) ids[2] = thirdWinner;
      }
    }
    return ids;
  }

  function renderMedalsBanner(medals, summerType) {
    if (!medals || medals.length === 0) return '';
    var names = [];
    for (var i = 0; i < medals.length; i++) {
      names.push(medals[i] !== null && medals[i] !== undefined ? teamNameFromRef(medals[i]) : '');
    }
    if (!names[0] && !names[1] && !names[2]) return '';
    var title = summerType === 'fiba_olympics' ? '🏆 Pódio Olímpico' : '🏆 Campeão';
    var html = '<div class="card" style="margin-bottom:10px;background:#FEF3C7;border-left:3px solid var(--gold-dark);">' +
      '<div class="card-title-row" style="margin-bottom:4px;">' +
        '<h3 class="card-title">' + title + '</h3>' +
        (names[0] ? '<span class="pill pill-gold">' + esc(names[0]) + '</span>' : '') +
      '</div>';
    if (names[1] || names[2]) {
      html += '<div style="font-size:12px;font-weight:800;display:flex;flex-wrap:wrap;gap:8px;">';
      if (names[1]) html += '<span>🥈 ' + esc(names[1]) + '</span>';
      if (names[2]) html += '<span>🥉 ' + esc(names[2]) + '</span>';
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function renderFibaSummerCard(intl, player, nt, summerType, summerLabel) {
    var st = intl && intl.summerTournament ? intl.summerTournament : null;
    if (!st || typeof st !== 'object') {
      if (!summerType) {
        return '<div class="card" style="margin-bottom:10px;">' +
          '<div class="card-title-row" style="margin-bottom:6px;">' +
            '<h3 class="card-title">Torneio de Verão</h3>' +
            '<span class="pill pill-dark">VERÃO LIVRE</span>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-muted);">Sem grande torneio nesta época. As Janelas de Qualificação realizam-se em Novembro e Fevereiro.</div>' +
        '</div>';
      }
      return '<div class="card" style="margin-bottom:10px;">' +
        '<div class="card-title-row" style="margin-bottom:6px;">' +
          '<h3 class="card-title">Torneio de Verão · ' + esc(summerLabel) + '</h3>' +
          '<span class="pill pill-orange">PRÓXIMO</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--text-muted);">Começa no final de junho, depois dos Playoffs.</div>' +
      '</div>';
    }
    var phase = st.phase !== undefined && st.phase !== null ? String(st.phase).toLowerCase() : '';
    var finished = phase === 'finished' || phase === 'complete' || phase === 'completed' || st.finished === true;
    if (!summerHasData(st) && !finished) {
      return '<div class="card" style="margin-bottom:10px;">' +
        '<div class="card-title-row" style="margin-bottom:6px;">' +
          '<h3 class="card-title">Torneio de Verão · ' + esc(summerLabel) + '</h3>' +
          '<span class="pill pill-orange">PRÓXIMO</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--text-muted);">Começa no final de junho, depois dos Playoffs.</div>' +
      '</div>';
    }
    var groups = getSummerGroups(st);
    var bracket = st.knockout || st.bracket || st.playoffs || st.knockoutStage || null;
    var stages = normalizeEuroStages(bracket || st, fibaStageLabel);
    var ntId = nt && nt.id !== undefined && nt.id !== null ? nt.id : (nt && nt.teamId !== undefined ? nt.teamId : null);
    var html =
      '<div class="card-dark" style="margin-bottom:10px;">' +
        '<div class="flex-between" style="gap:8px;">' +
          '<div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">Torneio de Verão · ' + esc(summerLabel) + '</div>' +
            '<div style="font-size:11.5px;color:var(--text-light-muted);">Fase de Grupos · Eliminatórias</div>' +
          '</div>' +
          '<span class="pill ' + (finished ? 'pill-gold' : 'pill-green') + '">' + (finished ? 'CONCLUÍDO' : 'EM CURSO') + '</span>' +
        '</div>' +
      '</div>';
    if (groups.length) html += renderGroupCards(groups, ntId, 'Fase de Grupos');
    if (stages.length) html += renderEuroStages(stages, ntId, 1);
    var medals = getMedalIds(st, stages);
    if (medals[0] !== null && medals[0] !== undefined) html += renderMedalsBanner(medals, summerType);
    if (!groups.length && !stages.length && (medals[0] === null || medals[0] === undefined)) {
      html += '<div class="card"><div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">Torneio ainda sem dados disponíveis.</div></div>';
    }
    return html;
  }

  function renderFibaSubTab(state, player, season) {
    player = player || {};
    season = season || {};
    var intl = season.intl && typeof season.intl === 'object' ? season.intl : {};
    var euro = NSB.systems && NSB.systems.europe;
    var nt = null;
    if (euro && typeof euro.getPlayerNationalTeam === 'function') {
      try { nt = euro.getPlayerNationalTeam(state); } catch (e) { nt = null; }
    }
    if (!nt && player.countryId && euro && typeof euro.getNationalTeam === 'function') {
      try { nt = euro.getNationalTeam(player.countryId); } catch (e2) { nt = null; }
    }
    if (typeof nt === 'string') nt = { name: nt };
    if (!nt || typeof nt !== 'object') {
      nt = { id: player.countryId !== undefined && player.countryId !== null ? player.countryId : '', name: 'Seleção Nacional', short: '—' };
    }
    var ntId = nt.id !== undefined && nt.id !== null ? nt.id :
      (nt.teamId !== undefined && nt.teamId !== null ? nt.teamId :
        (player.countryId !== undefined && player.countryId !== null ? player.countryId : ''));
    var ntName = firstDefined(nt, ['name', 'fullName', 'title']);
    if (ntName === undefined || ntName === null || String(ntName) === '') ntName = 'Seleção Nacional';
    var ntShort = firstDefined(nt, ['short', 'shortName', 'abbr']);
    if (ntShort === undefined || ntShort === null || String(ntShort) === '') ntShort = '—';

    var cs = player.careerStats || {};
    var caps = numField(player, ['intlCaps', 'caps'], null);
    if (caps === null) caps = numField(cs, ['intlCaps', 'caps'], null);
    if (caps === null) caps = numField(intl, ['caps', 'intlCaps'], null);
    if (caps === null) caps = numField(nt, ['caps', 'intlCaps'], 0);
    var pts = numField(player, ['intlPoints', 'points'], null);
    if (pts === null) pts = numField(cs, ['intlPoints', 'points'], null);
    if (pts === null) pts = numField(intl, ['points', 'intlPoints'], null);
    if (pts === null) pts = numField(nt, ['points', 'intlPoints'], 0);

    var seasonNumber = numOr(season.number, 1);
    var summerType = normalizeSummerType(intl.summerType || (intl.summerTournament && intl.summerTournament.type));
    var summerLabel = getSummerLabel(summerType);

    var html =
      '<div class="card-dark" style="margin-bottom:10px;">' +
        '<div class="flex-between" style="gap:8px;align-items:flex-start;">' +
          '<div style="min-width:0;">' +
            '<div style="font-size:10px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:var(--text-light-muted);">Seleção Nacional</div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">' +
              esc(ntName) + ' <span style="font-size:12px;color:var(--text-light-muted);">' + esc(ntShort) + '</span>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-light-muted);">Ciclo FIBA de 4 anos · Época ' + esc(seasonNumber) + '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;flex-shrink:0;">' +
            '<span class="pill pill-gold">' + esc(caps) + ' CAPS</span>' +
            '<span class="pill pill-dark">' + esc(pts) + ' PTS</span>' +
          '</div>' +
        '</div>' +
        '<div style="margin-top:8px;padding:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.05);">' +
          '<div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--text-light-muted);">Torneio de Verão · Ciclo 4 Anos</div>' +
          '<div style="font-family:var(--font-display);font-weight:900;font-size:15px;color:var(--gold);">' + esc(summerLabel) + '</div>' +
        '</div>' +
      '</div>';

    html += renderFibaWindowsCard(collectWindowMatches(intl), ntId);
    html += renderFibaSummerCard(intl, player, nt, summerType, summerLabel);
    return html;
  }

  NSB.ui.screens.league = {
    render: function (container, state) {
      if (!state && NSB.core && NSB.core.store && typeof NSB.core.store.getState === 'function') {
        state = NSB.core.store.getState();
      }
      if (!state) return;

      var player = state.player || {};
      var season = state.season || {};
      var careerKey = [
        player.name || '',
        player.teamId || '',
        player.divisionId || '',
        numOr(season.number, 1)
      ].join('|');
      if (lastCareerKey !== null && lastCareerKey !== careerKey) {
        viewCountryId = null;
        viewDivisionId = null;
        viewEuroCompId = null;
      }
      lastCareerKey = careerKey;

      var isWorld = Boolean(typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state));
      var isWorldV3 = isWorld && isWorldV3State(state);
      if (subTab === 'playoffs' && !isWorld) subTab = 'table';
      if ((subTab === 'europe' || subTab === 'fiba') && !isWorldV3) subTab = 'table';
      var div = null;
      var viewedDiv = null;
      var viewedLeague = null;
      var viewCountries = [];
      var viewDivisions = [];
      var ownDivisionView = false;
      var playerCountryId = player.countryId;
      var playerDivisionId = player.divisionId;

      if (isWorld) {
        viewCountries = (NSB.data && typeof NSB.data.getCountries === 'function')
          ? (NSB.data.getCountries(true) || [])
          : [];
        var validCountry = function (id) {
          if (id === undefined || id === null) return false;
          var key = String(id);
          for (var i = 0; i < viewCountries.length; i++) {
            if (viewCountries[i] && String(viewCountries[i].id) === key) return true;
          }
          return false;
        };
        if (!validCountry(viewCountryId)) {
          if (validCountry(playerCountryId)) viewCountryId = playerCountryId;
          else viewCountryId = viewCountries.length ? viewCountries[0].id : null;
        }
        viewDivisions = getDivisionsForCountry(viewCountryId);
        var validDivision = function (id) {
          if (id === undefined || id === null) return false;
          var key = String(id);
          for (var j = 0; j < viewDivisions.length; j++) {
            if (viewDivisions[j] && String(viewDivisions[j].id) === key) return true;
          }
          return false;
        };
        if (!validDivision(viewDivisionId)) {
          if (validDivision(playerDivisionId)) viewDivisionId = playerDivisionId;
          else viewDivisionId = viewDivisions.length ? viewDivisions[0].id : null;
        }
        viewedDiv = resolveDivisionById(viewDivisionId, true);
        if (viewDivisionId !== null && viewDivisionId !== undefined &&
            NSB.systems.league && typeof NSB.systems.league.getLeagueState === 'function') {
          viewedLeague = NSB.systems.league.getLeagueState(state, viewDivisionId);
        }
        if (!viewedLeague) viewedLeague = { standings: [], topScorers: [] };
        ownDivisionView = String(viewDivisionId) === String(playerDivisionId);
      } else if (NSB.data && typeof NSB.data.getDivision === 'function') {
        div = NSB.data.getDivision(playerDivisionId);
      }

      var headerDiv;
      if (isWorld) {
        headerDiv = (subTab === 'table' || subTab === 'scorers' || subTab === 'playoffs')
          ? viewedDiv
          : resolveDivisionById(playerDivisionId, true);
      } else {
        headerDiv = div;
      }
      if (!headerDiv) headerDiv = viewedDiv || div;
      var headerName = headerDiv && headerDiv.name !== undefined && headerDiv.name !== null && headerDiv.name !== ''
        ? String(headerDiv.name)
        : 'Liga';
      if (subTab === 'europe') headerName = 'Europa';
      else if (subTab === 'fiba') headerName = 'FIBA';
      var seasonNumber = numOr(season.number, 1);

      var html =
        '<div class="section-header">' +
          '<h2 class="section-title">' + esc(headerName) + '</h2>' +
          '<span class="section-tag">Época ' + esc(seasonNumber) + '</span>' +
        '</div>' +

        '<div class="subtabs">' +
          subTabBtn('table', 'Tabela') +
          (isWorld ? subTabBtn('playoffs', 'Playoffs') : '') +
          (isWorldV3 ? subTabBtn('europe', 'Europa') + subTabBtn('fiba', 'FIBA') : '') +
          subTabBtn('cup', 'Taça') +
          subTabBtn('scorers', 'Pontos') +
          subTabBtn('career', 'Carreira') +
        '</div>';

      var selectorHtml = '';
      if (isWorld && (subTab === 'table' || subTab === 'scorers' || subTab === 'playoffs')) {
        var countryOptions = viewCountries.map(function (country) {
          if (!country) return '';
          var flag = country.flag ? String(country.flag) : '';
          var cname = country.name !== undefined && country.name !== null
            ? String(country.name)
            : (country.id !== undefined && country.id !== null ? String(country.id) : '');
          var label = (flag ? flag + ' ' : '') + cname;
          if (String(country.id) === String(playerCountryId)) label += ' ★';
          var selectedCountry = String(country.id) === String(viewCountryId);
          return '<option value="' + esc(country.id) + '"' + (selectedCountry ? ' selected' : '') + '>' +
            esc(label) +
          '</option>';
        }).join('');
        var divisionOptions = viewDivisions.map(function (d) {
          if (!d) return '';
          var selectedDiv = String(d.id) === String(viewDivisionId);
          return '<option value="' + esc(d.id) + '"' + (selectedDiv ? ' selected' : '') + '>' +
            esc(divisionOptionLabel(d)) +
          '</option>';
        }).join('');
        selectorHtml =
          '<div class="card" style="margin-bottom:10px;padding:10px;">' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<div class="form-group" style="margin-bottom:0;">' +
                '<label class="form-label" for="lg-country-select">País</label>' +
                '<select id="lg-country-select" class="input-retro">' + countryOptions + '</select>' +
              '</div>' +
              '<div class="form-group" style="margin-bottom:0;">' +
                '<label class="form-label" for="lg-div-select">Divisão</label>' +
                '<select id="lg-div-select" class="input-retro">' + divisionOptions + '</select>' +
              '</div>' +
            '</div>' +
          '</div>';
      }

      if (subTab === 'table') {
        html += selectorHtml;

        var standings = isWorld
          ? (Array.isArray(viewedLeague.standings) ? viewedLeague.standings : [])
          : (Array.isArray(season.standings) ? season.standings : []);
        var viewedTier = isWorld ? numOr(viewedDiv && viewedDiv.tier, 0) : 0;
        var promoSpots = isWorld ? Math.max(0, Math.floor(numOr(viewedDiv && viewedDiv.promoSpots, 0))) : 0;
        var relegSpots = isWorld ? Math.max(0, Math.floor(numOr(viewedDiv && viewedDiv.relegSpots, 0))) : 0;
        var totalTeams = standings.length;
        var t1Format = (isWorld && viewedTier === 1 && viewedDiv) ? viewedDiv.playoffFormat : null;
        var t1PlayInEnd = (t1Format && Array.isArray(t1Format.playInRange) && t1Format.playInRange.length >= 2)
          ? Math.floor(numOr(t1Format.playInRange[1], 0))
          : 0;
        var t1DirectSpots = (isWorld && viewedTier === 1)
          ? getPlayoffSpots(viewedDiv, t1Format)
          : 0;
        var t1HasPlayIn = Boolean(t1Format && String(t1Format.type || '').toLowerCase().indexOf('playin') >= 0 && t1PlayInEnd > t1DirectSpots);

        var rowsHtml = standings.map(function (row, idx) {
          var team = resolveTeam(row && row.teamId);
          var teamName = team.name !== undefined && team.name !== null ? String(team.name) : 'Equipa';
          var isMe = String(row && row.teamId) === String(player.teamId);
          var cls = [];
          var rowStyle = '';
          if (isMe) cls.push('row-player');
          if (isWorld) {
            if (viewedTier === 1) {
              if (idx < t1DirectSpots) cls.push('row-promo');
              else if (t1HasPlayIn && idx < t1PlayInEnd) {
                cls.push('row-playin');
                if (!isMe) rowStyle = 'border-left:3px solid var(--gold-dark);';
              }
            } else if (promoSpots > 0 && viewedTier > 1 && idx < promoSpots) {
              cls.push('row-promo');
            }
            if (relegSpots > 0 && idx >= totalTeams - relegSpots) cls.push('row-releg');
          } else {
            if (idx < 2 && player.divisionId > 1) cls.push('row-promo');
            if (idx >= 6 && player.divisionId < 3) cls.push('row-releg');
          }
          var diff = numOr(row && row.pf, 0) - numOr(row && row.pa, 0);
          return (
            '<tr class="' + cls.join(' ') + '"' + (rowStyle ? ' style="' + rowStyle + '"' : '') + '>' +
              '<td>' + (idx + 1) + '</td>' +
              '<td>' + esc(teamName) + (isMe ? ' ★' : '') + '</td>' +
              '<td class="num-col">' + esc(numOr(row && row.played, 0)) + '</td>' +
              '<td class="num-col">' + esc(numOr(row && row.wins, 0)) + '</td>' +
              '<td class="num-col">' + esc(numOr(row && row.losses, 0)) + '</td>' +
              '<td class="num-col">' + (diff >= 0 ? '+' + diff : diff) + '</td>' +
              '<td class="num-col"><strong>' + esc(numOr(row && row.pts, 0)) + '</strong></td>' +
            '</tr>'
          );
        }).join('');

        var legendHtml;
        if (isWorld) {
          legendHtml = '';
          if (viewedTier === 1) {
            legendHtml += '<span style="color:var(--gold-dark);">★ 1.º: Campeão Nacional</span>';
            if (t1HasPlayIn) {
              legendHtml += '<span style="color:var(--green-dark);">■ Top ' + t1DirectSpots + ': Playoffs</span>';
              legendHtml += '<span style="color:var(--gold-dark);">■ ' + (t1DirectSpots + 1) + '–' + t1PlayInEnd + ': Play-In</span>';
            } else {
              legendHtml += '<span style="color:var(--green-dark);">■ Top ' + t1DirectSpots + ': Playoffs</span>';
            }
          } else if (viewedTier > 1 && promoSpots > 0) {
            legendHtml += '<span style="color:var(--green-dark);">■ Top ' + promoSpots + ': Subida</span>';
          }
          if (relegSpots > 0) {
            legendHtml += '<span style="color:var(--red);">■ Últimos ' + relegSpots + ': Descida</span>';
          }
        } else {
          legendHtml =
            (player.divisionId > 1
              ? '<span style="color:var(--green-dark);">■ Top 2: Subida</span>'
              : '<span style="color:var(--gold-dark);">★ 1.º: Campeão Nacional</span>') +
            (player.divisionId < 3
              ? '<span style="color:var(--red);">■ Últimos 2: Descida</span>'
              : '');
        }

        html +=
          '<div class="card league-table-card">' +
            '<table class="league-table">' +
              '<thead><tr>' +
                '<th>#</th><th>Equipa</th><th class="num-col">J</th><th class="num-col">V</th><th class="num-col">D</th><th class="num-col">Dif</th><th class="num-col">PTS</th>' +
              '</tr></thead>' +
              '<tbody>' +
                rowsHtml +
              '</tbody>' +
            '</table>' +
            '<div style="display:flex;gap:12px;font-size:10.5px;font-weight:700;color:var(--text-muted);padding:8px 10px;background:#F4F1EA;border-top:1.5px solid var(--border-ink);">' +
              legendHtml +
            '</div>' +
          '</div>';

        // Compact upcoming fixtures below table (displayed for legacy saves and own division in world saves)
        if (!isWorld || ownDivisionView) {
          var pid = player.teamId;
          var cal = NSB.systems.calendar ? NSB.systems.calendar.ensureCalendar(state) : null;
          var fmtShortDate = function (day) {
            if (day === null || day === undefined) return '';
            if (!NSB.systems.calendar) return '';
            if (isWorld && typeof NSB.systems.calendar.formatStateShortDate === 'function') {
              return NSB.systems.calendar.formatStateShortDate(state, day);
            }
            if (typeof NSB.systems.calendar.formatShortDate === 'function') {
              return NSB.systems.calendar.formatShortDate(day);
            }
            return '';
          };
          var todayLabel = '';
          if (cal && NSB.systems.calendar && typeof NSB.systems.calendar.getNextFixtureDay === 'function') {
            var formattedToday = fmtShortDate(NSB.systems.calendar.getNextFixtureDay(state));
            if (formattedToday) todayLabel = 'Hoje: ' + formattedToday;
          }
          html += '<div class="card"><div class="card-title-row"><h3 class="card-title">Calendário da Liga</h3>' +
            (todayLabel ? '<span class="pill pill-dark">' + esc(todayLabel) + '</span>' : '') +
            '</div>';
          if (season.pendingSpecialMatch && cal && typeof cal.specialMatchDay === 'number') {
            var sm = season.pendingSpecialMatch;
            var sh = resolveTeam(sm.homeId);
            var sa = resolveTeam(sm.awayId);
            var shShort = sh.short !== undefined && sh.short !== null && sh.short !== ''
              ? String(sh.short)
              : (sh.name !== undefined && sh.name !== null ? String(sh.name) : '—');
            var saShort = sa.short !== undefined && sa.short !== null && sa.short !== ''
              ? String(sa.short)
              : (sa.name !== undefined && sa.name !== null ? String(sa.name) : '—');
            html +=
              '<div class="flex-between" style="padding:6px 6px;border-bottom:1.5px solid var(--border-ink);background:#FEF3C7;border-left:3px solid var(--gold-dark);margin-bottom:2px;gap:6px;">' +
                '<span style="font-family:var(--font-display);font-size:12px;font-weight:900;color:var(--orange-dark);width:48px;">' + esc(fmtShortDate(cal.specialMatchDay)) + '</span>' +
                '<span style="font-size:12px;font-weight:800;flex:1;">' + (sm.competition === 'cup' ? '🏆 ' : (esc(getIntlFlag(state)) + ' ')) + esc(shShort) + ' vs ' + esc(saShort) + '</span>' +
                '<span class="pill pill-orange">PRÓXIMO</span>' +
              '</div>';
          }
          var fixtures = Array.isArray(season.fixtures) ? season.fixtures : [];
          fixtures.forEach(function (roundMatches, rIdx) {
            var matches = Array.isArray(roundMatches) ? roundMatches : [];
            var myMatch = null;
            for (var mIdx = 0; mIdx < matches.length; mIdx++) {
              var candidate = matches[mIdx];
              if (candidate && (String(candidate.homeId) === String(pid) || String(candidate.awayId) === String(pid))) {
                myMatch = candidate;
                break;
              }
            }
            if (!myMatch) return;
            var h = resolveTeam(myMatch.homeId);
            var a = resolveTeam(myMatch.awayId);
            var hShort = h.short !== undefined && h.short !== null && h.short !== ''
              ? String(h.short)
              : (h.name !== undefined && h.name !== null ? String(h.name) : '—');
            var aShort = a.short !== undefined && a.short !== null && a.short !== ''
              ? String(a.short)
              : (a.name !== undefined && a.name !== null ? String(a.name) : '—');
            var isNext = rIdx === season.round && !season.finished && !season.pendingSpecialMatch;
            var rDay = cal && cal.roundDays ? cal.roundDays[rIdx] : null;
            var prevDay = cal && cal.roundDays && rIdx > 0 ? cal.roundDays[rIdx - 1] : null;
            var restGap = (rDay !== null && rDay !== undefined && prevDay !== null && prevDay !== undefined)
              ? Math.max(0, rDay - prevDay - 1)
              : null;
            var restMeta = (restGap !== null && NSB.systems.calendar && typeof NSB.systems.calendar.getRestBadgeMeta === 'function')
              ? NSB.systems.calendar.getRestBadgeMeta(restGap)
              : null;
            var dateHtml = (rDay !== null && rDay !== undefined)
              ? '<span style="font-size:10.5px;font-weight:700;color:var(--text-muted);width:44px;">' + esc(fmtShortDate(rDay)) + '</span>'
              : '';
            var restCls = restMeta && restMeta.cls ? restMeta.cls : 'pill-dark';
            var restShort = restMeta && restMeta.short ? restMeta.short : '';
            var scoreHtml = '';
            if (myMatch.played) {
              scoreHtml = '<span class="pill pill-dark">' + esc(numOr(myMatch.homeScore, 0)) + ' - ' + esc(numOr(myMatch.awayScore, 0)) + '</span>';
            } else if (isNext) {
              scoreHtml = '<span class="pill pill-orange">PRÓX.</span>';
            }
            html +=
              '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);gap:6px;' + (isNext ? 'background:#FFF1EB;border-left:3px solid var(--orange);' : '') + '">' +
                '<span style="font-family:var(--font-display);font-size:12.5px;font-weight:900;color:var(--text-muted);width:26px;">J' + (rIdx + 1) + '</span>' +
                dateHtml +
                '<span style="font-size:12px;font-weight:700;flex:1;">' + esc(hShort) + ' vs ' + esc(aShort) + '</span>' +
                (restMeta && !myMatch.played ? '<span class="pill ' + esc(restCls) + '" style="font-size:9.5px;padding:1px 5px;">' + esc(restShort) + '</span>' : '') +
                scoreHtml +
              '</div>';
          });
          html += '</div>';
        }
      } else if (subTab === 'playoffs') {
        html += selectorHtml;
        html += renderPlayoffsSubTab(viewedLeague, viewedDiv, player);
      } else if (subTab === 'europe') {
        html += renderEuropeSubTab(state, player, season, season.europe);
      } else if (subTab === 'fiba') {
        html += renderFibaSubTab(state, player, season);
      } else if (subTab === 'cup') {
        var cup = season.cup;
        var cupIsPyramid = Boolean(cup && (cup.pyramidCup || (Array.isArray(cup.stages) && cup.stages.length > 3) || Array.isArray(cup.stageNames)));

        var supercup = null;
        if (season.supercups && playerCountryId !== undefined && playerCountryId !== null) {
          supercup = season.supercups[playerCountryId];
          if (!supercup) supercup = season.supercups[String(playerCountryId)];
        }
        if (!supercup && Array.isArray(season.supercups)) {
          for (var scIdx = 0; scIdx < season.supercups.length; scIdx++) {
            var scEntry = season.supercups[scIdx];
            if (scEntry && (String(scEntry.countryId) === String(playerCountryId) || String(scEntry.country) === String(playerCountryId))) {
              supercup = scEntry;
              break;
            }
          }
        }
        if (supercup && typeof supercup === 'object') {
          var scMatch = supercup;
          if (!scMatch.homeId && !scMatch.homeTeamId && scMatch.fixture && typeof scMatch.fixture === 'object') scMatch = scMatch.fixture;
          else if (!scMatch.homeId && !scMatch.homeTeamId && scMatch.match && typeof scMatch.match === 'object') scMatch = scMatch.match;
          else if (!scMatch.homeId && !scMatch.homeTeamId && scMatch.final && typeof scMatch.final === 'object') scMatch = scMatch.final;

          var scHomeId = firstDefined(scMatch, ['homeId', 'homeTeamId', 'teamAId', 'highId']);
          var scAwayId = firstDefined(scMatch, ['awayId', 'awayTeamId', 'teamBId', 'lowId']);
          if (scHomeId === undefined && scMatch && scMatch.home) scHomeId = resolveTeamIdFromRef(scMatch.home);
          if (scAwayId === undefined && scMatch && scMatch.away) scAwayId = resolveTeamIdFromRef(scMatch.away);
          var scHomeScore = firstDefined(scMatch, ['homeScore', 'homePts', 'scoreHome', 'highScore']);
          var scAwayScore = firstDefined(scMatch, ['awayScore', 'awayPts', 'scoreAway', 'lowScore']);
          if (scHomeId !== undefined && scAwayId !== undefined) {
            var scHomeName = teamNameFromId(scHomeId, teamNameFromRef(scHomeId));
            var scAwayName = teamNameFromId(scAwayId, teamNameFromRef(scAwayId));
            var scHasScore = scHomeScore !== undefined && scAwayScore !== undefined &&
              isFinite(Number(scHomeScore)) && isFinite(Number(scAwayScore));
            if (scMatch && scMatch.played === false) scHasScore = false;

            var scWinnerId = firstDefined(scMatch, ['winnerId', 'winner', 'championId', 'champion']);
            if (scWinnerId === undefined && scHasScore) {
              var scHomeNum = Number(scHomeScore);
              var scAwayNum = Number(scAwayScore);
              if (scHomeNum > scAwayNum) scWinnerId = scHomeId;
              else if (scAwayNum > scHomeNum) scWinnerId = scAwayId;
            }
            var scWinnerName = scWinnerId !== undefined && scWinnerId !== null && scWinnerId !== ''
              ? teamNameFromRef(scWinnerId)
              : '';

            html +=
              '<div class="card" style="margin-bottom:10px;background:#FEF3C7;border-left:3px solid var(--gold-dark);">' +
                '<div class="flex-between" style="gap:8px;">' +
                  '<div>' +
                    '<div style="font-family:var(--font-display);font-weight:900;font-size:14px;text-transform:uppercase;">🏆 Supertaça · Época ' + esc(seasonNumber) + '</div>' +
                    '<div style="font-size:12px;font-weight:800;margin-top:2px;">' + esc(scHomeName) + ' <span style="color:var(--text-muted);">vs</span> ' + esc(scAwayName) + '</div>' +
                  '</div>' +
                  '<div style="text-align:right;flex-shrink:0;">' +
                    (scHasScore
                      ? '<span class="pill pill-dark">' + esc(Math.floor(numOr(scHomeScore, 0))) + ' - ' + esc(Math.floor(numOr(scAwayScore, 0))) + '</span>'
                      : '<span class="pill pill-orange">A JOGAR</span>') +
                    (scWinnerName
                      ? '<div style="font-size:10.5px;font-weight:800;margin-top:3px;color:var(--gold-dark);">Vencedor: ' + esc(scWinnerName) + '</div>'
                      : '') +
                  '</div>' +
                '</div>' +
              '</div>';
          }
        }

        html +=
          '<div class="card-dark" style="margin-bottom:10px;">' +
            '<div class="flex-between">' +
              '<div>' +
                '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">Taça Nacional · Época ' + esc(seasonNumber) + '</div>' +
                '<div style="font-size:11.5px;color:var(--text-light-muted);">' +
                  (cupIsPyramid
                    ? 'Eliminatória piramidal com clubes das divisões do país · 6 fases até à Final.'
                    : 'Eliminatória com clubes de todas as divisões (Jornadas 3, 7 e 11).') +
                '</div>' +
              '</div>' +
              '<span class="pill ' + (cup && cup.playerWonCup ? 'pill-gold' : (cup && cup.alive ? 'pill-green' : 'pill-red')) + '">' +
                (cup && cup.playerWonCup ? 'CAMPEÃO!' : (cup && cup.alive ? 'EM PROVA' : 'ELIMINADO')) +
              '</span>' +
            '</div>' +
          '</div>';

        if (cup && cup.stages) {
          if (cupIsPyramid) {
            var activeCupStage = typeof cup.stageIndex === 'number' ? cup.stageIndex : -1;
            for (var psIdx = 0; psIdx < cup.stages.length; psIdx++) {
              var pStageMatches = Array.isArray(cup.stages[psIdx]) ? cup.stages[psIdx] : [];
              var pStageName = (Array.isArray(cup.stageNames) && cup.stageNames[psIdx] !== undefined && cup.stageNames[psIdx] !== null && String(cup.stageNames[psIdx]) !== '')
                ? String(cup.stageNames[psIdx])
                : (CUP_STAGE_NAMES[psIdx] || ('Eliminatória ' + (psIdx + 1)));
              var pAllPlayed = pStageMatches.length > 0;
              for (var pCheck = 0; pCheck < pStageMatches.length; pCheck++) {
                if (!pStageMatches[pCheck] || !pStageMatches[pCheck].played) { pAllPlayed = false; break; }
              }
              if (!pStageMatches.length && psIdx !== activeCupStage) continue;
              var pStagePill = '';
              if (psIdx === activeCupStage && !pAllPlayed) pStagePill = '<span class="pill pill-orange" style="font-size:9.5px;padding:1px 6px;">EM CURSO</span>';
              else if (pAllPlayed) pStagePill = '<span class="pill pill-green" style="font-size:9.5px;padding:1px 6px;">CONCLUÍDA</span>';
              else if (pStageMatches.length) pStagePill = '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 6px;">AGENDADA</span>';

              html +=
                '<div class="card" style="margin-bottom:10px;">' +
                  '<div class="card-title-row" style="margin-bottom:6px;">' +
                    '<h3 class="card-title">' + esc(pStageName) + '</h3>' +
                    pStagePill +
                  '</div>';
              if (!pStageMatches.length) {
                html += '<div style="font-size:11.5px;color:var(--text-muted);padding:4px 2px;">Sorteio ainda por realizar.</div>';
              }
              for (var pMatchIdx = 0; pMatchIdx < pStageMatches.length; pMatchIdx++) {
                var pm = pStageMatches[pMatchIdx];
                if (!pm) continue;
                var pht = resolveTeam(pm.homeId);
                var pat = resolveTeam(pm.awayId);
                var phtName = pht.name !== undefined && pht.name !== null ? String(pht.name) : 'Equipa';
                var patName = pat.name !== undefined && pat.name !== null ? String(pat.name) : 'Equipa';
                var pIsMe = player.teamId !== undefined && player.teamId !== null &&
                  (String(pm.homeId) === String(player.teamId) || String(pm.awayId) === String(player.teamId));
                html +=
                  '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);' + (pIsMe ? 'background:#FFF1EB;border-left:3px solid var(--orange);font-weight:800;' : '') + '">' +
                    '<span style="font-size:12px;">' + esc(phtName) + ' vs ' + esc(patName) + '</span>' +
                    (pm.played
                      ? '<span class="pill pill-dark">' + esc(Math.floor(numOr(pm.homeScore, 0))) + ' - ' + esc(Math.floor(numOr(pm.awayScore, 0))) + '</span>'
                      : '<span class="pill pill-orange">A JOGAR</span>') +
                  '</div>';
              }
              html += '</div>';
            }
          } else {
            cup.stages.forEach(function (stageMatches, sIdx) {
              html +=
                '<div class="card">' +
                  '<h3 class="card-title mb-8">' + esc(CUP_STAGE_NAMES[sIdx] || '') + '</h3>';
              (Array.isArray(stageMatches) ? stageMatches : []).forEach(function (m) {
                if (!m) return;
                var ht = resolveTeam(m.homeId);
                var at = resolveTeam(m.awayId);
                var htName = ht.name !== undefined && ht.name !== null ? String(ht.name) : 'Equipa';
                var atName = at.name !== undefined && at.name !== null ? String(at.name) : 'Equipa';
                var isMe = String(m.homeId) === String(player.teamId) || String(m.awayId) === String(player.teamId);
                html +=
                  '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);' + (isMe ? 'background:#FFF1EB;border-left:3px solid var(--orange);font-weight:800;' : '') + '">' +
                    '<span style="font-size:12px;">' + esc(htName) + ' vs ' + esc(atName) + '</span>' +
                    (m.played
                      ? '<span class="pill pill-dark">' + esc(numOr(m.homeScore, 0)) + ' - ' + esc(numOr(m.awayScore, 0)) + '</span>'
                      : '<span class="pill pill-orange">A JOGAR</span>') +
                  '</div>';
              });
              html += '</div>';
            });
          }
        }
      } else if (subTab === 'scorers') {
        html += selectorHtml;
        var list = [];
        if (isWorld) {
          list = Array.isArray(viewedLeague.topScorers) ? viewedLeague.topScorers.slice() : [];
          if (ownDivisionView) {
            var worldPs = player.seasonStats || {};
            list.push({
              name: (player.name !== undefined && player.name !== null ? String(player.name) : 'Jogador') + ' (TU)',
              teamId: player.teamId,
              points: numOr(worldPs.points, 0),
              games: numOr(worldPs.games, 0),
              isPlayer: true
            });
          }
        } else {
          list = Array.isArray(season.topScorers) ? season.topScorers.slice() : [];
          var legacyPs = player.seasonStats || {};
          list.push({
            name: (player.name !== undefined && player.name !== null ? String(player.name) : 'Jogador') + ' (TU)',
            teamId: player.teamId,
            points: numOr(legacyPs.points, 0),
            games: numOr(legacyPs.games, 0),
            isPlayer: true
          });
        }
        list.sort(function (a, b) {
          return numOr(b && b.points, 0) - numOr(a && a.points, 0);
        });

        html +=
          '<div class="card league-table-card">' +
            '<table class="league-table">' +
              '<thead><tr><th>#</th><th>Jogador</th><th>Clube</th><th class="num-col">PTS</th></tr></thead>' +
              '<tbody>' +
                list.map(function (sc, idx) {
                  var team = resolveTeam(sc && sc.teamId);
                  var teamShort = team.short !== undefined && team.short !== null && team.short !== ''
                    ? String(team.short)
                    : (team.name !== undefined && team.name !== null ? String(team.name) : '—');
                  var scorerName = sc && sc.name !== undefined && sc.name !== null ? String(sc.name) : 'Jogador';
                  return (
                    '<tr class="' + (sc && sc.isPlayer ? 'row-player' : '') + '">' +
                      '<td>' + (idx + 1) + '</td>' +
                      '<td>' + esc(scorerName) + '</td>' +
                      '<td>' + esc(teamShort) + '</td>' +
                      '<td class="num-col"><strong>' + esc(numOr(sc && sc.points, 0)) + '</strong></td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
          '</div>';
      } else if (subTab === 'career') {
        var cs = player.careerStats || {};
        var csGames = numOr(cs.games, 0);
        var avgRat = csGames ? (numOr(cs.ratingSum, 0) / csGames).toFixed(1) : '—';
        var bestRatingVal = numOr(cs.bestMatchRating, 0);
        var bestRating = bestRatingVal ? bestRatingVal.toFixed(1) : '—';
        html +=
          '<div class="card">' +
            '<h3 class="card-title mb-8">Totais de Carreira</h3>' +
            '<div class="quick-stats-grid">' +
              '<div class="stat-tile"><div class="stat-val">' + esc(csGames) + '</div><div class="stat-lbl">Jogos</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-green">' + esc(numOr(cs.wins, 0)) + '</div><div class="stat-lbl">Vitórias</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-orange">' + esc(numOr(cs.points, 0)) + '</div><div class="stat-lbl">Pontos</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-blue">' + esc(numOr(cs.assists, 0)) + '</div><div class="stat-lbl">Assist.</div></div>' +
            '</div>' +
            '<div class="quick-stats-grid mt-8">' +
              '<div class="stat-tile"><div class="stat-val">' + esc(numOr(cs.made3, 0)) + '</div><div class="stat-lbl">Triplos</div></div>' +
              '<div class="stat-tile"><div class="stat-val">' + esc(numOr(cs.steals, 0) + numOr(cs.rebounds, 0)) + '</div><div class="stat-lbl">Defesas</div></div>' +
              '<div class="stat-tile"><div class="stat-val">' + esc(numOr(cs.mvps, 0)) + '</div><div class="stat-lbl">MVPs</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-green">' + esc(avgRat) + '</div><div class="stat-lbl">Média</div></div>' +
            '</div>' +
            '<div class="divider"></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Recorde Pontos num Jogo</span><strong>' + esc(numOr(cs.bestMatchPoints, 0)) + ' PTS</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Recorde Assistências num Jogo</span><strong>' + esc(numOr(cs.bestMatchAssists, 0)) + ' AST</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Duplos-Duplos / Triplos-Duplos</span><strong>' + esc(numOr(cs.doubleDoubles, 0)) + ' DD · ' + esc(numOr(cs.tripleDoubles, 0)) + ' TD</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Melhor Nota num Jogo</span><strong>' + esc(bestRating) + '</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Maior Série de Vitórias</span><strong>' + esc(numOr(cs.bestWinStreak, 0)) + ' jogos</strong></div>' +
            '<div class="flex-between" style="font-size:12px;"><span>Internacionalizações Seleção</span><strong>' + esc(numOr(cs.intlCaps, 0)) + ' (' + esc(numOr(cs.intlPoints, 0)) + ' PTS)</strong></div>' +
          '</div>' +

          '<div class="card-dark">' +
            '<div class="card-title-row">' +
              '<h3 class="card-title" style="color:var(--gold);">Sala de Troféus</h3>' +
              '<span class="pill pill-gold">' + esc(numOr(cs.trophies, 0)) + '</span>' +
            '</div>' +
            (Array.isArray(player.trophyHistory) && player.trophyHistory.length
              ? player.trophyHistory.map(function (tr) {
                  var t = resolveTeam(tr && tr.teamId);
                  var tShort = t.short !== undefined && t.short !== null && t.short !== ''
                    ? String(t.short)
                    : (t.name !== undefined && t.name !== null ? String(t.name) : '—');
                  return '<div class="flex-between" style="font-size:12px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);"><span>' + esc(tr && tr.title) + ' (' + esc(tShort) + ')</span><span style="color:var(--gold);">Época ' + esc(numOr(tr && tr.season, '—')) + '</span></div>';
                }).join('')
              : '<div style="font-size:11.5px;color:var(--text-light-muted);">Ainda sem troféus. Vence a Liga ou a Taça Nacional!</div>') +
          '</div>' +

          '<div class="card">' +
            '<h3 class="card-title mb-8">Histórico de Clubes</h3>' +
            (Array.isArray(player.clubHistory) ? player.clubHistory : []).map(function (ch) {
              var t = resolveTeam(ch && ch.teamId);
              var tName = t.name !== undefined && t.name !== null ? String(t.name) : 'Equipa';
              var d = resolveDivisionById(ch && ch.divisionId, isWorld);
              var dShort = d && d.shortName !== undefined && d.shortName !== null && d.shortName !== ''
                ? String(d.shortName)
                : (d && d.name !== undefined && d.name !== null ? String(d.name) : '—');
              return '<div class="flex-between" style="font-size:12px;padding:4px 0;border-bottom:1px solid var(--border-subtle);"><strong>' + esc(tName) + '</strong><span class="text-muted">Ép. ' + esc(numOr(ch && ch.season, '—')) + ' · ' + esc(dShort) + '</span></div>';
            }).join('') +
          '</div>';
      }

      container.innerHTML = html;

      container.querySelectorAll('[data-subtab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          subTab = btn.getAttribute('data-subtab');
          var latestState = (NSB.core && NSB.core.store && typeof NSB.core.store.getState === 'function' && NSB.core.store.getState()) || state;
          NSB.ui.screens.league.render(container, latestState);
        });
      });

      var countrySelect = container.querySelector('#lg-country-select');
      if (countrySelect) {
        countrySelect.addEventListener('change', function (e) {
          viewCountryId = e.target.value;
          var nextDivisions = getDivisionsForCountry(viewCountryId);
          viewDivisionId = nextDivisions.length ? nextDivisions[0].id : null;
          var latestState = (NSB.core && NSB.core.store && typeof NSB.core.store.getState === 'function' && NSB.core.store.getState()) || state;
          NSB.ui.screens.league.render(container, latestState);
        });
      }

      var divisionSelect = container.querySelector('#lg-div-select');
      if (divisionSelect) {
        divisionSelect.addEventListener('change', function (e) {
          viewDivisionId = e.target.value;
          var latestState = (NSB.core && NSB.core.store && typeof NSB.core.store.getState === 'function' && NSB.core.store.getState()) || state;
          NSB.ui.screens.league.render(container, latestState);
        });
      }

      var euroCompSelect = container.querySelector('#lg-euro-comp-select');
      if (euroCompSelect) {
        euroCompSelect.addEventListener('change', function (e) {
          viewEuroCompId = e.target.value;
          var latestState = (NSB.core && NSB.core.store && typeof NSB.core.store.getState === 'function' && NSB.core.store.getState()) || state;
          NSB.ui.screens.league.render(container, latestState);
        });
      }
    }
  };

  function subTabBtn(id, label) {
    return '<button class="subtab-btn ' + (subTab === id ? 'active' : '') + '" data-subtab="' + id + '">' + label + '</button>';
  }
})(window.NSB);
