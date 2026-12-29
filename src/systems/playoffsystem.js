(function (NSB) {
  'use strict';

  var CUP_STAGE_NAMES = [
    '1.ª Elim. · Div. 3',
    '2.ª Elim. · Qualif.',
    'Oitavos-de-Final',
    'Quartos (Final 8)',
    'Meias-Finais',
    'FINAL DA TAÇA'
  ];
  var CUP_STAGE_DAYS = [52, 84, 118, 146, 148, 150];

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function toFiniteNumber(v, fallback) {
    if (isFiniteNumber(v)) return v;
    if (typeof v === 'string' && v !== '') {
      var n = Number(v);
      if (isFinite(n)) return n;
    }
    return fallback;
  }

  function toInt(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.floor(n);
  }

  function capFirst(s) {
    s = String(s || '');
    return s ? (s.charAt(0).toUpperCase() + s.slice(1)) : '';
  }

  function uniqueIds(list) {
    var out = [];
    var seen = {};
    if (!list || !list.length) return out;
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (id === null || typeof id === 'undefined' || id === '') continue;
      var key = '$' + String(id);
      if (!seen[key]) {
        seen[key] = true;
        out.push(id);
      }
    }
    return out;
  }

  function extractSeeds(standings) {
    var raw = [];
    if (!standings || !standings.length) return raw;
    for (var i = 0; i < standings.length; i++) {
      var row = standings[i];
      if (!row) continue;
      var id = row.teamId;
      if (id === null || typeof id === 'undefined') id = row.id;
      if (id !== null && typeof id !== 'undefined' && id !== '') raw.push(id);
    }
    return uniqueIds(raw);
  }

  function divisionIdOf(div) {
    if (!div) return null;
    return (div.id !== null && typeof div.id !== 'undefined') ? div.id : null;
  }

  function countryIdFromCountry(country) {
    if (country === null || typeof country === 'undefined') return null;
    if (typeof country === 'string') return country;
    if (country.id !== null && typeof country.id !== 'undefined') return country.id;
    if (country.code !== null && typeof country.code !== 'undefined') return country.code;
    if (country.countryId !== null && typeof country.countryId !== 'undefined') return country.countryId;
    return null;
  }

  function countryIdFromDiv(div) {
    if (!div) return null;
    if (div.countryId !== null && typeof div.countryId !== 'undefined') return div.countryId;
    if (div.countryCode !== null && typeof div.countryCode !== 'undefined') return div.countryCode;
    return countryIdFromCountry(div.country);
  }

  function countryNameOf(country) {
    if (!country) return '';
    if (typeof country === 'string') return country;
    if (country.name) return String(country.name);
    if (country.title) return String(country.title);
    return '';
  }

  function compLabel(compMeta) {
    if (!compMeta) return '';
    if (compMeta.name) return String(compMeta.name);
    if (compMeta.title) return String(compMeta.title);
    return '';
  }

  function divLabel(div) {
    if (!div) return '';
    if (div.name) return String(div.name);
    if (div.title) return String(div.title);
    if (div.leagueName) return String(div.leagueName);
    if (div.divisionName) return String(div.divisionName);
    if (div.id) return String(div.id);
    return '';
  }

  function makeTitle(prefix, label) {
    return label ? (prefix + ' · ' + label) : prefix;
  }

  function pickCupPool(ids, playerId, count) {
    var all = uniqueIds(ids || []);
    var out = [];
    var hasPlayer = playerId !== null && typeof playerId !== 'undefined' && playerId !== '' &&
      all.indexOf(playerId) >= 0;
    if (hasPlayer) out.push(playerId);
    for (var i = 0; i < all.length && out.length < count; i++) {
      if (out.indexOf(all[i]) < 0) out.push(all[i]);
    }
    return out.slice(0, count);
  }

  function normalizeBestOf(bo) {
    if (bo === null || typeof bo === 'undefined' || bo === '') return 1;
    var n = Number(bo);
    if (!isFinite(n) || n <= 1) return 1;
    if (n <= 3) return 3;
    return 5;
  }

  function makeSeries(id, highId, lowId, highNum, lowNum, bestOf, neutral) {
    var bo = normalizeBestOf(bestOf);
    var hn = Number(highNum);
    var ln = Number(lowNum);
    if (!isFinite(hn)) hn = 0;
    if (!isFinite(ln)) ln = 0;
    var s = {
      id: String(id),
      highSeedId: highId,
      lowSeedId: lowId,
      highSeedNum: hn,
      lowSeedNum: ln,
      bestOf: bo,
      winsNeeded: Math.ceil(bo / 2),
      winsHigh: 0,
      winsLow: 0,
      games: [],
      winnerId: null,
      loserId: null,
      finished: false
    };
    if (neutral) s.neutralVenue = true;
    return s;
  }

  function makeRef(id, num) {
    return { id: id, num: num };
  }

  function makeSeedRefs(ids, startNum) {
    var refs = [];
    for (var i = 0; i < ids.length; i++) refs.push(makeRef(ids[i], startNum + i));
    return refs;
  }

  function seedNumOf(series, teamId, fallback) {
    if (series) {
      if (teamId === series.highSeedId) return series.highSeedNum;
      if (teamId === series.lowSeedId) return series.lowSeedNum;
    }
    return (typeof fallback === 'number' && isFinite(fallback)) ? fallback : 0;
  }

  function buildSeriesFromRefs(id, a, b, bestOf, neutral, firstAsHigh) {
    var high = a;
    var low = b;
    if (!firstAsHigh) {
      var an = Number(a.num);
      var bn = Number(b.num);
      if (isFinite(an) && isFinite(bn) && bn < an) {
        high = b;
        low = a;
      }
    }
    return makeSeries(id, high.id, low.id, high.num, low.num, bestOf, neutral);
  }

  function buildTop8QF(refs, bestOf, neutral, prefix) {
    var pattern = [[0, 7], [3, 4], [1, 6], [2, 5]];
    var out = [];
    for (var i = 0; i < pattern.length; i++) {
      var a = refs[pattern[i][0]];
      var b = refs[pattern[i][1]];
      if (!a || !b) continue;
      out.push(buildSeriesFromRefs(prefix + '-' + out.length, a, b, bestOf, neutral, false));
    }
    return out;
  }

  function buildTop4SF(refs, bestOf, neutral, prefix) {
    var pattern = [[0, 3], [1, 2]];
    var out = [];
    for (var i = 0; i < pattern.length; i++) {
      var a = refs[pattern[i][0]];
      var b = refs[pattern[i][1]];
      if (!a || !b) continue;
      out.push(buildSeriesFromRefs(prefix + '-' + out.length, a, b, bestOf, neutral, false));
    }
    return out;
  }

  function buildTwoTeamFinal(refs, bestOf, neutral, prefix) {
    if (!refs || refs.length < 2) return [];
    return [buildSeriesFromRefs(prefix + '-0', refs[0], refs[1], bestOf, neutral, false)];
  }

  function winnerRef(series) {
    if (!series || !series.finished || !series.winnerId) return null;
    var num = series.winnerId === series.highSeedId ? series.highSeedNum : series.lowSeedNum;
    return makeRef(series.winnerId, num);
  }

  function winnerRefs(stage) {
    var out = [];
    if (!stage) return out;
    for (var i = 0; i < stage.length; i++) {
      var r = winnerRef(stage[i]);
      if (r) out.push(r);
    }
    return out;
  }

  function buildNextRound(prevStage, prefix, bestOf, neutral) {
    var refs = winnerRefs(prevStage);
    var out = [];
    for (var i = 0; i + 1 < refs.length; i += 2) {
      out.push(buildSeriesFromRefs(prefix + '-' + out.length, refs[i], refs[i + 1], bestOf, neutral, false));
    }
    return out;
  }

  function findSeriesById(list, id) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function hasUnfinished(list) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && !list[i].finished) return true;
    }
    return false;
  }

  function findUnfinishedForTeam(list, teamId) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s && !s.finished && (s.highSeedId === teamId || s.lowSeedId === teamId)) return s;
    }
    return null;
  }

  function listHasAliveTeam(list, teamId) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s) continue;
      if (!s.finished) {
        if (s.highSeedId === teamId || s.lowSeedId === teamId) return true;
      } else if (s.winnerId === teamId) {
        return true;
      }
    }
    return false;
  }

  function listUnplayed(list) {
    if (!list) return true;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s) continue;
      if (s.finished || (s.games && s.games.length > 0)) return false;
    }
    return true;
  }

  function getGameHomeTeam(series, gameNum) {
    if (!series) return { homeId: null, awayId: null, neutral: false };
    if (series.neutralVenue || series.neutral) {
      return { homeId: series.highSeedId, awayId: series.lowSeedId, neutral: true };
    }
    var g = toInt(gameNum, 1);
    if (g < 1) g = 1;
    var bo = normalizeBestOf(series.bestOf);
    var highHost = true;
    if (bo === 3) {
      highHost = (g % 2 === 1);
    } else if (bo === 5) {
      if (g <= 2) highHost = true;
      else if (g <= 4) highHost = false;
      else highHost = (g % 2 === 1);
    } else {
      highHost = true;
    }
    if (highHost) return { homeId: series.highSeedId, awayId: series.lowSeedId, neutral: false };
    return { homeId: series.lowSeedId, awayId: series.highSeedId, neutral: false };
  }

  function isSeriesNeutral(series, bracket) {
    return !!(series && (series.neutralVenue || series.neutral)) || !!(bracket && bracket.neutralVenue);
  }

  function clampScore(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback;
    n = Math.round(n);
    if (n < 0) n = 0;
    return n;
  }

  function normalizeScores(homeScore, awayScore, fallbackHome, fallbackAway) {
    var h = clampScore(homeScore, fallbackHome);
    var a = clampScore(awayScore, fallbackAway);
    if (h === a) h += 1;
    return { homeScore: h, awayScore: a };
  }

  function normalizeSimResult(res, homeId, awayId) {
    var hs;
    var as;
    if (res && typeof res === 'object') {
      if (Array.isArray(res)) {
        hs = res[0];
        as = res[1];
      } else if (typeof res.homeScore !== 'undefined' || typeof res.awayScore !== 'undefined') {
        hs = res.homeScore;
        as = res.awayScore;
      } else if (typeof res.home !== 'undefined' || typeof res.away !== 'undefined') {
        hs = res.home;
        as = res.away;
      } else if (typeof res.homePts !== 'undefined' || typeof res.awayPts !== 'undefined') {
        hs = res.homePts;
        as = res.awayPts;
      } else if (typeof res.h !== 'undefined' || typeof res.a !== 'undefined') {
        hs = res.h;
        as = res.a;
      } else if (typeof res.winnerId !== 'undefined' || typeof res.winner !== 'undefined') {
        var w = typeof res.winnerId !== 'undefined' ? res.winnerId : res.winner;
        hs = w === homeId ? 1 : 0;
        as = w === homeId ? 0 : 1;
      }
    } else if (typeof res === 'string') {
      if (res === homeId) {
        hs = 1;
        as = 0;
      } else if (res === awayId) {
        hs = 0;
        as = 1;
      }
    }
    return normalizeScores(hs, as, 80, 79);
  }

  function runSimulation(simFn, homeId, awayId) {
    if (typeof simFn !== 'function') return { homeScore: 80, awayScore: 79 };
    return normalizeSimResult(simFn(homeId, awayId), homeId, awayId);
  }

  function recordGame(series, homeId, awayId, homeScore, awayScore, day, neutral) {
    if (!series || series.finished) return null;
    var sc = normalizeScores(homeScore, awayScore, 0, 0);
    var gameNum = series.games.length + 1;
    var winnerId = sc.homeScore > sc.awayScore ? homeId : awayId;
    var loserId = winnerId === homeId ? awayId : homeId;
    var game = {
      gameNum: gameNum,
      homeId: homeId,
      awayId: awayId,
      homeScore: sc.homeScore,
      awayScore: sc.awayScore,
      winnerId: winnerId,
      day: toFiniteNumber(day, 0)
    };
    if (neutral) game.neutral = true;
    series.games.push(game);
    if (winnerId === series.highSeedId) series.winsHigh += 1;
    else if (winnerId === series.lowSeedId) series.winsLow += 1;
    if (series.winsHigh >= series.winsNeeded) {
      series.finished = true;
      series.winnerId = series.highSeedId;
      series.loserId = series.lowSeedId;
    } else if (series.winsLow >= series.winsNeeded) {
      series.finished = true;
      series.winnerId = series.lowSeedId;
      series.loserId = series.highSeedId;
    }
    return game;
  }

  function logEntry(game, series, stageIndex, isPlayerGame) {
    return {
      seriesId: series.id,
      stageIndex: toInt(stageIndex, 0),
      gameNum: game.gameNum,
      homeId: game.homeId,
      awayId: game.awayId,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      winnerId: game.winnerId,
      day: game.day,
      neutral: !!game.neutral,
      isPlayerGame: !!isPlayerGame
    };
  }

  function incrementDay(bracket) {
    var spacing = (isFiniteNumber(bracket.daySpacing) && bracket.daySpacing >= 0) ? bracket.daySpacing : 2;
    bracket.nextMatchDay = toFiniteNumber(bracket.nextMatchDay, 0) + spacing;
  }

  function simulateAiWave(bracket, list, simFn) {
    var day = toFiniteNumber(bracket.nextMatchDay, 0);
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || s.finished) continue;
      var gnum = s.games.length + 1;
      var venue = getGameHomeTeam(s, gnum);
      var sc = runSimulation(simFn, venue.homeId, venue.awayId);
      recordGame(s, venue.homeId, venue.awayId, sc.homeScore, sc.awayScore, day, isSeriesNeutral(s, bracket));
    }
    incrementDay(bracket);
  }

  function activePlayInStep(bracket) {
    return !!(bracket && bracket.playIn && bracket.playIn.active && !bracket.playIn.finished);
  }

  function startPlayInStep1(bracket) {
    var pi = bracket.playIn;
    if (!pi || pi.finished) return;
    var matches = pi.matches || (pi.matches = []);
    var s78 = findSeriesById(matches, 'pi-7v8');
    var s910 = findSeriesById(matches, 'pi-9v10');
    if (!s78 && matches.length > 0) s78 = matches[0];
    if (!s910 && matches.length > 1) s910 = matches[1];
    if (!s78 || !s910) return;
    if (pi.seed7Id === null || typeof pi.seed7Id === 'undefined') pi.seed7Id = s78.winnerId;
    if (findSeriesById(matches, 'pi-8seed')) {
      pi.step = 1;
      return;
    }
    var step1 = makeSeries(
      'pi-8seed',
      s78.loserId,
      s910.winnerId,
      seedNumOf(s78, s78.loserId, 8),
      seedNumOf(s910, s910.winnerId, 10),
      1,
      false
    );
    matches.push(step1);
    pi.step = 1;
  }

  function finishPlayIn(bracket) {
    var pi = bracket.playIn;
    if (!pi) return;
    var matches = pi.matches || [];
    var s78 = findSeriesById(matches, 'pi-7v8') || matches[0];
    var step1 = findSeriesById(matches, 'pi-8seed') || matches[matches.length - 1];
    if (s78 && (pi.seed7Id === null || typeof pi.seed7Id === 'undefined')) pi.seed7Id = s78.winnerId;
    if (step1) pi.seed8Id = step1.winnerId;
    pi.finished = true;
    pi.active = false;
    var top6 = pi.top6Seeds || [];
    var qfIds = [];
    for (var i = 0; i < top6.length && qfIds.length < 6; i++) qfIds.push(top6[i]);
    if (pi.seed7Id !== null && typeof pi.seed7Id !== 'undefined') qfIds.push(pi.seed7Id);
    if (pi.seed8Id !== null && typeof pi.seed8Id !== 'undefined') qfIds.push(pi.seed8Id);
    var refs = makeSeedRefs(qfIds, 1);
    var bo = (bracket.stageBestOfs && bracket.stageBestOfs[0]) ? bracket.stageBestOfs[0] : 3;
    bracket.stages = bracket.stages || [];
    bracket.stages[0] = buildTop8QF(refs, bo, false, 'qf');
    bracket.stageIndex = 0;
  }

  function standardStagePrefix(bracket, stageIndex) {
    var last = bracket.stageNames ? bracket.stageNames.length - 1 : 0;
    if (stageIndex >= last) return 'final';
    if (stageIndex === 1) return 'sf';
    if (stageIndex === 0) {
      if (bracket.stageNames && bracket.stageNames.length >= 3) return 'qf';
      if (bracket.stageNames && bracket.stageNames.length === 2) return 'sf';
      return 'final';
    }
    return 'sf';
  }

  function buildPyramidStage(bracket, stageIndex) {
    var pc = bracket.pyramidCup || { tier1Seeds: [], tier2Pool: [], tier3Pool: [] };
    var out = [];
    var i;
    var refs;
    if (stageIndex === 0) {
      var pool3 = pc.tier3Pool || [];
      refs = makeSeedRefs(pool3, 1);
      for (i = 0; i + 1 < refs.length && out.length < 4; i += 2) {
        out.push(buildSeriesFromRefs('prelim-' + out.length, refs[i], refs[i + 1], 1, false, false));
      }
      return out;
    }
    if (stageIndex === 1) {
      var w0 = [];
      var prev0 = winnerRefs(bracket.stages[0] || []);
      for (i = 0; i < prev0.length; i++) w0.push(prev0[i].id);
      var pool1 = (pc.tier2Pool || []).concat(w0);
      refs = makeSeedRefs(pool1, 1);
      for (i = 0; i + 1 < refs.length && out.length < 8; i += 2) {
        out.push(buildSeriesFromRefs('qual-' + out.length, refs[i], refs[i + 1], 1, false, false));
      }
      return out;
    }
    if (stageIndex === 2) {
      var quals = winnerRefs(bracket.stages[1] || []);
      var t1 = pc.tier1Seeds || [];
      var n = Math.min(quals.length, t1.length);
      for (i = 0; i < n && out.length < 8; i++) {
        out.push(makeSeries('r16-' + out.length, quals[i].id, t1[i], i + 1, i + 9, 1, false));
      }
      return out;
    }
    var prefixes = ['prelim', 'qual', 'r16', 'qf', 'sf', 'final'];
    var prefix = prefixes[stageIndex] || ('round-' + stageIndex);
    var prevStage = bracket.stages[stageIndex - 1] || [];
    return buildNextRound(prevStage, prefix, 1, false);
  }

  function advanceToNextStage(bracket) {
    var next = bracket.stageIndex + 1;
    var isCup = bracket.kind === 'domestic_cup' && !!bracket.pyramidCup;
    var prev = (bracket.stages && bracket.stages[bracket.stageIndex]) || [];
    var series;
    if (isCup) {
      series = buildPyramidStage(bracket, next);
    } else {
      var prefix = standardStagePrefix(bracket, next);
      var bo = (bracket.stageBestOfs && bracket.stageBestOfs[next]) || 3;
      series = buildNextRound(prev, prefix, bo, !!bracket.neutralVenue);
    }
    bracket.stages = bracket.stages || [];
    bracket.stages[next] = series;
    bracket.stageIndex = next;
    if (isCup && bracket.stageDays && typeof bracket.stageDays[next] === 'number' && isFinite(bracket.stageDays[next])) {
      bracket.nextMatchDay = bracket.stageDays[next];
    }
  }

  function computePromotedIds(bracket) {
    var limit = toInt(bracket.promoSpots, 0);
    if (!isFinite(limit) || limit < 0) limit = 0;
    var out = [];
    function add(id) {
      if (out.length >= limit) return;
      if (id === null || typeof id === 'undefined' || id === '') return;
      if (out.indexOf(id) < 0) out.push(id);
    }
    var policy = bracket.promoPolicy;
    var direct = bracket.directPromotedIds || [];
    var i;
    if (policy === 'direct_plus_playoff') {
      add(direct[0]);
      add(bracket.championId);
      add(bracket.runnerUpId);
    } else if (policy === 'playoff_finalists') {
      add(bracket.championId);
      add(bracket.runnerUpId);
      for (i = 0; i < direct.length; i++) add(direct[i]);
    } else if (policy === 'playoff_champion') {
      add(bracket.championId);
    } else {
      add(bracket.championId);
      add(bracket.runnerUpId);
      for (i = 0; i < direct.length; i++) add(direct[i]);
    }
    var seeds = bracket.seeds || [];
    for (i = 0; i < seeds.length; i++) add(seeds[i]);
    for (i = 0; i < direct.length; i++) add(direct[i]);
    if (out.length < limit && bracket.stages) {
      for (var si = bracket.stages.length - 1; si >= 0 && out.length < limit; si--) {
        var st = bracket.stages[si] || [];
        for (var sj = 0; sj < st.length && out.length < limit; sj++) {
          var s = st[sj];
          if (!s) continue;
          add(s.highSeedId);
          add(s.lowSeedId);
        }
      }
    }
    return out;
  }

  function finalizeBracket(bracket) {
    var stage = (bracket.stages && bracket.stages[bracket.stageIndex]) || [];
    var fs = stage.length ? stage[stage.length - 1] : null;
    bracket.finished = true;
    bracket.championId = (fs && fs.winnerId !== null && typeof fs.winnerId !== 'undefined') ? fs.winnerId : null;
    bracket.runnerUpId = (fs && fs.loserId !== null && typeof fs.loserId !== 'undefined') ? fs.loserId : null;
    if (bracket.kind === 'promotion') {
      bracket.promotedIds = computePromotedIds(bracket);
    } else if (!Array.isArray(bracket.promotedIds)) {
      bracket.promotedIds = [];
    }
    return bracket;
  }

  function handlePhaseCompletion(bracket, wasPlayIn) {
    if (wasPlayIn) {
      var pi = bracket.playIn;
      if (!pi) return false;
      if (hasUnfinished(pi.matches || [])) return false;
      if (pi.step === 0) {
        startPlayInStep1(bracket);
        return true;
      }
      finishPlayIn(bracket);
      return true;
    }
    var idx = bracket.stageIndex;
    var stage = (bracket.stages && bracket.stages[idx]) || [];
    if (hasUnfinished(stage)) return false;
    if (idx < (bracket.stageNames ? bracket.stageNames.length - 1 : 0)) {
      advanceToNextStage(bracket);
      return true;
    }
    finalizeBracket(bracket);
    return true;
  }

  function resolveSeriesLength(fmt, roundKey, rules) {
    fmt = fmt || {};
    roundKey = String(roundKey || '');
    var mode = (rules && rules.playoffMode) || 'compact';
    if (mode === 'bo1') return 1;
    var raw;
    if (mode === 'real' || mode === 'full') {
      raw = fmt[roundKey + 'BestOf'];
      var rv = Number(raw);
      if (raw !== null && typeof raw !== 'undefined' && raw !== '' && isFinite(rv) && rv >= 1) {
        return Math.floor(rv);
      }
      return 3;
    }
    raw = fmt['compact' + capFirst(roundKey) + 'BestOf'];
    var cv = Number(raw);
    if (raw !== null && typeof raw !== 'undefined' && raw !== '' && isFinite(cv) && cv >= 1) {
      return Math.floor(cv);
    }
    return roundKey === 'final' ? 5 : 3;
  }

  function createChampionshipPlayoff(div, standings, rules, startDay) {
    div = div || {};
    var seeds = extractSeeds(standings);
    var fmt = div.playoffFormat || {
      type: 'top8',
      qfBestOf: 3,
      sfBestOf: 5,
      finalBestOf: 5,
      compactQfBestOf: 3,
      compactSfBestOf: 3,
      compactFinalBestOf: 5
    };
    var qfBo = resolveSeriesLength(fmt, 'qf', rules);
    var sfBo = resolveSeriesLength(fmt, 'sf', rules);
    var finBo = resolveSeriesLength(fmt, 'final', rules);
    var bracket = {
      kind: 'championship',
      competition: 'playoffs',
      divisionId: divisionIdOf(div),
      countryId: countryIdFromDiv(div),
      title: makeTitle('Playoffs', divLabel(div)),
      promoPolicy: null,
      promoSpots: 0,
      directPromotedIds: [],
      playIn: null,
      stageIndex: 0,
      stageNames: ['Quartos-de-Final', 'Meias-Finais', 'FINAL'],
      stageBestOfs: [qfBo, sfBo, finBo],
      stages: [],
      nextMatchDay: toFiniteNumber(startDay, 226),
      daySpacing: 2,
      finished: false,
      championId: null,
      runnerUpId: null,
      promotedIds: [],
      pyramidCup: null,
      seeds: seeds.slice()
    };
    if (fmt.type === 'playin_top10' && seeds.length >= 10) {
      bracket.playIn = {
        active: true,
        finished: false,
        step: 0,
        seed7Id: null,
        seed8Id: null,
        matches: [
          makeSeries('pi-7v8', seeds[6], seeds[7], 7, 8, 1, false),
          makeSeries('pi-9v10', seeds[8], seeds[9], 9, 10, 1, false)
        ],
        top6Seeds: seeds.slice(0, 6)
      };
    } else if (seeds.length >= 8) {
      var refs8 = makeSeedRefs(seeds.slice(0, 8), 1);
      bracket.stages.push(buildTop8QF(refs8, qfBo, false, 'qf'));
    } else if (seeds.length >= 4) {
      bracket.stageNames = ['Meias-Finais', 'FINAL'];
      bracket.stageBestOfs = [sfBo, finBo];
      var refs4 = makeSeedRefs(seeds.slice(0, 4), 1);
      bracket.stages.push(buildTop4SF(refs4, sfBo, false, 'sf'));
    } else if (seeds.length >= 2) {
      bracket.stageNames = ['FINAL'];
      bracket.stageBestOfs = [finBo];
      var refs2 = makeSeedRefs(seeds.slice(0, 2), 1);
      bracket.stages.push(buildTwoTeamFinal(refs2, finBo, false, 'final'));
    } else {
      bracket.stageNames = ['FINAL'];
      bracket.stageBestOfs = [finBo];
      bracket.stages.push([]);
    }
    return bracket;
  }

  function createPromotionPlayoff(div, standings, rules, startDay) {
    div = div || {};
    var seeds = extractSeeds(standings);
    var fmt = div.playoffFormat || {};
    var promoSpots = Math.max(0, toInt(div.promoSpots, 0));
    var policy = fmt.promoPolicy || 'direct_plus_playoff';
    if (policy !== 'direct_plus_playoff' && policy !== 'playoff_finalists' && policy !== 'playoff_champion') {
      policy = 'direct_plus_playoff';
    }
    var mode = (rules && rules.playoffMode) || 'compact';
    var qfBo = resolveSeriesLength(fmt, 'qf', rules);
    var sfBo = resolveSeriesLength(fmt, 'sf', rules);
    var finBo = resolveSeriesLength(fmt, 'final', rules);
    if (mode === 'compact') {
      qfBo = Math.min(qfBo, 3);
      sfBo = Math.min(sfBo, 3);
      finBo = Math.min(finBo, 3);
    }
    var direct = [];
    if (policy === 'direct_plus_playoff' && seeds.length > 0) direct.push(seeds[0]);
    var bracket = {
      kind: 'promotion',
      competition: 'playoffs',
      divisionId: divisionIdOf(div),
      countryId: countryIdFromDiv(div),
      title: makeTitle('Promoção', divLabel(div)),
      promoPolicy: policy,
      promoSpots: promoSpots,
      directPromotedIds: direct,
      playIn: null,
      stageIndex: 0,
      stageNames: [],
      stageBestOfs: [],
      stages: [],
      nextMatchDay: toFiniteNumber(startDay, 226),
      daySpacing: 2,
      finished: false,
      championId: null,
      runnerUpId: null,
      promotedIds: [],
      pyramidCup: null,
      seeds: seeds.slice()
    };
    if (policy === 'direct_plus_playoff') {
      if (seeds.length >= 9) {
        bracket.stageNames = ['Quartos-de-Final', 'Meias-Finais', 'FINAL'];
        bracket.stageBestOfs = [qfBo, sfBo, finBo];
        var refsQ = makeSeedRefs(seeds.slice(1, 9), 2);
        bracket.stages.push(buildTop8QF(refsQ, qfBo, false, 'qf'));
      } else if (seeds.length >= 5) {
        bracket.stageNames = ['Meias-Finais', 'FINAL'];
        bracket.stageBestOfs = [sfBo, finBo];
        var refsS = makeSeedRefs(seeds.slice(1, 5), 2);
        bracket.stages.push(buildTop4SF(refsS, sfBo, false, 'sf'));
      } else if (seeds.length >= 3) {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        var refsF = makeSeedRefs(seeds.slice(1, 3), 2);
        bracket.stages.push(buildTwoTeamFinal(refsF, finBo, false, 'final'));
      } else {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        bracket.stages.push([]);
      }
    } else if (policy === 'playoff_finalists') {
      if (seeds.length >= 8) {
        bracket.stageNames = ['Quartos-de-Final', 'Meias-Finais', 'FINAL'];
        bracket.stageBestOfs = [qfBo, sfBo, finBo];
        var refsF8 = makeSeedRefs(seeds.slice(0, 8), 1);
        bracket.stages.push(buildTop8QF(refsF8, qfBo, false, 'qf'));
      } else if (seeds.length >= 4) {
        bracket.stageNames = ['Meias-Finais', 'FINAL'];
        bracket.stageBestOfs = [sfBo, finBo];
        var refsF4 = makeSeedRefs(seeds.slice(0, 4), 1);
        bracket.stages.push(buildTop4SF(refsF4, sfBo, false, 'sf'));
      } else if (seeds.length >= 2) {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        var refsF2 = makeSeedRefs(seeds.slice(0, 2), 1);
        bracket.stages.push(buildTwoTeamFinal(refsF2, finBo, false, 'final'));
      } else {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        bracket.stages.push([]);
      }
    } else {
      if (seeds.length >= 4) {
        bracket.stageNames = ['Meias-Finais', 'FINAL'];
        bracket.stageBestOfs = [sfBo, finBo];
        var refsC4 = makeSeedRefs(seeds.slice(0, 4), 1);
        bracket.stages.push(buildTop4SF(refsC4, sfBo, false, 'sf'));
      } else if (seeds.length >= 2) {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        var refsC2 = makeSeedRefs(seeds.slice(0, 2), 1);
        bracket.stages.push(buildTwoTeamFinal(refsC2, finBo, false, 'final'));
      } else {
        bracket.stageNames = ['FINAL'];
        bracket.stageBestOfs = [finBo];
        bracket.stages.push([]);
      }
    }
    return bracket;
  }

  function createSupercupBracket(country, compMeta, qualifierIds, startDay) {
    var fmt = (compMeta && compMeta.format === 'final4') ? 'final4' : 'final';
    var ids = uniqueIds(qualifierIds || []);
    var cLabel = compLabel(compMeta);
    var title = cLabel ? cLabel : makeTitle('Supertaça', countryNameOf(country));
    var bracket = {
      kind: 'supercup',
      competition: 'supercup',
      divisionId: null,
      countryId: countryIdFromCountry(country),
      title: title,
      promoPolicy: null,
      promoSpots: 0,
      directPromotedIds: [],
      playIn: null,
      stageIndex: 0,
      stageNames: ['FINAL'],
      stageBestOfs: [1],
      stages: [],
      nextMatchDay: toFiniteNumber(startDay, 3),
      daySpacing: 2,
      finished: false,
      championId: null,
      runnerUpId: null,
      promotedIds: [],
      pyramidCup: null,
      neutralVenue: true,
      format: fmt
    };
    if (fmt === 'final4' && ids.length >= 4) {
      bracket.stageNames = ['Meias-Finais', 'FINAL'];
      bracket.stageBestOfs = [1, 1];
      var refs4 = makeSeedRefs(ids.slice(0, 4), 1);
      bracket.stages.push([
        buildSeriesFromRefs('sf-0', refs4[0], refs4[3], 1, true, false),
        buildSeriesFromRefs('sf-1', refs4[1], refs4[2], 1, true, false)
      ]);
    } else if (ids.length >= 2) {
      var refs2 = makeSeedRefs(ids.slice(0, 2), 1);
      bracket.stages.push(buildTwoTeamFinal(refs2, 1, true, 'final'));
    } else {
      bracket.stages.push([]);
      if (ids.length === 1) {
        bracket.finished = true;
        bracket.championId = ids[0];
      }
    }
    return bracket;
  }

  function createPyramidDomesticCup(country, compMeta, tier1Ids, tier2Ids, tier3Ids, playerTeamId, startDay) {
    var cLabel = compLabel(compMeta);
    var title = cLabel ? cLabel : makeTitle('Taça Nacional', countryNameOf(country));
    var tier1Seeds = uniqueIds(tier1Ids || []).slice(0, 8);
    var tier2Pool = pickCupPool(tier2Ids, playerTeamId, 12);
    var tier3Pool = pickCupPool(tier3Ids, playerTeamId, 8);
    var bracket = {
      kind: 'domestic_cup',
      competition: 'cup',
      divisionId: null,
      countryId: countryIdFromCountry(country),
      title: title,
      promoPolicy: null,
      promoSpots: 0,
      directPromotedIds: [],
      playIn: null,
      stageIndex: 0,
      stageNames: CUP_STAGE_NAMES.slice(),
      stageBestOfs: [1, 1, 1, 1, 1, 1],
      stages: [],
      nextMatchDay: toFiniteNumber(startDay, CUP_STAGE_DAYS[0]),
      daySpacing: 2,
      stageDays: CUP_STAGE_DAYS.slice(),
      finished: false,
      championId: null,
      runnerUpId: null,
      promotedIds: [],
      pyramidCup: {
        tier1Seeds: tier1Seeds,
        tier2Pool: tier2Pool,
        tier3Pool: tier3Pool
      }
    };
    bracket.stages.push(buildPyramidStage(bracket, 0));
    return bracket;
  }

  function updateCupTier1Seeds(bracket, freshTier1StandingsIds) {
    if (!bracket || !bracket.pyramidCup) return bracket;
    var fresh = uniqueIds(freshTier1StandingsIds || []).slice(0, 8);
    bracket.pyramidCup.tier1Seeds = fresh;
    if (!bracket.finished && bracket.stageIndex === 2 && bracket.stages) {
      var st = bracket.stages[2];
      if (!st || listUnplayed(st)) {
        bracket.stages[2] = buildPyramidStage(bracket, 2);
      }
    }
    return bracket;
  }

  function getNextPlayerMatch(bracket, playerTeamId) {
    if (!bracket || bracket.finished) return null;
    if (playerTeamId === null || typeof playerTeamId === 'undefined' || playerTeamId === '') return null;
    var piActive = activePlayInStep(bracket);
    var series = null;
    if (piActive) {
      series = findUnfinishedForTeam(bracket.playIn.matches || [], playerTeamId);
    } else {
      var stage = (bracket.stages && bracket.stages[bracket.stageIndex]) || [];
      series = findUnfinishedForTeam(stage, playerTeamId);
    }
    if (!series) return null;
    var gameNum = series.games.length + 1;
    var venue = getGameHomeTeam(series, gameNum);
    var homeId = venue.homeId;
    var awayId = venue.awayId;
    var isHome = homeId === playerTeamId;
    var opponentId = isHome ? awayId : homeId;
    var isElimination = series.bestOf === 1 ||
      series.winsHigh === series.winsNeeded - 1 ||
      series.winsLow === series.winsNeeded - 1;
    var isFinal = !piActive && bracket.stageIndex === bracket.stageNames.length - 1;
    var stageName = piActive ? 'Play-In' : (bracket.stageNames[bracket.stageIndex] || 'FINAL');
    var seriesScore = series.winsHigh + '-' + series.winsLow;
    var shortLabel = (piActive ? 'Play-In' : stageName) + ' · J' + gameNum;
    var label = stageName + ' · Jogo ' + gameNum + ' · ' + seriesScore;
    return {
      competition: bracket.competition,
      kind: bracket.kind,
      bracketId: bracket.divisionId || bracket.countryId || null,
      stageIndex: bracket.stageIndex,
      stageName: stageName,
      shortLabel: shortLabel,
      label: label,
      seriesId: series.id,
      gameNum: gameNum,
      bestOf: series.bestOf,
      winsHigh: series.winsHigh,
      winsLow: series.winsLow,
      highSeedId: series.highSeedId,
      lowSeedId: series.lowSeedId,
      seriesScore: seriesScore,
      isElimination: isElimination,
      isFinal: isFinal,
      homeId: homeId,
      awayId: awayId,
      isHome: isHome,
      opponentId: opponentId,
      day: bracket.nextMatchDay
    };
  }

  function seriesListHasTeam(list, teamId) {
    return listHasAliveTeam(list, teamId);
  }

  function isTeamAlive(bracket, teamId) {
    if (!bracket || bracket.finished) return false;
    if (teamId === null || typeof teamId === 'undefined' || teamId === '') return false;
    if (activePlayInStep(bracket) && bracket.playIn) {
      var pi2 = bracket.playIn;
      if (seriesListHasTeam(pi2.matches || [], teamId)) return true;
      var top6 = pi2.top6Seeds || [];
      for (var t = 0; t < top6.length; t++) {
        if (top6[t] === teamId) return true;
      }
      if (pi2.seed7Id === teamId) return true;
      return false;
    }
    var stage = (bracket.stages && bracket.stages[bracket.stageIndex]) || [];
    if (listHasAliveTeam(stage, teamId)) return true;
    if (bracket.pyramidCup) {
      var pc = bracket.pyramidCup;
      if (bracket.stageIndex < 1) {
        var t2 = pc.tier2Pool || [];
        for (var i = 0; i < t2.length; i++) {
          if (t2[i] === teamId) return true;
        }
      }
      if (bracket.stageIndex < 2) {
        var t1 = pc.tier1Seeds || [];
        for (var j = 0; j < t1.length; j++) {
          if (t1[j] === teamId) return true;
        }
      }
    }
    return false;
  }

  function advanceStageWithPlayerResult(bracket, fixture, homeScore, awayScore, simFn) {
    if (!bracket || bracket.finished || !fixture) {
      return {
        roundLog: [],
        stageAdvanced: false,
        bracketFinished: !!(bracket && bracket.finished),
        playerStillAlive: false
      };
    }
    var wasPlayIn = activePlayInStep(bracket);
    var list = wasPlayIn
      ? ((bracket.playIn && bracket.playIn.matches) || [])
      : ((bracket.stages && bracket.stages[bracket.stageIndex]) || []);
    var playerId = fixture.isHome ? fixture.homeId : fixture.awayId;
    var playerSeries = findSeriesById(list, fixture.seriesId);
    if (!playerSeries) playerSeries = findUnfinishedForTeam(list, playerId);
    if (!playerSeries) {
      return {
        roundLog: [],
        stageAdvanced: false,
        bracketFinished: !!bracket.finished,
        playerStillAlive: isTeamAlive(bracket, playerId)
      };
    }
    var logStage = bracket.stageIndex;
    var day = toFiniteNumber(bracket.nextMatchDay, 0);
    var neutral = isSeriesNeutral(playerSeries, bracket);
    var expected = getGameHomeTeam(playerSeries, playerSeries.games.length + 1);
    var fHome = fixture.homeId;
    var fAway = fixture.awayId;
    var validHome = fHome === playerSeries.highSeedId || fHome === playerSeries.lowSeedId;
    var validAway = fAway === playerSeries.highSeedId || fAway === playerSeries.lowSeedId;
    if (!validHome || !validAway || fHome === fAway) {
      fHome = expected.homeId;
      fAway = expected.awayId;
    }
    var pGame = recordGame(playerSeries, fHome, fAway, homeScore, awayScore, day, neutral);
    var roundLog = [];
    if (pGame) roundLog.push(logEntry(pGame, playerSeries, logStage, true));
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || s === playerSeries || s.finished) continue;
      var gnum = s.games.length + 1;
      var venue = getGameHomeTeam(s, gnum);
      var sc = runSimulation(simFn, venue.homeId, venue.awayId);
      var game = recordGame(s, venue.homeId, venue.awayId, sc.homeScore, sc.awayScore, day, isSeriesNeutral(s, bracket));
      if (game) roundLog.push(logEntry(game, s, logStage, false));
    }
    incrementDay(bracket);
    var advanced = handlePhaseCompletion(bracket, wasPlayIn);
    return {
      roundLog: roundLog,
      stageAdvanced: !!advanced,
      bracketFinished: !!bracket.finished,
      playerStillAlive: !bracket.finished && isTeamAlive(bracket, playerId)
    };
  }

  function advanceAiOnlyStage(bracket, simFn) {
    if (!bracket || bracket.finished) return bracket;
    var wasPlayIn = activePlayInStep(bracket);
    var list = wasPlayIn
      ? ((bracket.playIn && bracket.playIn.matches) || [])
      : ((bracket.stages && bracket.stages[bracket.stageIndex]) || []);
    var waves = 0;
    while (hasUnfinished(list) && waves < 25) {
      simulateAiWave(bracket, list, simFn);
      waves++;
    }
    handlePhaseCompletion(bracket, wasPlayIn);
    return bracket;
  }

  function simulateBracketComplete(bracket, simFn) {
    if (!bracket) return bracket;
    var guard = 0;
    while (!bracket.finished && guard < 60) {
      advanceAiOnlyStage(bracket, simFn);
      guard++;
    }
    return bracket;
  }

  NSB.systems = NSB.systems || {};
  NSB.systems.playoffs = {
    resolveSeriesLength: resolveSeriesLength,
    getGameHomeTeam: getGameHomeTeam,
    createChampionshipPlayoff: createChampionshipPlayoff,
    createPromotionPlayoff: createPromotionPlayoff,
    createSupercupBracket: createSupercupBracket,
    createPyramidDomesticCup: createPyramidDomesticCup,
    updateCupTier1Seeds: updateCupTier1Seeds,
    getNextPlayerMatch: getNextPlayerMatch,
    isTeamAlive: isTeamAlive,
    advanceStageWithPlayerResult: advanceStageWithPlayerResult,
    advanceAiOnlyStage: advanceAiOnlyStage,
    simulateBracketComplete: simulateBracketComplete
  };
})(window.NSB);