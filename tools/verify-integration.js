#!/usr/bin/env node
'use strict';

/**
 * ============================================================================
 * New Star Basket - Stage 1.7 Headless Integration Verification
 * ============================================================================
 *
 * Node-only, zero-dependency QA harness. It is intentionally NOT referenced by
 * index.html and NOT listed in sw.js.
 *
 * What it verifies:
 *   1. Every <script src="..."> in index.html loads in exact page order inside
 *      a Node VM with minimal DOM stubs.
 *   2. createMatchSession -> full match loop (halftime, timeout, clutch, OT,
 *      foul-out, DNP/bench-skip, Cup, International) -> buildFinalResult() ->
 *      careerSystem.applyPostMatchCareer() -> postMatch.render().
 *   3. LeagueSystem standings, Cup bracket, parallel divisions, season-end
 *      summary & offers, and startNextSeason all execute cleanly.
 *   4. migrateState() repairs a pre-Stage-1 save (missing newer fields) with no
 *      schema breaks and remains idempotent.
 *   5. No exceptions, no undefined/NaN values in results/summaries/RNG output
 *      and rendered HTML.
 *
 * Usage: node tools/verify-integration.js
 * Exit code 0 = all checks passed; 1 = at least one failure.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SEED = 20261228;

let checksPassed = 0;
const failures = [];

function check(condition, label, detail) {
  if (condition) {
    checksPassed += 1;
    console.log('  PASS  ' + label + (detail ? '  [' + detail + ']' : ''));
  } else {
    failures.push(label + (detail ? ' (' + detail + ')' : ''));
    console.log('  FAIL  ' + label + (detail ? '  [' + detail + ']' : ''));
  }
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ----------------------------------------------------------------------------
// Recursive value sanitiser (undefined / NaN detector)
// ----------------------------------------------------------------------------

function findBadValue(value, label, pathStr, issues, seen) {
  if (issues.length >= 25) return;
  if (value === undefined) {
    issues.push(label + ': undefined at ' + (pathStr || '<root>'));
    return;
  }
  if (typeof value === 'number') {
    if (!isFinite(value)) issues.push(label + ': ' + value + ' at ' + (pathStr || '<root>'));
    return;
  }
  if (typeof value === 'string') {
    if (/\b(?:undefined|NaN)\b/.test(value)) {
      issues.push(label + ': bad text "' + value.slice(0, 80) + '" at ' + (pathStr || '<root>'));
    }
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      findBadValue(value[i], label, (pathStr || '') + '[' + i + ']', issues, seen);
    }
    return;
  }
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    findBadValue(value[k], label, (pathStr ? pathStr + '.' : '') + k, issues, seen);
  }
}

function assertClean(value, label) {
  const issues = [];
  findBadValue(value, label, '', issues, new Set());
  check(issues.length === 0, label + ' has no undefined/NaN', issues.slice(0, 3).join(' | '));
  return issues.length === 0;
}

// ----------------------------------------------------------------------------
// VM sandbox with minimal DOM stubs
// ----------------------------------------------------------------------------

function buildSandbox() {
  const store = {};
  const fakeEl = function () {
    return {
      style: {},
      className: '',
      textContent: '',
      innerHTML: '',
      inert: false,
      isConnected: false,
      tabIndex: 0,
      classList: {
        add: function () {},
        remove: function () {},
        toggle: function () {},
        contains: function () { return false; }
      },
      addEventListener: function () {},
      removeEventListener: function () {},
      appendChild: function () {},
      insertBefore: function () {},
      removeChild: function () {},
      focus: function () {},
      setAttribute: function () {},
      getAttribute: function () { return null; },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      getClientRects: function () { return []; },
      matches: function () { return false; }
    };
  };
  const sandbox = {
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: setInterval,
    clearInterval: clearInterval,
    requestAnimationFrame: function () { return 0; },
    cancelAnimationFrame: function () {},
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    navigator: {},
    location: { protocol: 'file:', origin: 'http://localhost' },
    document: {
      readyState: 'loading',
      hidden: false,
      activeElement: null,
      addEventListener: function () {},
      removeEventListener: function () {},
      getElementById: function () { return null; },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      createElement: fakeEl,
      body: fakeEl()
    }
  };
  sandbox.window = sandbox;
  sandbox.NSB = {
    data: {},
    core: {},
    systems: {},
    modules: {},
    match: { modes: {} },
    ui: { components: {}, screens: {}, modals: {} }
  };
  return { sandbox: sandbox, store: store };
}

function loadBrowserScriptsInIndexOrder() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const srcs = [];
  const re = /<script\s+src="([^"]+)"\s*><\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) srcs.push(m[1]);
  if (!srcs.length) throw new Error('No external scripts found in index.html');

  const built = buildSandbox();
  const sandbox = built.sandbox;
  const rng = mulberry32(SEED);
  sandbox.__rng = rng;
  vm.createContext(sandbox);
  vm.runInContext('Math.random = __rng;', sandbox);

  for (let i = 0; i < srcs.length; i++) {
    const rel = srcs[i];
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) throw new Error('Missing script from index.html: ' + rel);
    const code = fs.readFileSync(full, 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return { NSB: sandbox.NSB, sandbox: sandbox, srcs: srcs, rng: rng };
}

// ----------------------------------------------------------------------------
// Synthetic key-moment resolver
// ----------------------------------------------------------------------------

function makeResult(overrides) {
  return Object.assign({
    success: false,
    quality: 'miss',
    points: 0,
    made2: 0,
    made3: 0,
    assist: 0,
    steal: 0,
    block: 0,
    rebound: 0,
    drive: 0,
    ratingDelta: 0,
    commentary: ''
  }, overrides || {});
}

function syntheticMomentResult(context, rng, model) {
  const type = (context && context.type) || 'shoot2';
  const tier = Math.max(1, Math.min(4, Number(context && context.difficulty) || 2));
  const diffOffset = (2 - tier) * 0.10;

  function prob(base) {
    return Math.max(0.08, Math.min(0.92, base + diffOffset));
  }

  function rollFt(count) {
    if (model && typeof model.rollFreeThrows === 'function' && typeof model.computeFreeThrowProb === 'function') {
      return model.rollFreeThrows(count, model.computeFreeThrowProb(context && context.opponentRating)).points;
    }
    let made = 0;
    for (let i = 0; i < count; i++) if (rng() < 0.74) made += 1;
    return made;
  }

  function shot(is3, success) {
    if (success) {
      if (!is3 && rng() < 0.10) {
        return makeResult({
          success: true,
          quality: 'good',
          points: 3,
          made2: 1,
          made3: 0,
          andOne: true,
          drawnFoul: true,
          fta: 1,
          ftm: 1,
          shotAttempt: true,
          shotIs3: false,
          ratingDelta: 0.9,
          commentary: 'AND-ONE'
        });
      }
      return makeResult({
        success: true,
        quality: 'good',
        points: is3 ? 3 : 2,
        made2: is3 ? 0 : 1,
        made3: is3 ? 1 : 0,
        shotAttempt: true,
        shotIs3: is3,
        ratingDelta: is3 ? 0.85 : 0.72,
        commentary: is3 ? 'TRIPLO' : 'CESTO'
      });
    }
    return makeResult({
      success: false,
      quality: 'miss',
      shotAttempt: true,
      shotIs3: is3,
      ratingDelta: is3 ? -0.32 : -0.35,
      commentary: 'FALHOU'
    });
  }

  if (type === 'defense') {
    if (rng() < prob(0.56)) {
      const out = rng();
      if (out < 0.35) {
        return makeResult({ success: true, quality: 'perfect', steal: 1, ratingDelta: 0.95, triggersFastbreak: true, commentary: 'ROUBO' });
      }
      if (out < 0.68) {
        return makeResult({ success: true, quality: 'perfect', block: 1, rebound: 1, ratingDelta: 1.05, commentary: 'ABAFÃO' });
      }
      return makeResult({ success: true, quality: 'good', rebound: 1, ratingDelta: 0.62, commentary: 'PARAGEM' });
    }
    if (rng() < 0.22) {
      const kind = rng();
      if (kind < 0.25) {
        return makeResult({
          success: false,
          oppPoints: 3,
          committedFoul: true,
          foulGuaranteed: true,
          foulType: 'and_one',
          ftaOpp: 1,
          ftmOpp: 1,
          ratingDelta: -0.82,
          commentary: 'AND-ONE RIVAL'
        });
      }
      if (kind < 0.65) {
        const ftPts = rollFt(2);
        return makeResult({
          success: false,
          oppPoints: ftPts,
          committedFoul: true,
          foulGuaranteed: true,
          foulType: 'shooting_foul',
          ftaOpp: 2,
          ftmOpp: ftPts,
          ratingDelta: -0.68,
          commentary: 'FALTA DE LANÇAMENTO'
        });
      }
      const inBonus = Boolean(context && (context.inBonus || (typeof context.teamFoulsMy === 'number' && context.teamFoulsMy >= 4)));
      const ftPts = inBonus ? rollFt(2) : 0;
      return makeResult({
        success: false,
        oppPoints: ftPts,
        committedFoul: true,
        foulGuaranteed: true,
        foulType: 'reach_in',
        ftaOpp: inBonus ? 2 : 0,
        ftmOpp: ftPts,
        bonusFT: inBonus,
        ratingDelta: -0.62,
        commentary: inBonus ? 'FALTA + BÓNUS' : 'FALTA DE ROUBO'
      });
    }
    return makeResult({ success: false, oppPoints: rng() < 0.25 ? 3 : 2, ratingDelta: -0.44, commentary: 'CESTO RIVAL' });
  }

  if (type === 'freethrow') {
    if (rng() < prob(0.78)) {
      const two = rng() < 0.55;
      return makeResult({ success: true, quality: two ? 'perfect' : 'good', points: two ? 2 : 1, fta: 2, ftm: two ? 2 : 1, ratingDelta: two ? 0.55 : 0.2, commentary: 'LL' });
    }
    return makeResult({ success: false, fta: 2, ftm: 0, ratingDelta: -0.35, commentary: 'LL FALHADO' });
  }

  if (type === 'pass') {
    if (rng() < prob(0.66)) {
      const pts = rng() < 0.30 ? 3 : 2;
      return makeResult({ success: true, quality: 'good', points: pts, assist: 1, ratingDelta: 0.8, commentary: 'ASSISTÊNCIA' });
    }
    return makeResult({ success: false, turnover: true, ratingDelta: -0.45, commentary: 'PASSE INTERCETADO' });
  }

  if (type === 'pick_and_roll' || type === 'read_react' || type === 'triple_threat') {
    const roll = rng();
    if (roll < 0.42) {
      if (rng() < prob(0.64)) {
        const pts = rng() < 0.30 ? 3 : 2;
        return makeResult({ success: true, quality: 'good', points: pts, assist: 1, ratingDelta: 0.8, commentary: 'ASSISTÊNCIA' });
      }
      return makeResult({ success: false, turnover: true, ratingDelta: -0.4, commentary: 'PASSE FALHADO' });
    }
    const is3 = roll > 0.78;
    return shot(is3, rng() < prob(is3 ? 0.45 : 0.56));
  }

  if (type === 'fastbreak' || type === 'open_layup') {
    return shot(false, rng() < prob(type === 'open_layup' ? 0.85 : 0.68));
  }

  if (type === 'drive') {
    if (rng() < prob(0.54)) {
      return shot(false, true);
    }
    const fail = rng();
    if (fail < 0.14) {
      return makeResult({
        success: false,
        turnover: true,
        committedFoul: true,
        foulGuaranteed: true,
        foulType: 'offensive_foul',
        ratingDelta: -0.55,
        commentary: 'FALTA ATACANTE'
      });
    }
    if (fail < 0.36) {
      return makeResult({ success: false, turnover: true, ratingDelta: -0.42, commentary: 'BOLA PERDIDA' });
    }
    return shot(false, false);
  }

  const is3 = type === 'shoot3' || type === 'open_3';
  return shot(is3, rng() < prob(is3 ? 0.45 : 0.56));
}

// ----------------------------------------------------------------------------
// Match loop driver
// ----------------------------------------------------------------------------

function runMatchLoop(NSB, session, rng, track) {
  track = track || {};
  track.timeouts = track.timeouts || 0;
  track.halfTimes = track.halfTimes || 0;
  track.keyMoments = track.keyMoments || 0;
  track.chainMoments = track.chainMoments || 0;
  track.clutchMoments = track.clutchMoments || 0;
  track.timeoutPlays = track.timeoutPlays || 0;
  track.fouledOutSeen = Boolean(track.fouledOutSeen);
  track.overtimeSeen = Boolean(track.overtimeSeen);

  let guard = 0;
  const maxSteps = 5000;
  let noneCount = 0;

  while (!session.finished && guard < maxSteps) {
    guard += 1;
    if (session.isOvertime) track.overtimeSeen = true;
    if (session.fouledOut) track.fouledOutSeen = true;
    const res = session.advanceStep();

    if (res.event === 'key_moment' || res.event === 'chain_moment') {
      let ev = res;
      while (ev && (ev.event === 'key_moment' || ev.event === 'chain_moment')) {
        const ctx = ev.context || {};
        if (ev.event === 'key_moment') track.keyMoments += 1;
        else track.chainMoments += 1;
        if (ctx.clutch) track.clutchMoments += 1;
        if (ev.event === 'key_moment' && ctx.reasonTag) {
          if (String(ctx.reasonTag).indexOf('Desconto de Tempo') !== -1) track.timeoutPlays += 1;
        }
        const kmResult = syntheticMomentResult(ctx, rng, NSB.match.model);
        ev = session.resolveKeyMoment(kmResult);
      }
      if (ev && ev.event === 'halftime') {
        track.halfTimes += 1;
        session.resumeFromHalftime();
      } else if (ev && ev.event === 'timeout') {
        track.timeouts += 1;
        session.applyTimeoutChoice('iso');
      }
      continue;
    }

    if (res.event === 'halftime') {
      track.halfTimes += 1;
      session.resumeFromHalftime();
      continue;
    }

    if (res.event === 'timeout') {
      track.timeouts += 1;
      session.applyTimeoutChoice('iso');
      continue;
    }

    if (res.event === 'finished') break;

    if (res.event === 'tick') {
      noneCount = 0;
      continue;
    }

    if (res.event === 'none') {
      noneCount += 1;
      if (noneCount > 3) break;
    }
  }

  return {
    guardExceeded: guard >= maxSteps,
    steps: guard
  };
}

// ----------------------------------------------------------------------------
// Container stub for postMatch.render()
// ----------------------------------------------------------------------------

function makeRenderContainer() {
  const container = {
    innerHTML: '',
    querySelector: function (sel) {
      if (sel === '#pm-continue-btn') {
        return { addEventListener: function () {} };
      }
      return null;
    }
  };
  return container;
}

function buildFreshState(NSB, opts) {
  opts = opts || {};
  const st = NSB.core.createCareerState({
    name: opts.name || 'Integration Tester',
    position: opts.position || 'PG',
    teamId: opts.teamId || 'bairro-alto',
    number: 7,
    skin: '#E8B892',
    hair: '#2C1B18',
    band: '#F26419'
  });
  if (opts.divisionId && opts.divisionId !== st.player.divisionId) {
    // Rebuild at the requested club/division through startNextSeason-like setup
    const div = NSB.data.getDivision(opts.divisionId);
    st.player.divisionId = div.id;
    st.player.teamId = opts.teamId || div.teams[0].id;
    st.player.wage = div.baseWage;
    st.player.contract.winBonus = div.winBonus;
    st.player.clubHistory[0] = { season: 1, teamId: st.player.teamId, divisionId: div.id };
    NSB.systems.league.initSeason(st, div.id);
  }
  if (opts.skillBoost) {
    Object.keys(st.player.skills).forEach(function (k) {
      st.player.skills[k] = Math.max(1, Math.min(99, st.player.skills[k] + opts.skillBoost));
    });
  }
  if (opts.energy != null) st.player.energy = opts.energy;
  return st;
}

function buildLeagueFixture(NSB, state) {
  const fixture = NSB.systems.league.getPlayerNextFixture(state);
  if (!fixture) throw new Error('No player fixture available');
  return fixture;
}

// ----------------------------------------------------------------------------
// Full pipeline: match -> result -> career -> postmatch render
// ----------------------------------------------------------------------------

function runPipeline(NSB, state, fixture, rng, sessionSetup, label) {
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal',
    posture: 'balanced',
    loadManagement: false
  });
  if (sessionSetup) sessionSetup(session);

  const track = {};
  const loopInfo = runMatchLoop(NSB, session, rng, track);
  check(!loopInfo.guardExceeded && session.finished, label + ': full match loop terminates cleanly', loopInfo.steps + ' steps');
  const final = session.buildFinalResult();
  check(Boolean(final && typeof final.homeScore === 'number' && typeof final.awayScore === 'number'), label + ': buildFinalResult returns scores');
  assertClean(final, label + ': final result');
  check(final.playerScore === final.homeScore || final.playerScore === final.awayScore, label + ': player score matches team score');

  let summary = null;
  let err = null;
  try {
    summary = NSB.systems.career.applyPostMatchCareer(state, final);
  } catch (e) {
    err = e;
  }
  check(!err, label + ': applyPostMatchCareer executes without exception', err ? err.stack.split('\n')[0] : '');
  if (err) return { session: session, final: final, summary: null, track: track, html: '' };
  assertClean(summary, label + ': post-match summary');
  check(state.lastMatchSummary === summary, label + ': lastMatchSummary stored');

  const container = makeRenderContainer();
  err = null;
  try {
    NSB.ui.screens.postMatch.render(container, state);
  } catch (e) {
    err = e;
  }
  check(!err, label + ': postMatch.render executes without exception', err ? err.stack.split('\n')[0] : '');
  const html = container.innerHTML || '';
  check(html.length > 200 && html.indexOf('undefined') === -1 && html.indexOf('NaN') === -1, label + ': postMatch HTML clean', html.length + ' chars');
  return { session: session, final: final, summary: summary, track: track, html: html };
}

// ----------------------------------------------------------------------------
// Test sections
// ----------------------------------------------------------------------------

function testScriptLoading(srcs) {
  console.log('\n[1] Browser script loading (index.html order)');
  check(srcs.length >= 45, 'All index.html external scripts found', srcs.length + ' scripts');
  const iModel = srcs.indexOf('src/match/matchmodel.js');
  const iLeague = srcs.indexOf('src/systems/leaguesystem.js');
  check(iModel !== -1 && iLeague !== -1 && iModel < iLeague, 'matchmodel.js loads before leaguesystem.js');
  check(srcs.indexOf('tools/simulate-match.js') === -1, 'tools/simulate-match.js is not referenced by index.html');
}

function testLeagueMatch(NSB, rng) {
  console.log('\n[2] Full league match pipeline (incl. halftime pause)');
  const state = buildFreshState(NSB, { name: 'League Match' });
  const fixture = buildLeagueFixture(NSB, state);
  const out = runPipeline(NSB, state, fixture, rng, null, 'League match');

  check(out.track.halfTimes >= 1, 'Halftime pause occurred and resumed', out.track.halfTimes + 'x');
  check(out.track.keyMoments >= 1 || out.track.clutchMoments >= 1, 'Key moments were resolved in match loop',
    out.track.keyMoments + ' key / ' + out.track.chainMoments + ' chain');
  check(Number.isFinite(state.player.cash) && Number.isFinite(state.player.energy), 'Career economy/energy finite after post-match');
  check(state.season.leagues['3'].round === 1, 'Active league round advanced', state.season.leagues['3'].round);
  check(state.season.leagues['2'].round >= 1 && state.season.leagues['1'].round >= 1, 'Other divisions advanced in parallel',
    'D2 r' + state.season.leagues['2'].round + ', D1 r' + state.season.leagues['1'].round);
  assertClean(state.season.standings, 'League standings');
  assertClean(state.season.cup, 'Cup state');
}

function testForcedTimeoutAndClutch(NSB, rng) {
  console.log('\n[3] Clutch + coach timeout + timeout play');
  const state = buildFreshState(NSB, { name: 'Clutch Timeout' });
  const fixture = buildLeagueFixture(NSB, state);
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal', posture: 'balanced', loadManagement: false
  });
  // Put the session in the final 46s of Q4, close game, on court, timeout not yet offered.
  session.quarter = 4;
  session.clockSec = 30;
  session.clock = '00:30';
  session.homeScore = 80;
  session.awayScore = 80;
  session.quarterScores = { home: [20, 20, 20, 20], away: [20, 20, 20, 20] };
  session.onCourt = true;
  session.rotationPlan = [[1, 40]];
  session.clutchMode = false;
  session.timeoutOffered = false;
  session.isOvertime = false;
  session.started = true;

  const timeoutStep = session.advanceStep();
  check(timeoutStep.event === 'timeout', 'advanceStep returns timeout event in final 46s', timeoutStep.event);
  check(session.clutchMode === true, 'Clutch Time activated before timeout');
  check(timeoutStep.context && timeoutStep.context.clock === '00:30', 'Timeout context carries live clock');
  session.applyTimeoutChoice('iso');
  check(session.pendingTimeoutPlay === 'iso' && session.paused === false, 'applyTimeoutChoice arms timeout play & unpauses');

  const track = { timeouts: 1 };
  const loopInfo = runMatchLoop(NSB, session, rng, track);
  check(!loopInfo.guardExceeded && session.finished, 'Clutch/timeout match finishes cleanly', loopInfo.steps + ' steps');
  check(track.timeoutPlays >= 1, 'Timeout set play key moment was resolved', track.timeoutPlays + 'x');
  check(track.clutchMoments >= 1, 'Clutch key moments resolved', track.clutchMoments + 'x');

  const final = session.buildFinalResult();
  assertClean(final, 'Clutch/timeout final result');
  let err = null;
  let summary = null;
  try { summary = NSB.systems.career.applyPostMatchCareer(state, final); } catch (e) { err = e; }
  check(!err, 'Clutch/timeout applyPostMatchCareer succeeds', err ? err.stack.split('\n')[0] : '');
  const container = makeRenderContainer();
  err = null;
  try { NSB.ui.screens.postMatch.render(container, state); } catch (e) { err = e; }
  check(!err && container.innerHTML.indexOf('undefined') === -1 && container.innerHTML.indexOf('NaN') === -1, 'Clutch/timeout postMatch render clean');
  if (summary) assertClean(summary, 'Clutch/timeout summary');
}

function testForcedOvertime(NSB, rng) {
  console.log('\n[4] Overtime flow');
  const state = buildFreshState(NSB, { name: 'Overtime' });
  const fixture = buildLeagueFixture(NSB, state);
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal', posture: 'balanced', loadManagement: false
  });
  session.quarter = 4;
  session.clockSec = 1;
  session.clock = '00:01';
  session.homeScore = 70;
  session.awayScore = 70;
  session.quarterScores = { home: [17, 18, 18, 17], away: [18, 17, 17, 18] };
  session.possAccumulator = 0;
  session.pendingPossessions = [];
  session.clutchMode = false;
  session.timeoutOffered = true;
  session.started = true;

  const first = session.advanceStep();
  check(session.isOvertime === true || first.event === 'finished', 'Tied Q4 triggers overtime', 'quarter=' + session.quarter);

  const track = { overtimeSeen: true };
  const loopInfo = runMatchLoop(NSB, session, rng, track);
  check(!loopInfo.guardExceeded && session.finished, 'Overtime match finishes cleanly', loopInfo.steps + ' steps');
  const final = session.buildFinalResult();
  check(final.wentToOvertime === true, 'Final result flags wentToOvertime');
  check(Array.isArray(final.quarterScores.home) && final.quarterScores.home.length >= 5, 'Quarter scores include OT period', final.quarterScores.home.length + ' periods');
  check(final.homeScore !== final.awayScore, 'Overtime ends with a winner', final.homeScore + '-' + final.awayScore);
  assertClean(final, 'Overtime final result');

  let err = null;
  let summary = null;
  try { summary = NSB.systems.career.applyPostMatchCareer(state, final); } catch (e) { err = e; }
  check(!err, 'Overtime applyPostMatchCareer succeeds', err ? err.stack.split('\n')[0] : '');
  const container = makeRenderContainer();
  err = null;
  try { NSB.ui.screens.postMatch.render(container, state); } catch (e) { err = e; }
  check(!err && container.innerHTML.indexOf('undefined') === -1 && container.innerHTML.indexOf('NaN') === -1, 'Overtime postMatch render clean');
  if (summary) assertClean(summary, 'Overtime summary');
}

function testForcedFoulOut(NSB, rng) {
  console.log('\n[5] Foul-out (5th personal foul) flow');
  const state = buildFreshState(NSB, { name: 'Foul Out' });
  const fixture = buildLeagueFixture(NSB, state);
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal', posture: 'balanced', loadManagement: false
  });
  session.stats.fouls = 4;
  session.teamFoulsMy = 0;
  session.paused = true;
  session.activeMoment = {
    type: 'defense',
    clutch: false,
    difficulty: 2,
    difficultyMeta: { rewardMult: 1, missPenaltyMult: 1, momentumMult: 1 },
    fromSteal: false
  };
  const ev = session.resolveKeyMoment({
    success: false,
    oppPoints: 2,
    committedFoul: true,
    foulGuaranteed: true,
    foulType: 'shooting_foul',
    ftaOpp: 2,
    ftmOpp: 2,
    ratingDelta: -0.68,
    commentary: 'FALTA DE LANÇAMENTO'
  });
  check(session.stats.fouls === 5, '5th personal foul recorded', session.stats.fouls);
  check(session.fouledOut === true && session.onCourt === false, 'Player flagged fouled out & removed from court', 'ev=' + (ev && ev.event));
  check(state.season.pendingSpecialMatch == null, 'No side effects before career update');

  const track = { fouledOutSeen: true };
  const loopInfo = runMatchLoop(NSB, session, rng, track);
  check(!loopInfo.guardExceeded && session.finished, 'Match finishes cleanly after foul-out', loopInfo.steps + ' steps');
  const final = session.buildFinalResult();
  check(final.fouledOut === true, 'Final result flags fouledOut');
  assertClean(final, 'Foul-out final result');

  let err = null;
  let summary = null;
  try { summary = NSB.systems.career.applyPostMatchCareer(state, final); } catch (e) { err = e; }
  check(!err, 'Foul-out applyPostMatchCareer succeeds', err ? err.stack.split('\n')[0] : '');
  const container = makeRenderContainer();
  err = null;
  try { NSB.ui.screens.postMatch.render(container, state); } catch (e) { err = e; }
  check(!err && container.innerHTML.indexOf('EXCLU') !== -1 && container.innerHTML.indexOf('undefined') === -1, 'Foul-out postMatch render includes exclusion badge');
  if (summary) assertClean(summary, 'Foul-out summary');
}

function testDnpBenchSkip(NSB, rng) {
  console.log('\n[6] DNP / bench-skip flow');
  const state = buildFreshState(NSB, { name: 'Bench DNP', skillBoost: -25 });
  const fixture = buildLeagueFixture(NSB, state);
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal', posture: 'balanced', loadManagement: false
  });
  session.onCourt = false;
  session.subbedOffForGood = true;
  session.targetMinutes = 0;
  session.rotationPlan = [];

  const track = {};
  const loopInfo = runMatchLoop(NSB, session, rng, track);
  check(!loopInfo.guardExceeded && session.finished, 'DNP match loop finishes cleanly', loopInfo.steps + ' steps');
  const final = session.buildFinalResult();
  check(final.didNotPlay === true && final.stats.minutes === 0, 'DNP final result has didNotPlay & 0 minutes');
  assertClean(final, 'DNP final result');

  let err = null;
  let summary = null;
  try { summary = NSB.systems.career.applyPostMatchCareer(state, final); } catch (e) { err = e; }
  check(!err, 'DNP applyPostMatchCareer succeeds', err ? err.stack.split('\n')[0] : '');
  check(summary && summary.didNotPlay === true, 'Summary flags didNotPlay');
  check(state.player.consecutiveDnps === 1, 'Consecutive DNP tracker updated', state.player.consecutiveDnps);
  const container = makeRenderContainer();
  err = null;
  try { NSB.ui.screens.postMatch.render(container, state); } catch (e) { err = e; }
  check(!err && container.innerHTML.indexOf('DNP') !== -1 && container.innerHTML.indexOf('undefined') === -1, 'DNP postMatch render clean');
  if (summary) assertClean(summary, 'DNP summary');
}

function testCupMatch(NSB, rng) {
  console.log('\n[7] Cup match pipeline');
  const state = buildFreshState(NSB, { name: 'Cup Hero' });
  const cup = state.season.cup;
  const stageMatches = cup.stages[cup.stageIndex];
  const myMatch = stageMatches.find(function (m) {
    return m.homeId === state.player.teamId || m.awayId === state.player.teamId;
  });
  check(Boolean(myMatch), 'Cup bracket includes player team in QF');
  const isHome = myMatch.homeId === state.player.teamId;
  const fixture = {
    competition: 'cup',
    stageIndex: cup.stageIndex,
    label: '🏆 Taça Nacional · Quartos-de-Final',
    homeId: myMatch.homeId,
    awayId: myMatch.awayId,
    isHome: isHome,
    opponentId: isHome ? myMatch.awayId : myMatch.homeId
  };
  state.season.pendingSpecialMatch = fixture;

  const out = runPipeline(NSB, state, fixture, rng, null, 'Cup match');
  check(out.summary && out.summary.competition === 'cup', 'Cup summary competition tag');
  check(state.season.cup.stageIndex === 1, 'Cup stage advanced to semi-finals', state.season.cup.stageIndex);
  check(state.season.cup.stages.length === 2 && state.season.cup.stages[0].every(function (m) { return m.played; }), 'All QF games recorded');
  check(state.season.cup.stages[1].length === 2 && state.season.cup.stages[1].every(function (m) {
    return typeof m.homeId === 'string' && typeof m.awayId === 'string';
  }), 'Semi-final bracket generated with valid clubs');
  check(state.season.pendingSpecialMatch === null, 'Pending special match cleared after Cup');
  check(state.season.leagues['3'].round === 0, 'Cup match does not advance league round');
  assertClean(state.season.cup, 'Cup bracket after match');
  assertClean(state.season.standings, 'Standings after Cup');

  // Continue all the way to the Final to validate the winner path & trophy accounting
  const cup2 = state.season.cup;
  const sfStage = cup2.stages[cup2.stageIndex];
  const sfMatch = sfStage.find(function (m) {
    return m.homeId === state.player.teamId || m.awayId === state.player.teamId;
  });
  if (sfMatch) {
    const sfHome = sfMatch.homeId === state.player.teamId;
    const sfFixture = {
      competition: 'cup',
      stageIndex: cup2.stageIndex,
      label: '🏆 Taça Nacional · Meias-Finais',
      homeId: sfMatch.homeId,
      awayId: sfMatch.awayId,
      isHome: sfHome,
      opponentId: sfHome ? sfMatch.awayId : sfMatch.homeId
    };
    state.season.pendingSpecialMatch = sfFixture;
    const sfSession = NSB.match.createMatchSession(state, sfFixture, { workRate: 'normal', posture: 'balanced', loadManagement: false });
    const sfTrack = {};
    runMatchLoop(NSB, sfSession, rng, sfTrack);
    const sfFinal = sfSession.buildFinalResult();
    const sfSummary = NSB.systems.career.applyPostMatchCareer(state, sfFinal);
    assertClean(sfSummary, 'Cup semi-final summary');
    const container = makeRenderContainer();
    NSB.ui.screens.postMatch.render(container, state);
    check(container.innerHTML.indexOf('undefined') === -1, 'Cup semi-final postMatch render clean');
    check(state.season.cup.winnerId !== undefined, 'Cup bracket resolves after semi-final path');
  }
  assertClean(state.season.cup, 'Cup bracket after semi-final');
}

function testIntlMatch(NSB, rng) {
  console.log('\n[8] International match pipeline');
  const state = buildFreshState(NSB, { name: 'Intl Star', skillBoost: 30 });
  const opp = NSB.data.INTERNATIONAL_OPPONENTS[0];
  const isHome = true;
  const fixture = {
    competition: 'intl',
    label: '🇵🇹 Seleção Nacional · Jogo Internacional',
    homeId: isHome ? NSB.data.NATIONAL_TEAM.id : opp.id,
    awayId: isHome ? opp.id : NSB.data.NATIONAL_TEAM.id,
    isHome: isHome,
    opponentId: opp.id
  };
  state.season.pendingSpecialMatch = fixture;

  const out = runPipeline(NSB, state, fixture, rng, null, 'International match');
  check(out.summary && out.summary.competition === 'intl', 'International summary competition tag');
  check(state.player.careerStats.intlCaps === 1, 'International cap recorded', state.player.careerStats.intlCaps);
  check(state.player.careerStats.intlPoints === (out.final ? out.final.stats.points : -1), 'International points accumulated');
  check(state.season.pendingSpecialMatch === null, 'Pending international fixture cleared');
  check(state.season.leagues['3'].round === 0, 'International match does not advance league round');
  check(out.html.indexOf('SELEÇÃO') !== -1, 'Post-match HTML marks Seleção competition');
  assertClean(state.player.careerStats, 'Career stats after international');
}

function testLeagueSeasonFlow(NSB, rng) {
  console.log('\n[9] LeagueSystem standings / Cup / other divisions / season-end & offers');
  const state = buildFreshState(NSB, { name: 'Season Flow' });
  const startOffer = NSB.systems.league.getSeasonSummaryAndOffers(state, false);
  assertClean(startOffer, 'Mid-season summary/offers');
  check(startOffer.offers.length >= 1, 'Mid-season offers generated', startOffer.offers.length + ' offers');

  let guard = 0;
  let specialPlayed = 0;
  while (!state.season.finished && guard < 60) {
    guard += 1;
    const fixture = NSB.systems.league.getPlayerNextFixture(state);
    if (!fixture) break;
    if (fixture.competition === 'cup' || fixture.competition === 'intl') {
      specialPlayed += 1;
      const homeScore = fixture.isHome ? 82 : 78;
      const awayScore = fixture.isHome ? 78 : 82;
      const log = NSB.systems.league.recordSpecialMatchResult(state, fixture, homeScore, awayScore, true);
      check(Array.isArray(log) && log.length >= 1, 'Special match result recorded (' + fixture.competition + ')');
    } else {
      const log = NSB.systems.league.recordRoundResults(state, fixture, 80, 76);
      check(Array.isArray(log) && log.length === 4, 'League round results recorded', 'round ' + state.season.leagues['3'].round);
    }
  }
  check(guard < 60 && state.season.finished === true, '14-round season completes', 'guard=' + guard + ', special=' + specialPlayed);
  check(state.season.leagues['3'].round === 14, 'Active division reached round 14');
  check(state.season.leagues['1'].round === 14 && state.season.leagues['2'].round === 14, 'Other divisions reached round 14',
    'D1 r' + state.season.leagues['1'].round + ' / D2 r' + state.season.leagues['2'].round);
  const allStandingsFinite = ['1', '2', '3'].every(function (key) {
    const lg = state.season.leagues[key];
    return lg.standings.length === 8 && lg.standings.every(function (s) {
      return s.played === 14 && isFinite(s.pts) && isFinite(s.pf) && isFinite(s.pa);
    });
  });
  check(allStandingsFinite, 'All 3 divisions standings complete & finite');
  check(state.season.cup.winnerId !== null && state.season.cup.winnerId !== undefined, 'Cup winner determined', String(state.season.cup.winnerId));
  assertClean(state.season.leagues, 'All division leagues');

  const seasonSummary = NSB.systems.league.getSeasonSummaryAndOffers(state, false);
  assertClean(seasonSummary, 'Season-end summary & offers (stay)');
  check(seasonSummary.offers.length >= 1 && seasonSummary.offers.every(function (o) {
    return typeof o.teamId === 'string' && isFinite(o.wage) && isFinite(o.winBonus) && isFinite(o.pointBonus) && isFinite(o.seasons);
  }), 'Season-end offers have finite contract terms', seasonSummary.offers.length + ' offers');
  const transferSummary = NSB.systems.league.getSeasonSummaryAndOffers(state, true);
  assertClean(transferSummary, 'Season-end summary & offers (transfer request)');

  const chosenOffer = seasonSummary.offers[0];
  let err = null;
  try { NSB.systems.league.startNextSeason(state, chosenOffer); } catch (e) { err = e; }
  check(!err, 'startNextSeason executes without exception', err ? err.stack.split('\n')[0] : '');
  check(state.season.number === 2, 'Next season increments season number', state.season.number);
  check(state.season.leagues['3'].round === 0 && state.season.leagues['2'].round === 0 && state.season.leagues['1'].round === 0,
    'All divisions reset for new season');
  check(state.season.cup && state.season.cup.stageIndex === 0 && state.season.cup.winnerId === null, 'Cup reinitialised for new season');
  assertClean(state.season.leagues, 'New-season leagues');
}

function testMigrateLegacySave(NSB, rng) {
  console.log('\n[10] migrateState on pre-Stage-1 legacy save');
  const teamIds = NSB.data.getDivision(3).teams.map(function (t) { return t.id; });
  // Build a simple 14-round single round-robin-ish fixture list containing the player team each round.
  const fixtures = [];
  for (let r = 0; r < 14; r++) {
    const matches = [];
    for (let i = 0; i < teamIds.length; i += 2) {
      const a = teamIds[(i + r) % teamIds.length];
      const b = teamIds[(i + 1 + r) % teamIds.length];
      if (a === b) continue;
      const played = r < 3;
      matches.push({
        homeId: a, awayId: b,
        played: played,
        homeScore: played ? 78 : null,
        awayScore: played ? 74 : null
      });
    }
    fixtures.push(matches);
  }
  const standings = teamIds.map(function (id) {
    return { teamId: id, played: 3, wins: 1, losses: 2, pf: 220, pa: 230, pts: 4 };
  });

  const legacy = {
    version: 1,
    createdAt: 1700000000000,
    player: {
      name: 'Legacy Guard',
      age: 24,
      number: 9,
      position: 'PG',
      avatar: { skin: '#E8B892', hair: '#2C1B18', band: '#F26419' },
      teamId: 'bairro-alto',
      divisionId: 3,
      cash: 420,
      energy: 80,
      wage: 35,
      contract: { seasonsLeft: 1, winBonus: 20 }, // no pointBonus
      skills: {
        shooting2: 30, shooting3: 31, passing: 40,
        dribbling: 35, defense: 28, physical: 33 // pre-Stage-1 physical -> speed
      },
      // intentionally missing: skillXp, skillLastUsed, seasonStats, recentForm, fatigueLoad,
      // freshBoost, consecutiveDnps, trophyHistory, clubHistory, relaxed fields
      relations: { coach: 50, team: 60, fans: 30, personal: 55 },
      partner: { active: false, name: null, metRound: 0 },
      staff: { agentId: null, trainerId: null },
      inventory: {
        consumables: { 'nrg-can': 1 },
        gearOwned: [],
        gearEquipped: { shoes: null, sleeve: null, headband: null, brace: null },
        lifestyleOwned: []
      },
      careerStats: {
        games: 10, wins: 5, points: 120, assists: 40, steals: 10, rebounds: 30,
        made3: 10, mvps: 1, trophies: 0, ratingSum: 66,
        bestMatchPoints: 22, bestMatchRating: 7.5, winStreak: 2, bestWinStreak: 3
      }
    },
    season: {
      number: 1,
      round: 3,
      fixtures: fixtures,
      standings: standings,
      topScorers: [],
      finished: false
      // intentionally missing: leagues, cup, pendingSpecialMatch, calendar
    },
    news: []
    // intentionally missing: casinoStats, modules, eventHistory, pendingEvent, lastMatchSummary
  };

  let migrated = null;
  let err = null;
  try { migrated = NSB.core.migrateState(legacy); } catch (e) { err = e; }
  check(!err, 'migrateState executes without exception', err ? err.stack.split('\n')[0] : '');
  if (err) return;

  check(migrated.version === 2, 'Legacy save upgraded to version 2');
  check(migrated.player.skills.speed === 33 && migrated.player.skills.physical === undefined, 'physical skill migrated to speed');
  check(Number.isFinite(migrated.player.fatigueLoad) && Number.isFinite(migrated.player.energy), 'Energy/fatigue fields normalised');
  check(Array.isArray(migrated.player.recentForm) && Array.isArray(migrated.player.trophyHistory) && Array.isArray(migrated.player.clubHistory),
    'Player arrays created (recentForm/trophyHistory/clubHistory)');
  check(migrated.player.careerStats.doubleDoubles === 0 && migrated.player.careerStats.intlCaps === 0, 'Career stats extended with new counters');
  check(migrated.season.leagues && Object.keys(migrated.season.leagues).length === 3, 'All 3 divisions created/preserved');
  check(migrated.season.leagues['3'].round === 3, 'Legacy league progress preserved', migrated.season.leagues['3'].round);
  check(migrated.season.cup && Array.isArray(migrated.season.cup.stages) && migrated.season.cup.stages.length === 1, 'Cup initialised for legacy save');
  check(migrated.season.calendar && Array.isArray(migrated.season.calendar.roundDays) && migrated.season.calendar.roundDays.length === 14, 'Calendar initialised for legacy save');
  check(migrated.modules && migrated.modules.enabled && typeof migrated.modules.enabled.romance === 'boolean', 'Modules block normalised');
  check(Array.isArray(migrated.eventHistory), 'eventHistory array created');
  const bad = [];
  findBadValue({
    skills: migrated.player.skills,
    skillXp: migrated.player.skillXp,
    skillLastUsed: migrated.player.skillLastUsed,
    careerStats: migrated.player.careerStats,
    seasonStats: migrated.player.seasonStats,
    relations: migrated.player.relations,
    contract: migrated.player.contract,
    leagues: migrated.season.leagues,
    standings: migrated.season.standings,
    cup: migrated.season.cup,
    calendar: migrated.season.calendar
  }, 'migrated', '', bad, new Set());
  check(bad.length === 0, 'Migrated schema has no undefined/NaN', bad.slice(0, 3).join(' | '));

  // Idempotence
  const second = NSB.core.migrateState(migrated);
  check(second.season.leagues['3'].round === 3 && second.version === 2, 'migrateState is idempotent');

  // End-to-end playable check on the migrated save
  const fixture = NSB.systems.league.getPlayerNextFixture(migrated);
  check(Boolean(fixture) && fixture.competition === 'league', 'Migrated save yields a playable next fixture', fixture ? fixture.label : 'none');
  if (fixture) {
    const session = NSB.match.createMatchSession(migrated, fixture, { workRate: 'normal', posture: 'balanced', loadManagement: false });
    const track = {};
    const loopInfo = runMatchLoop(NSB, session, rng, track);
    check(!loopInfo.guardExceeded && session.finished, 'Migrated save can run a full match', loopInfo.steps + ' steps');
    const final = session.buildFinalResult();
    let postErr = null;
    let summary = null;
    try { summary = NSB.systems.career.applyPostMatchCareer(migrated, final); } catch (e) { postErr = e; }
    check(!postErr, 'Migrated save applies post-match career', postErr ? postErr.stack.split('\n')[0] : '');
    if (summary) {
      assertClean(summary, 'Migrated save post-match summary');
      const container = makeRenderContainer();
      postErr = null;
      try { NSB.ui.screens.postMatch.render(container, migrated); } catch (e) { postErr = e; }
      check(!postErr && container.innerHTML.indexOf('undefined') === -1 && container.innerHTML.indexOf('NaN') === -1,
        'Migrated save postMatch render clean');
    }
    check(migrated.season.leagues['3'].round === 4, 'Migrated save advances to round 4', migrated.season.leagues['3'].round);
  }
}

function testSharedModelAi(NSB) {
  console.log('\n[11] Shared AI quick-sim sanity');
  const home = NSB.data.getTeamById('bairro-alto');
  const away = NSB.data.getTeamById('madeira-waves');
  let bad = 0;
  let ot = 0;
  for (let i = 0; i < 50; i++) {
    const res = NSB.systems.league.simulateAiMatch(home, away);
    if (!isFinite(res.homeScore) || !isFinite(res.awayScore) || !Array.isArray(res.quarterScores.home)) bad += 1;
    if (res.homeScore === res.awayScore) bad += 1;
    if (res.wentToOvertime) ot += 1;
  }
  check(bad === 0, 'simulateAiMatch returns finite, non-tied scores over 50 matches');
  check(NSB.systems.league.simulateAiMatch.length >= 2, 'simulateAiMatch exposed for tooling');
}

// ----------------------------------------------------------------------------
// Main
// ----------------------------------------------------------------------------

function main() {
  console.log('New Star Basket - Stage 1.7 Integration Verification');
  console.log('Node ' + process.version + ' | seed ' + SEED);
  const loaded = loadBrowserScriptsInIndexOrder();
  const NSB = loaded.NSB;
  const rng = loaded.rng;

  testScriptLoading(loaded.srcs);
  testLeagueMatch(NSB, rng);
  testForcedTimeoutAndClutch(NSB, rng);
  testForcedOvertime(NSB, rng);
  testForcedFoulOut(NSB, rng);
  testDnpBenchSkip(NSB, rng);
  testCupMatch(NSB, rng);
  testIntlMatch(NSB, rng);
  testLeagueSeasonFlow(NSB, rng);
  testMigrateLegacySave(NSB, rng);
  testSharedModelAi(NSB);

  console.log('\n============================================================');
  console.log('Integration checks passed: ' + checksPassed + ' | failed: ' + failures.length);
  if (failures.length) {
    console.log('Failures:');
    failures.forEach(function (f) { console.log('  - ' + f); });
    process.exit(1);
  }
  process.exit(0);
}

try {
  main();
} catch (err) {
  console.error('FATAL: ' + (err && err.stack ? err.stack : err));
  process.exit(1);
}
