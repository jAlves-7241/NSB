#!/usr/bin/env node
'use strict';

/**
 * ============================================================================
 * New Star Basket - Stage 1.5 Match Engine Harness (Event-Driven Attribution)
 * ============================================================================
 *
 * Node-only, zero-dependency balance tool. It never runs in the browser and is
 * intentionally NOT listed in sw.js.
 *
 * Modes:
 *   all     Run unit + full-match + AI quick-sim benchmarks + target summary
 *   unit    Background possession model benchmark (`simulatePossession` + session)
 *   full    Full interactive matches (`createMatchSession` + synthetic moments)
 *   ai      League AI quick-sim benchmark (`NSB.systems.league.simulateAiMatch`)
 *
 * Usage:
 *   node tools/simulate-match.js
 *   node tools/simulate-match.js full --matches=200 --profile=average
 *   node tools/simulate-match.js unit --unit-samples=50000
 *   node tools/simulate-match.js ai --ai-matches=200
 *   node tools/simulate-match.js --json
 *   node tools/simulate-match.js --strict        (exit 1 if any target fails)
 *
 * Reproducibility:
 *   Every section/scenario uses a seeded PRNG derived from `--seed`. Both the
 *   VM scripts and the host-side synthetic key-moment resolver draw from the
 *   same deterministic stream.
 *
 * Synthetic key moments:
 *   The harness does not render canvas minigames. It substitutes a transparent
 *   synthetic resolver driven by the allocated situation difficulty tier and a
 *   chosen player skill profile (poor / average / elite). Team scores and pace
 *   are therefore meaningful; individual player lines are only as realistic
 *   as the engine's attribution logic stacked on top of that profile.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const HARNESS_VERSION = 'stage-1.5';

const LOAD_FILES = [
  'src/data/leagues.js',
  'src/data/items.js',
  'src/data/sponsors.js',
  'src/data/events.js',
  'src/core/gamestate.js',
  'src/match/matchmodel.js',
  'src/systems/leaguesystem.js',
  'src/systems/calendarsystem.js',
  'src/match/playcatalog.js',
  'src/match/playdirector.js',
  'src/match/matchengine.js'
];

const DEFAULT_SEED = 20261227;
const DEFAULT_MATCHES = 500;
const DEFAULT_UNIT_SAMPLES = 20000;
const DEFAULT_AI_MATCHES = 100;

const RATING_GRID = [50, 54, 58, 62, 66, 70, 74, 78, 82, 86];

const SKILL_PROFILES = {
  poor: { label: 'poor', offense: -0.22, defense: -0.18 },
  average: { label: 'average', offense: 0, defense: 0 },
  elite: { label: 'elite', offense: 0.20, defense: 0.18 }
};

// Baseline player scenarios. All play for BC Bairro Alto (Div. 3, rating 52).
const SCENARIOS = [
  { id: 'rookie-pg', label: 'Rookie PG (default)', position: 'PG', skillBoost: 0 },
  { id: 'rookie-sf', label: 'Rookie SF', position: 'SF', skillBoost: 0 },
  { id: 'rookie-c', label: 'Rookie C', position: 'C', skillBoost: 0 },
  { id: 'starter-pg', label: 'Starter PG', position: 'PG', skillBoost: 3 },
  { id: 'starter-c', label: 'Starter C', position: 'C', skillBoost: 5 },
  { id: 'star-pg', label: 'Star PG', position: 'PG', skillBoost: 38 },
  { id: 'bench-dnp', label: 'Bench / DNP (0 moments)', position: 'SF', skillBoost: -25, forceDnp: true }
];

// ----------------------------------------------------------------------------
// Small math / formatting helpers
// ----------------------------------------------------------------------------

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function sum(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s;
}

function mean(arr) {
  return arr.length ? sum(arr) / arr.length : 0;
}

function stddev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  let acc = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    acc += d * d;
  }
  return Math.sqrt(acc / (arr.length - 1));
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function fmt(v, digits) {
  digits = typeof digits === 'number' ? digits : 1;
  return typeof v === 'number' && isFinite(v) ? v.toFixed(digits) : 'n/a';
}

function fmtSigned(v, digits) {
  digits = typeof digits === 'number' ? digits : 1;
  const n = typeof v === 'number' && isFinite(v) ? v : 0;
  return (n > 0 ? '+' : '') + n.toFixed(digits);
}

function padRight(str, len) {
  str = String(str);
  return str.length >= len ? str : str + ' '.repeat(len - str.length);
}

function padLeft(str, len) {
  str = String(str);
  return str.length >= len ? str : ' '.repeat(len - str.length) + str;
}

function between(v, min, max) {
  return isFinite(v) && v >= min && v <= max;
}

// ----------------------------------------------------------------------------
// Deterministic RNG
// ----------------------------------------------------------------------------

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deriveSeed(baseSeed, label) {
  return ((baseSeed >>> 0) ^ hashString(label)) >>> 0;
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
// CLI
// ----------------------------------------------------------------------------

function printHelp() {
  console.log([
    'New Star Basket - Stage 1.5 Match Engine Harness (Event-Driven Attribution)',
    '',
    'Usage: node tools/simulate-match.js [mode] [options]',
    '',
    'Modes:',
    '  all      Run everything and print the target summary (default)',
    '  unit     Possession/unit benchmark (simulateSinglePossession)',
    '  full     Full interactive match simulation with synthetic key moments',
    '  ai       AI quick-sim benchmark (NSB.systems.league.simulateAiMatch)',
    '',
    'Options:',
    '  --seed=N             Base seed (default ' + DEFAULT_SEED + ')',
    '  --matches=N          Full matches per scenario (default ' + DEFAULT_MATCHES + ')',
    '  --unit-samples=N     Possessions per side per unit state (default ' + DEFAULT_UNIT_SAMPLES + ')',
    '  --ai-matches=N       AI matches per rating pair / fixture (default ' + DEFAULT_AI_MATCHES + ')',
    '  --profile=NAME       Synthetic moment profile: poor | average | elite (default average)',
    '  --scenario=ID        Run one full-match scenario (see list below)',
    '  --json               Print machine-readable JSON instead of the text report',
    '  --strict             Exit with code 1 if any frozen target fails',
    '  --help               Show this help',
    '',
    'Full-match scenarios:'
  ].concat(SCENARIOS.map(function (s) {
    return '  ' + padRight(s.id, 14) + s.label;
  })).join('\n'));
}

function parseArgs(argv) {
  const opts = {
    mode: 'all',
    seed: DEFAULT_SEED,
    matches: DEFAULT_MATCHES,
    unitSamples: DEFAULT_UNIT_SAMPLES,
    aiMatches: DEFAULT_AI_MATCHES,
    profile: 'average',
    scenario: null,
    json: false,
    strict: false,
    help: false
  };

  const validModes = ['all', 'unit', 'full', 'ai'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg.indexOf('--seed=') === 0) {
      opts.seed = parseInt(arg.slice(7), 10);
    } else if (arg.indexOf('--matches=') === 0) {
      opts.matches = parseInt(arg.slice(10), 10);
    } else if (arg.indexOf('--unit-samples=') === 0) {
      opts.unitSamples = parseInt(arg.slice(15), 10);
    } else if (arg.indexOf('--ai-matches=') === 0) {
      opts.aiMatches = parseInt(arg.slice(13), 10);
    } else if (arg.indexOf('--profile=') === 0) {
      opts.profile = arg.slice(10);
    } else if (arg.indexOf('--scenario=') === 0) {
      opts.scenario = arg.slice(11);
    } else if (arg.indexOf('--') !== 0) {
      if (validModes.indexOf(arg) !== -1) {
        opts.mode = arg;
      } else {
        throw new Error('Unknown mode/argument: ' + arg);
      }
    } else {
      throw new Error('Unknown option: ' + arg);
    }
  }

  if (!isFinite(opts.seed)) throw new Error('--seed must be a number');
  if (!Number.isInteger(opts.matches) || opts.matches <= 0) throw new Error('--matches must be a positive integer');
  if (!Number.isInteger(opts.unitSamples) || opts.unitSamples <= 0) throw new Error('--unit-samples must be a positive integer');
  if (!Number.isInteger(opts.aiMatches) || opts.aiMatches <= 0) throw new Error('--ai-matches must be a positive integer');
  if (!SKILL_PROFILES[opts.profile]) throw new Error('--profile must be poor, average or elite');
  if (opts.scenario && !SCENARIOS.some(function (s) { return s.id === opts.scenario; })) {
    throw new Error('Unknown scenario id: ' + opts.scenario);
  }

  return opts;
}

// ----------------------------------------------------------------------------
// VM sandbox loader
// ----------------------------------------------------------------------------

function createEngine(seed) {
  const rng = mulberry32(seed);
  const sandbox = { console: console };
  sandbox.window = sandbox;
  sandbox.NSB = {
    data: {},
    core: {},
    systems: {},
    modules: {},
    match: { modes: {} },
    ui: { components: {}, screens: {}, modals: {} }
  };

  vm.createContext(sandbox);
  sandbox.__rng = rng;
  vm.runInContext('Math.random = __rng;', sandbox);

  for (let i = 0; i < LOAD_FILES.length; i++) {
    const rel = LOAD_FILES[i];
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }

  if (!sandbox.NSB.match || !sandbox.NSB.match.model || typeof sandbox.NSB.match.model.simulateGame !== 'function') {
    throw new Error('NSB.match.model is not loaded (src/match/matchmodel.js is needed by the match harness)');
  }
  if (!sandbox.NSB.systems.league || typeof sandbox.NSB.systems.league.simulateAiMatch !== 'function') {
    throw new Error('NSB.systems.league.simulateAiMatch is not exposed (needed by AI quick-sim harness)');
  }

  return { NSB: sandbox.NSB, rng: rng };
}

// ----------------------------------------------------------------------------
// State, fixture & session helpers
// ----------------------------------------------------------------------------

function buildCareerState(NSB, scenario) {
  const st = NSB.core.createCareerState({
    name: 'Baseline ' + scenario.id,
    position: scenario.position,
    teamId: 'bairro-alto',
    number: 7,
    skin: '#E8B892',
    hair: '#2C1B18',
    band: '#F26419'
  });

  if (scenario.skillBoost) {
    Object.keys(st.player.skills).forEach(function (k) {
      st.player.skills[k] = clamp(st.player.skills[k] + scenario.skillBoost, 1, 99);
    });
  }

  return st;
}

function divisionOpponents(NSB, teamId) {
  const div = NSB.data.getDivision(3);
  return div.teams.filter(function (t) { return t.id !== teamId; });
}

/**
 * Matches the full-match sampling pattern: cycle through Div. 3 opponents while
 * alternating venue. With 7 opponents, every full 14-match cycle gives each
 * opponent exactly one home and one away game.
 */
function buildBaselineFixture(NSB, state, matchIndex) {
  const opponents = divisionOpponents(NSB, state.player.teamId);
  const opp = opponents[matchIndex % opponents.length];
  const isHome = matchIndex % 2 === 0;
  return {
    competition: 'league',
    label: 'Baseline fixture',
    roundIndex: 0,
    matchIndex: 0,
    homeId: isHome ? state.player.teamId : opp.id,
    awayId: isHome ? opp.id : state.player.teamId,
    isHome: isHome,
    opponentId: opp.id
  };
}

// ----------------------------------------------------------------------------
// Synthetic key-moment resolver
// ----------------------------------------------------------------------------

const MOMENT_BASE_SUCCESS = {
  open_layup: 0.88,
  open_3: 0.58,
  fastbreak: 0.68,
  pass: 0.66,
  freethrow: 0.80,
  shoot2: 0.56,
  shoot3: 0.45,
  pick_and_roll: 0.58,
  read_react: 0.58,
  triple_threat: 0.52,
  drive: 0.54,
  defense: 0.54
};

function momentResult(overrides) {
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

function rollSyntheticFreeThrows(model, oppRating, count, rng) {
  if (model && typeof model.rollFreeThrows === 'function' && typeof model.computeFreeThrowProb === 'function') {
    return model.rollFreeThrows(count, model.computeFreeThrowProb(oppRating)).points;
  }
  const rating = (typeof oppRating === 'number' && isFinite(oppRating)) ? oppRating : 65;
  const prob = clamp(0.745 + (rating - 65) * 0.0025, 0.60, 0.88);
  let made = 0;
  for (let i = 0; i < count; i++) {
    if (rng() < prob) made += 1;
  }
  return made;
}

function makeShotResult(is3, success, rng, extra) {
  if (success) {
    // Occasionally convert a 2PT shot through contact (and-one: FG + 1 FT).
    if (!is3 && rng() < 0.12) {
      return momentResult(Object.assign({
        success: true,
        quality: rng() < 0.55 ? 'perfect' : 'good',
        points: 3,
        made2: 1,
        made3: 0,
        andOne: true,
        drawnFoul: true,
        fta: 1,
        ftm: 1,
        shotAttempt: true,
        shotIs3: false,
        ratingDelta: 0.92,
        commentary: 'CESTO + FALTA (AND-ONE)!'
      }, extra || {}));
    }
    return momentResult(Object.assign({
      success: true,
      quality: rng() < 0.55 ? 'perfect' : 'good',
      points: is3 ? 3 : 2,
      made2: is3 ? 0 : 1,
      made3: is3 ? 1 : 0,
      shotAttempt: true,
      shotIs3: is3,
      ratingDelta: is3 ? 0.85 : 0.72,
      commentary: is3 ? 'TRIPLO CONVERTIDO' : 'CESTO CONVERTIDO'
    }, extra || {}));
  }
  return momentResult(Object.assign({
    success: false,
    quality: 'miss',
    shotAttempt: true,
    shotIs3: is3,
    ratingDelta: is3 ? -0.32 : -0.35,
    commentary: is3 ? 'TRIPLO FALHADO' : 'LANÇAMENTO FALHADO'
  }, extra || {}));
}

function makeAssistResult(rng) {
  const points = rng() < 0.30 ? 3 : 2;
  return momentResult({
    success: true,
    quality: points === 3 ? 'perfect' : 'good',
    points: points,
    assist: 1,
    ratingDelta: points === 3 ? 0.92 : 0.80,
    commentary: 'ASSISTÊNCIA CONVERTIDA'
  });
}

function makeOffensiveFoul(extra) {
  return momentResult(Object.assign({
    success: false,
    quality: 'miss',
    turnover: true,
    committedFoul: true,
    foulGuaranteed: true,
    foulType: 'offensive_foul',
    ratingDelta: -0.55,
    commentary: 'FALTA ATACANTE'
  }, extra || {}));
}

function makeDefenseFailure(oppPoints, foulType) {
  const r = momentResult({
    success: false,
    quality: 'miss',
    oppPoints: oppPoints,
    ratingDelta: foulType === 'and_one' ? -0.82 : (foulType === 'shooting_foul' ? -0.68 : (foulType === 'reach_in' ? -0.62 : -0.44)),
    commentary: foulType ? 'FALTA DEFENSIVA' : 'CESTO RIVAL'
  });
  if (foulType) {
    r.committedFoul = true;
    r.foulGuaranteed = true;
    r.foulType = foulType;
  }
  return r;
}

function successProbability(base, difficultyOffset, profileShift) {
  return clamp(base + difficultyOffset + profileShift, 0.05, 0.95);
}

/**
 * Produces a result object shaped like the real canvas minigame outcomes.
 * Probability depends on the allocated situation difficulty tier (1-4) and
 * the selected synthetic player skill profile. Action mix for mixed modes is
 * fixed per situation type (pass vs 2PT vs 3PT) and then resolved by profile.
 */
function syntheticMomentResult(context, profileName, rng, model) {
  const profile = SKILL_PROFILES[profileName] || SKILL_PROFILES.average;
  const type = (context && context.type) || 'shoot2';
  const tier = clamp(Number(context && context.difficulty) || 2, 1, 4);
  const difficultyOffset = (2 - tier) * 0.10;

  if (type === 'defense') {
    const p = successProbability(MOMENT_BASE_SUCCESS.defense, difficultyOffset, profile.defense);
    if (rng() < p) {
      const outcome = rng();
      if (outcome < 0.35) {
        return momentResult({
          success: true,
          quality: 'perfect',
          steal: 1,
          ratingDelta: 0.95,
          triggersFastbreak: true,
          commentary: 'ROUBO DE BOLA'
        });
      }
      if (outcome < 0.65) {
        return momentResult({
          success: true,
          quality: 'perfect',
          block: 1,
          rebound: 1,
          ratingDelta: 1.05,
          triggersFastbreak: rng() < 0.45,
          commentary: 'ABAFÃO'
        });
      }
      const perfect = rng() < 0.50;
      return momentResult({
        success: true,
        quality: perfect ? 'perfect' : 'good',
        rebound: 1,
        ratingDelta: perfect ? 0.82 : 0.62,
        commentary: 'PARAGEM DEFENSIVA'
      });
    }

    // Failure: 22% whistled defensive foul, otherwise opponent scores.
    if (rng() < 0.22) {
      const kind = rng();
      if (kind < 0.25) {
        const r = makeDefenseFailure(3, 'and_one');
        r.ftaOpp = 1;
        r.ftmOpp = 1;
        return r;
      }
      if (kind < 0.65) {
        // Shooting foul: 2 FTs rolled by the shared model (0/2 misses allowed)
        const ftPts = rollSyntheticFreeThrows(model, context && context.opponentRating, 2, rng);
        const r = makeDefenseFailure(ftPts, 'shooting_foul');
        r.ftaOpp = 2;
        r.ftmOpp = ftPts;
        return r;
      }
      // Reach-in foul: FIBA bonus — 2 FTs if my team is over the limit, otherwise sideout (0 pts)
      const inBonus = Boolean(context && (context.inBonus || (typeof context.teamFoulsMy === 'number' && context.teamFoulsMy >= 4)));
      if (inBonus) {
        const ftPts = rollSyntheticFreeThrows(model, context && context.opponentRating, 2, rng);
        const r = makeDefenseFailure(ftPts, 'reach_in');
        r.ftaOpp = 2;
        r.ftmOpp = ftPts;
        r.bonusFT = true;
        return r;
      }
      const r = makeDefenseFailure(0, 'reach_in');
      r.ftaOpp = 0;
      r.ftmOpp = 0;
      r.bonusFT = false;
      return r;
    }
    return makeDefenseFailure(rng() < 0.25 ? 3 : 2, null);
  }

  if (type === 'freethrow') {
    const p = successProbability(MOMENT_BASE_SUCCESS.freethrow, difficultyOffset, profile.offense);
    if (rng() < p) {
      const two = rng() < 0.55;
      return momentResult({
        success: true,
        quality: two ? 'perfect' : 'good',
        points: two ? 2 : 1,
        ratingDelta: two ? 0.55 : 0.20,
        commentary: two ? '2/2 LANCES LIVRES' : '1/2 LANCES LIVRES'
      });
    }
    return momentResult({
      success: false,
      quality: 'miss',
      ratingDelta: -0.35,
      commentary: 'LANCE LIVRE FALHADO'
    });
  }

  if (type === 'pass') {
    const p = successProbability(MOMENT_BASE_SUCCESS.pass, difficultyOffset, profile.offense);
    if (rng() < p) return makeAssistResult(rng);
    return momentResult({
      success: false,
      quality: 'miss',
      turnover: true,
      ratingDelta: -0.45,
      commentary: 'PASSE INTERCETADO'
    });
  }

  if (type === 'pick_and_roll' || type === 'read_react' || type === 'triple_threat') {
    let passW, twoW, threeW;
    if (type === 'pick_and_roll') {
      passW = 0.50; twoW = 0.35; threeW = 0.15;
    } else if (type === 'read_react') {
      passW = 0.45; twoW = 0.40; threeW = 0.15;
    } else {
      passW = 0.30; twoW = 0.45; threeW = 0.25;
    }
    const roll = rng();
    const action = roll < passW ? 'pass' : (roll < passW + twoW ? 'two' : 'three');

    if (action === 'pass') {
      const p = successProbability(MOMENT_BASE_SUCCESS.pass, difficultyOffset, profile.offense);
      if (rng() < p) return makeAssistResult(rng);
      return momentResult({
        success: false,
        quality: 'miss',
        ratingDelta: -0.40,
        commentary: 'PASSE FALHADO'
      });
    }

    const is3 = action === 'three';
    const p = successProbability(is3 ? MOMENT_BASE_SUCCESS.shoot3 : MOMENT_BASE_SUCCESS.shoot2, difficultyOffset, profile.offense);
    return makeShotResult(is3, rng() < p, rng);
  }

  if (type === 'fastbreak') {
    const p = successProbability(MOMENT_BASE_SUCCESS.fastbreak, difficultyOffset, profile.offense);
    if (rng() < p) {
      const is3 = rng() < 0.12;
      return makeShotResult(is3, true, rng, { drive: 1 });
    }
    return makeShotResult(false, false, rng, { drive: 0, ratingDelta: -0.42 });
  }

  if (type === 'drive') {
    const p = successProbability(MOMENT_BASE_SUCCESS.drive, difficultyOffset, profile.offense);
    if (rng() < p) {
      if (rng() < 0.08) {
        return momentResult({
          success: true,
          quality: 'good',
          points: 2,
          drive: 1,
          drawnFoul: true,
          ratingDelta: 0.80,
          commentary: 'FALTA DE BLOQUEIO + 2 LL'
        });
      }
      return makeShotResult(false, true, rng, { drive: 1 });
    }
    const failureRoll = rng();
    if (failureRoll < 0.12) return makeOffensiveFoul();
    if (failureRoll < 0.35) {
      return momentResult({
        success: false,
        quality: 'miss',
        turnover: true,
        ratingDelta: -0.42,
        commentary: 'BOLA PERDIDA'
      });
    }
    return makeShotResult(false, false, rng, { ratingDelta: -0.42 });
  }

  // shoot2 / shoot3 / open_3 / open_layup / fallback
  const is3 = type === 'shoot3' || type === 'open_3';
  const base = MOMENT_BASE_SUCCESS[type] || (is3 ? 0.45 : 0.56);
  const p = successProbability(base, difficultyOffset, profile.offense);
  return makeShotResult(is3, rng() < p, rng);
}

// ----------------------------------------------------------------------------
// Unit possession benchmark
// ----------------------------------------------------------------------------

function createUnitTrack() {
  return {
    samples: 0,
    points: 0,
    scoringPoss: 0,
    fga: 0,
    fgm: 0,
    att2: 0,
    made2: 0,
    att3: 0,
    made3: 0,
    fta: 0,
    ftm: 0,
    ftTrips: 0,
    ftMadeTrips: 0,
    defensiveFouls: 0,
    shootingFouls: 0,
    nonShootingFouls: 0,
    offensiveFouls: 0,
    bonusFTs: 0,
    andOnes: 0,
    turnovers: 0,
    offensiveRebounds: 0,
    ftWithoutFoul: 0
  };
}

function accumulateUnitEvent(track, ev, points) {
  track.samples += 1;
  track.points += points;
  if (points > 0) track.scoringPoss += 1;
  track.fga += ev.fga || 0;
  track.fgm += ev.fgm || 0;
  track.att2 += ev.att2 || 0;
  track.made2 += ev.made2 || 0;
  track.att3 += ev.att3 || 0;
  track.made3 += ev.made3 || 0;
  track.fta += ev.fta || 0;
  track.ftm += ev.ftm || 0;
  if (ev.isFT) {
    track.ftTrips += 1;
    if (ev.ftm > 0) track.ftMadeTrips += 1;
  }
  const defF = ev.defFoulsCommitted || 0;
  track.defensiveFouls += defF;
  track.offensiveFouls += ev.offFoulsCommitted || 0;
  const isShootFoul = ev.foulType === 'shooting_2' || ev.foulType === 'shooting_3' ||
    ev.foulType === 'and_one_2' || ev.foulType === 'and_one_3';
  if (isShootFoul) {
    track.shootingFouls += 1;
    track.nonShootingFouls += Math.max(0, defF - 1);
  } else {
    track.nonShootingFouls += defF;
  }
  if (ev.bonusFT) track.bonusFTs += 1;
  if (ev.andOne) track.andOnes += 1;
  if (ev.turnover) track.turnovers += 1;
  if (ev.offensiveRebound) track.offensiveRebounds += 1;
  if ((ev.fta || 0) > 0 && !ev.foul) track.ftWithoutFoul += 1;
}

function summarizeUnitTrack(track) {
  const n = track.samples || 1;
  const pts = track.points;
  const nonFtMakes = track.made2 + track.made3;
  const ftPts = track.ftm;
  return {
    samples: track.samples,
    points: pts,
    ppp: pts / n,
    scoringPoss: track.scoringPoss,
    scoringRatePct: (track.scoringPoss / n) * 100,
    fgPct: track.fga ? (track.fgm / track.fga) * 100 : 0,
    fg2Pct: track.att2 ? (track.made2 / track.att2) * 100 : 0,
    fg3Pct: track.att3 ? (track.made3 / track.att3) * 100 : 0,
    ftPct: track.fta ? (track.ftm / track.fta) * 100 : 0,
    ftaPerPoss: track.fta / n,
    shootingFoulPct: (track.shootingFouls / n) * 100,
    nonShootingFoulPct: (track.nonShootingFouls / n) * 100,
    bonusFTPct: (track.bonusFTs / n) * 100,
    andOnePct: (track.andOnes / n) * 100,
    turnoverPct: (track.turnovers / n) * 100,
    orebPct: (track.offensiveRebounds / n) * 100,
    ftTrips: track.ftTrips,
    ftTripRatePct: (track.ftTrips / n) * 100,
    ftTripMakeRatePct: track.ftTrips ? (track.ftMadeTrips / track.ftTrips) * 100 : 0,
    ftPoints: ftPts,
    ftPointsPerTrip: track.ftTrips ? ftPts / track.ftTrips : 0,
    defensiveFoulsPerPoss: track.defensiveFouls / n,
    offensiveFoulsPerPoss: track.offensiveFouls / n,
    nonFtMakes: nonFtMakes,
    made2: track.made2,
    made3: track.made3,
    share2PctOfMakes: nonFtMakes ? (track.made2 / nonFtMakes) * 100 : 0,
    share3PctOfMakes: nonFtMakes ? (track.made3 / nonFtMakes) * 100 : 0,
    pointsShare2Pct: pts ? ((2 * track.made2) / pts) * 100 : 0,
    pointsShare3Pct: pts ? ((3 * track.made3) / pts) * 100 : 0,
    pointsShareFtPct: pts ? (ftPts / pts) * 100 : 0,
    ftWithoutFoulViolations: track.ftWithoutFoul
  };
}

function samplePossessionState(NSB, onCourt, samples) {
  const state = buildCareerState(NSB, SCENARIOS[0]);
  const fixture = NSB.systems.league.getPlayerNextFixture(state);
  const session = NSB.match.createMatchSession(state, fixture, {
    workRate: 'normal',
    posture: 'balanced',
    loadManagement: false
  });
  session.onCourt = onCourt;

  let pendingAdd = 0;
  const origAdd = session.addPoints;
  session.addPoints = function (forPlayerTeam, pts) {
    pendingAdd = pts;
    return origAdd.call(this, forPlayerTeam, pts);
  };

  // Reset team fouls every quarter-ish (~18.5 side possessions) so the sample
  // reflects authentic in-game FIBA bonus progression instead of remaining in
  // permanent penalty for thousands of possessions.
  const quarterEvery = Math.max(1, Math.round(NSB.match.model.CONFIG.possessionsPerQuarter));

  function runSide(isMyOffense) {
    const track = createUnitTrack();
    session.teamFoulsMy = 0;
    session.teamFoulsOpp = 0;
    for (let i = 0; i < samples; i++) {
      if (i > 0 && i % quarterEvery === 0) {
        session.teamFoulsMy = 0;
        session.teamFoulsOpp = 0;
      }
      pendingAdd = 0;
      const res = session.simulateSinglePossession(isMyOffense, false);
      accumulateUnitEvent(track, res.event, pendingAdd);
    }
    return summarizeUnitTrack(track);
  }

  const my = runSide(true);
  const opp = runSide(false);
  return {
    onCourt: onCourt,
    side: {
      my: my,
      opp: opp
    },
    avgPpp: (my.ppp + opp.ppp) / 2,
    avgScoringRatePct: (my.scoringRatePct + opp.scoringRatePct) / 2,
    avgFtTripRatePct: (my.ftTripRatePct + opp.ftTripRatePct) / 2,
    invariants: {
      ftWithoutFoulViolations: my.ftWithoutFoulViolations + opp.ftWithoutFoulViolations
    }
  };
}

function cloneDirectCtx(ctx, teamFouls) {
  return {
    rating: ctx.rating,
    isHome: ctx.isHome,
    offDelta: ctx.offDelta || 0,
    defDelta: ctx.defDelta || 0,
    teamFouls: teamFouls || 0
  };
}

/**
 * Direct model benchmark using NSB.match.model.simulatePossession with authentic
 * FIBA team-foul progression (alternating possessions, fouls reset each quarter
 * and carried over into overtime). `samples` is the total number of possessions
 * sampled (split evenly between both sides).
 */
function sampleDirectModelPair(model, homeRating, awayRating, samples, poolTrack) {
  const homeCtx = model.buildTeamContext({ rating: homeRating }, { isHome: true });
  const awayCtx = model.buildTeamContext({ rating: awayRating }, { isHome: false });
  const quarterEvery = Math.max(1, Math.round(model.CONFIG.possessionsPerQuarter));
  const homeTrack = createUnitTrack();
  const awayTrack = createUnitTrack();
  const allTrack = createUnitTrack();
  let teamFoulsHome = 0;
  let teamFoulsAway = 0;
  const rounds = Math.max(1, Math.ceil(samples / 2));

  for (let r = 0; r < rounds; r++) {
    if (r > 0 && r % quarterEvery === 0) {
      teamFoulsHome = 0;
      teamFoulsAway = 0;
    }
    const homeEv = model.simulatePossession(
      cloneDirectCtx(homeCtx, 0),
      cloneDirectCtx(awayCtx, teamFoulsAway)
    );
    teamFoulsHome += homeEv.offFoulsCommitted || 0;
    teamFoulsAway += homeEv.defFoulsCommitted || 0;
    accumulateUnitEvent(homeTrack, homeEv, homeEv.points);
    accumulateUnitEvent(allTrack, homeEv, homeEv.points);
    if (poolTrack) accumulateUnitEvent(poolTrack, homeEv, homeEv.points);

    const awayEv = model.simulatePossession(
      cloneDirectCtx(awayCtx, 0),
      cloneDirectCtx(homeCtx, teamFoulsHome)
    );
    teamFoulsAway += awayEv.offFoulsCommitted || 0;
    teamFoulsHome += awayEv.defFoulsCommitted || 0;
    accumulateUnitEvent(awayTrack, awayEv, awayEv.points);
    accumulateUnitEvent(allTrack, awayEv, awayEv.points);
    if (poolTrack) accumulateUnitEvent(poolTrack, awayEv, awayEv.points);
  }

  return {
    homeRating: homeRating,
    awayRating: awayRating,
    home: summarizeUnitTrack(homeTrack),
    away: summarizeUnitTrack(awayTrack),
    overall: summarizeUnitTrack(allTrack)
  };
}

function runUnitBenchmark(seed, samples) {
  const engine = createEngine(deriveSeed(seed, 'unit'));
  const NSB = engine.NSB;
  const model = NSB.match.model;

  // Direct shared-model verification (foul-aware possession contract)
  const homeCtx = model.buildTeamContext({ rating: 52 }, { isHome: true });
  const awayCtx = model.buildTeamContext({ rating: 51 }, { isHome: false });
  const directProbs = model.computePossessionProbs(homeCtx, awayCtx);
  if (!directProbs ||
      typeof directProbs.make2Prob !== 'number' ||
      typeof directProbs.make3Prob !== 'number' ||
      typeof directProbs.toProb !== 'number' ||
      typeof directProbs.ftMakeProb !== 'number' ||
      typeof directProbs.threePtShare !== 'number') {
    throw new Error('NSB.match.model.computePossessionProbs returned an invalid result');
  }
  const bonusCtx = model.buildTeamContext(
    { rating: 51 },
    { isHome: false, teamFouls: model.CONFIG.teamFoulBonusLimit }
  );
  for (let i = 0; i < 2000; i++) {
    const ev = model.simulatePossession(homeCtx, bonusCtx);
    if (!ev || typeof ev.points !== 'number' || typeof ev.isFT !== 'boolean') {
      throw new Error('NSB.match.model.simulatePossession returned an invalid event');
    }
    if (ev.points !== 2 * ev.made2 + 3 * ev.made3 + ev.ftm) {
      throw new Error('simulatePossession points identity violated');
    }
    if (ev.fgm !== ev.made2 + ev.made3 || ev.fga !== ev.att2 + ev.att3) {
      throw new Error('simulatePossession FG identity violated');
    }
    if (ev.fgm > ev.fga || ev.made3 > ev.att3 || ev.att3 > ev.fga || ev.ftm > ev.fta) {
      throw new Error('simulatePossession shooting split invariant violated');
    }
    if (ev.fta > 0 && !ev.foul) {
      throw new Error('simulatePossession FT-without-foul invariant violated');
    }
  }

  // Stage 1.5: pure attribution model invariant self-check over real events
  if (typeof model.attributePossession !== 'function') {
    throw new Error('NSB.match.model.attributePossession is not exposed');
  }
  const attrCtxs = [
    {
      position: 'PG', roleId: 'starter', usageRate: 0.27, posture: 'balanced', workRate: 'normal',
      skills: { shooting2: 27, shooting3: 27, passing: 37, dribbling: 33, defense: 27, speed: 35 },
      playerOvr: 53, oppRating: 52, teamRating: 52, teamChem: 50, onFire: false, rating: 6,
      momentsTotal: 4, momentsWon: 2
    },
    {
      position: 'C', roleId: 'star', usageRate: 0.32, posture: 'star', workRate: 'hard',
      skills: { shooting2: 80, shooting3: 30, passing: 40, dribbling: 40, defense: 82, speed: 55 },
      playerOvr: 76, oppRating: 52, teamRating: 52, teamChem: 70, onFire: true, rating: 8,
      momentsTotal: 6, momentsWon: 5
    },
    {
      position: 'SF', roleId: 'deep_bench', garbageTimeOnly: true, usageRate: 0.17, posture: 'collective', workRate: 'easy',
      skills: { shooting2: 40, shooting3: 35, passing: 28, dribbling: 30, defense: 33, speed: 35 },
      playerOvr: 45, oppRating: 55, teamRating: 55, teamChem: 35, onFire: false, rating: 4.5,
      momentsTotal: 1, momentsWon: 0
    }
  ];
  for (let i = 0; i < 6000; i++) {
    const isMyOff = i % 2 === 0;
    const ev = model.simulatePossession(
      isMyOff ? homeCtx : bonusCtx,
      isMyOff ? bonusCtx : homeCtx
    );
    const ctx = attrCtxs[i % attrCtxs.length];
    const attr = model.attributePossession(ev, isMyOff, ctx);
    if (!attr) continue;
    if (attr.points !== 2 * attr.made2 + 3 * attr.made3 + attr.ftm) {
      throw new Error('attributePossession points identity violated');
    }
    if (attr.fgm !== attr.made2 + attr.made3) {
      throw new Error('attributePossession FGM identity violated');
    }
    if (attr.made3 > attr.att3 || attr.att3 > attr.fga || attr.fgm > attr.fga || attr.ftm > attr.fta) {
      throw new Error('attributePossession shooting split invariant violated');
    }
    if (attr.points > (ev.points || 0)) {
      throw new Error('attributePossession added points beyond the team event');
    }
    if (attr.points > 0 && (attr.assists > 0 || attr.rebounds > 0 && !ev.offensiveRebound)) {
      throw new Error('attributePossession double-credited a team score');
    }
    if (attr.points > 0 && !(ev.fgm > 0 || ev.isFT)) {
      throw new Error('attributePossession scored on a non-scoring event');
    }
  }

  const onCourt = samplePossessionState(NSB, true, samples);
  const bench = samplePossessionState(NSB, false, samples);

  // Direct model foul/FT benchmark (real events straight from simulatePossession)
  const defaultPair = sampleDirectModelPair(model, 52, 51, samples);
  const div3 = sampleDirectModelPair(model, 55, 54, Math.max(2000, Math.round(samples / 2)));
  const div2 = sampleDirectModelPair(model, 65, 64, Math.max(2000, Math.round(samples / 2)));
  const div1 = sampleDirectModelPair(model, 79, 80, Math.max(2000, Math.round(samples / 2)));

  // Representative overall rating grid (equal ratings, 50-86): headline background PPP
  const perRating = Math.max(6000, samples);
  const gridTrack = createUnitTrack();
  const gridRows = RATING_GRID.map(function (r) {
    const pair = sampleDirectModelPair(model, r, r, perRating, gridTrack);
    return {
      rating: r,
      ppp: pair.overall.ppp,
      ftPct: pair.overall.ftPct,
      pointsPerTeam: pair.overall.ppp * model.CONFIG.possessionsPerQuarter * 4
    };
  });
  const overall = summarizeUnitTrack(gridTrack);
  overall.pointsPerTeam = overall.ppp * model.CONFIG.possessionsPerQuarter * 4;

  const invariants = {
    ftWithoutFoulViolations:
      onCourt.invariants.ftWithoutFoulViolations +
      bench.invariants.ftWithoutFoulViolations +
      defaultPair.overall.ftWithoutFoulViolations +
      div3.overall.ftWithoutFoulViolations +
      div2.overall.ftWithoutFoulViolations +
      div1.overall.ftWithoutFoulViolations +
      overall.ftWithoutFoulViolations
  };
  if (invariants.ftWithoutFoulViolations > 0) {
    throw new Error('Unit benchmark FT-without-foul invariant violated: ' + invariants.ftWithoutFoulViolations);
  }

  return {
    profileNote: 'Session integration (BAL 52 home vs MAD 51) + direct model over Div. 3/2/1 and rating grid 50-86; authentic quarter team-foul progression',
    samplesPerSide: samples,
    onCourt: onCourt,
    bench: bench,
    model: {
      defaultPair: defaultPair,
      div3: div3,
      div2: div2,
      div1: div1,
      ratingGrid: gridRows,
      overall: overall
    },
    backgroundPpp: overall.ppp,
    invariants: invariants
  };
}

// ----------------------------------------------------------------------------
// Full-match simulation
// ----------------------------------------------------------------------------

function newMatchTrack() {
  return {
    keyMoments: 0,
    chainMoments: 0,
    clutchMoments: 0,
    timeoutPlays: 0,
    intentionalFouls: 0,
    momentsMy: 0,
    momentsOpp: 0,
    bgPossMy: 0,
    bgPossOpp: 0,
    bgPtsMy: 0,
    bgPtsOpp: 0,
    ftTripsMy: 0,
    ftTripsOpp: 0,
    ftPtsMy: 0,
    ftPtsOpp: 0,
    nonFt2My: 0,
    nonFt3My: 0,
    nonFt2Opp: 0,
    nonFt3Opp: 0,
    halfTimes: 0,
    timeouts: 0
  };
}

function instrumentSession(session, track) {
  const origSim = session.simulateSinglePossession;
  const origAdd = session.addPoints;
  let pendingAdd = 0;

  session.addPoints = function (forPlayerTeam, pts) {
    pendingAdd = pts;
    return origAdd.call(this, forPlayerTeam, pts);
  };

  session.simulateSinglePossession = function (isMyOffense, allowAttribution) {
    pendingAdd = 0;
    const res = origSim.call(this, isMyOffense, allowAttribution);
    const added = pendingAdd;

    if (isMyOffense) {
      track.bgPossMy++;
      track.bgPtsMy += added;
    } else {
      track.bgPossOpp++;
      track.bgPtsOpp += added;
    }

    if (res.isFT) {
      if (isMyOffense) {
        track.ftTripsMy++;
        track.ftPtsMy += added;
      } else {
        track.ftTripsOpp++;
        track.ftPtsOpp += added;
      }
    } else if (added > 0) {
      if (isMyOffense) {
        if (added === 3) track.nonFt3My++;
        else if (added === 2) track.nonFt2My++;
      } else {
        if (added === 3) track.nonFt3Opp++;
        else if (added === 2) track.nonFt2Opp++;
      }
    }

    return res;
  };
}

function runMatchLoop(session, profileName, rng, track, model) {
  let guard = 0;
  const maxSteps = 5000;
  let noneEvents = 0;

  while (!session.finished && guard < maxSteps) {
    guard++;
    const res = session.advanceStep();

    if (res.event === 'key_moment' || res.event === 'chain_moment') {
      let ev = res;
      while (ev && (ev.event === 'key_moment' || ev.event === 'chain_moment')) {
        const ctx = ev.context || {};
        if (ev.event === 'key_moment') track.keyMoments++;
        else track.chainMoments++;

        if (ctx.clutch) track.clutchMoments++;
        if (ctx.type === 'defense') track.momentsOpp++;
        else track.momentsMy++;

        if (ev.event === 'key_moment' && ctx.reasonTag) {
          if (ctx.reasonTag.indexOf('Desconto de Tempo') !== -1) track.timeoutPlays++;
          if (ctx.reasonTag.indexOf('Falta tática') !== -1) track.intentionalFouls++;
        }

        const kmResult = syntheticMomentResult(ctx, profileName, rng, model);
        ev = session.resolveKeyMoment(kmResult);
      }

      if (ev && ev.event === 'halftime') {
        track.halfTimes++;
        session.resumeFromHalftime();
      }
      // 'finished' exits via the loop condition; 'resumed'/'tick' continue.
      continue;
    }

    if (res.event === 'halftime') {
      track.halfTimes++;
      session.resumeFromHalftime();
      continue;
    }

    if (res.event === 'timeout') {
      track.timeouts++;
      session.applyTimeoutChoice('iso');
      continue;
    }

    if (res.event === 'finished') break;

    if (res.event === 'tick') {
      noneEvents = 0;
      continue;
    }

    if (res.event === 'none') {
      noneEvents++;
      if (noneEvents > 3) break;
    }
  }

  return { guardExceeded: guard >= maxSteps, steps: guard };
}

function createFullAccumulator(scenario) {
  return {
    scenario: scenario,
    meta: null,
    matches: 0,
    played: 0,
    dnp: 0,
    wins: 0,
    losses: 0,
    homeWins: 0,
    awayWins: 0,
    ot: 0,
    fouledOut: 0,
    homeScores: [],
    awayScores: [],
    myScores: [],
    oppScores: [],
    totalScores: [],
    quarterSums: [0, 0, 0, 0],
    quarterCounts: [0, 0, 0, 0],
    otQuarterSums: [],
    otQuarterCounts: [],
    keyMoments: 0,
    chainMoments: 0,
    clutchMoments: 0,
    timeoutPlays: 0,
    intentionalFouls: 0,
    momentsMy: 0,
    momentsOpp: 0,
    bgPossMy: 0,
    bgPossOpp: 0,
    bgPtsMy: 0,
    bgPtsOpp: 0,
    ftTripsMy: 0,
    ftTripsOpp: 0,
    ftPtsMy: 0,
    ftPtsOpp: 0,
    nonFt2My: 0,
    nonFt3My: 0,
    nonFt2Opp: 0,
    nonFt3Opp: 0,
    timeouts: 0,
    halfTimes: 0,
    targetMinutesSum: 0,
    stats: {
      minutes: 0, points: 0, assists: 0, rebounds: 0, steals: 0, blocks: 0,
      fga: 0, fgm: 0, made2: 0, made3: 0, att3: 0, fta: 0, ftm: 0,
      turnovers: 0, fouls: 0, plusMinus: 0, drives: 0, rating: 0,
      momentsTotal: 0, momentsWon: 0, clutchPoints: 0, endEnergy: 0
    },
    doubleDoubles: 0,
    tripleDoubles: 0,
    stuck: 0,
    guardExceeded: 0,
    telemetry: {
      bgPossMy: 0,
      bgPossOpp: 0,
      kmPossMy: 0,
      kmPossOpp: 0,
      chainPossMy: 0,
      bgPtsMy: 0,
      bgPtsOpp: 0,
      ftTripsMy: 0,
      ftTripsOpp: 0,
      regulationPossMy: 0,
      regulationPossOpp: 0,
      foulsMy: 0,
      foulsOpp: 0,
      ftaMy: 0,
      ftaOpp: 0,
      ftmMy: 0,
      ftmOpp: 0,
      bonusTripsMy: 0,
      bonusTripsOpp: 0,
      andOnesMy: 0,
      andOnesOpp: 0,
      ftWithoutFoulViolations: 0,
      playerBgPts: 0,
      playerKmPts: 0,
      teamFgmMy: 0
    },
    telemetryMatches: 0,
    invariants: {
      fgmGtFga: 0,
      fgmSumMismatch: 0,
      ftmGtFta: 0,
      pointsIdentityMismatch: 0,
      pointsGtTeamScore: 0,
      ftWithoutFoulViolations: 0,
      ptsReconViolations: 0,
      made3GtAtt3: 0,
      att3GtFga: 0,
      assistsGtTeamFgm: 0
    }
  };
}

function accumulateMatch(acc, session, final, track, loopInfo) {
  acc.matches++;
  acc.targetMinutesSum += session.targetMinutes || 0;

  const hs = final.homeScore;
  const as = final.awayScore;
  const total = hs + as;

  acc.homeScores.push(hs);
  acc.awayScores.push(as);
  acc.myScores.push(final.playerScore);
  acc.oppScores.push(final.oppScore);
  acc.totalScores.push(total);

  if (hs > as) acc.homeWins++;
  else if (hs < as) acc.awayWins++;

  if (final.won) acc.wins++;
  else acc.losses++;

  if (final.wentToOvertime) acc.ot++;
  if (final.fouledOut) acc.fouledOut++;

  // Quarter splits (home + away combined per quarter)
  const qs = final.quarterScores;
  for (let q = 0; q < qs.home.length; q++) {
    if (q < 4) {
      acc.quarterSums[q] += qs.home[q] + qs.away[q];
      acc.quarterCounts[q] += 1;
    } else {
      const oi = q - 4;
      if (typeof acc.otQuarterSums[oi] !== 'number') {
        acc.otQuarterSums[oi] = 0;
        acc.otQuarterCounts[oi] = 0;
      }
      acc.otQuarterSums[oi] += qs.home[q] + qs.away[q];
      acc.otQuarterCounts[oi] += 1;
    }
  }

  acc.keyMoments += track.keyMoments;
  acc.chainMoments += track.chainMoments;
  acc.clutchMoments += track.clutchMoments;
  acc.timeoutPlays += track.timeoutPlays;
  acc.intentionalFouls += track.intentionalFouls;
  acc.momentsMy += track.momentsMy;
  acc.momentsOpp += track.momentsOpp;
  acc.bgPossMy += track.bgPossMy;
  acc.bgPossOpp += track.bgPossOpp;
  acc.bgPtsMy += track.bgPtsMy;
  acc.bgPtsOpp += track.bgPtsOpp;
  acc.ftTripsMy += track.ftTripsMy;
  acc.ftTripsOpp += track.ftTripsOpp;
  acc.ftPtsMy += track.ftPtsMy;
  acc.ftPtsOpp += track.ftPtsOpp;
  acc.nonFt2My += track.nonFt2My;
  acc.nonFt3My += track.nonFt3My;
  acc.nonFt2Opp += track.nonFt2Opp;
  acc.nonFt3Opp += track.nonFt3Opp;
  acc.timeouts += track.timeouts;
  acc.halfTimes += track.halfTimes;

  // Real engine possession telemetry (Stage 1.3)
  if (session.telemetry) {
    const tel = session.telemetry;
    Object.keys(acc.telemetry).forEach(function (k) {
      if (typeof tel[k] === 'number') acc.telemetry[k] += tel[k];
    });
    acc.telemetryMatches += 1;
  }

  const st = final.stats;

  if (!final.didNotPlay) {
    acc.played++;
    acc.stats.minutes += st.minutes || 0;
    acc.stats.points += st.points || 0;
    acc.stats.assists += st.assists || 0;
    acc.stats.rebounds += st.rebounds || 0;
    acc.stats.steals += st.steals || 0;
    acc.stats.blocks += st.blocks || 0;
    acc.stats.fga += st.fga || 0;
    acc.stats.fgm += st.fgm || 0;
    acc.stats.made2 += st.made2 || 0;
    acc.stats.made3 += st.made3 || 0;
    acc.stats.att3 += st.att3 || 0;
    acc.stats.fta += st.fta || 0;
    acc.stats.ftm += st.ftm || 0;
    acc.stats.turnovers += st.turnovers || 0;
    acc.stats.fouls += st.fouls || 0;
    acc.stats.plusMinus += st.plusMinus || 0;
    acc.stats.drives += st.drives || 0;
    acc.stats.rating += final.rating || 0;
    acc.stats.momentsTotal += st.momentsTotal || 0;
    acc.stats.momentsWon += st.momentsWon || 0;
    acc.stats.clutchPoints += st.clutchPoints || 0;
    acc.stats.endEnergy += final.endEnergy || 0;
    if (final.doubleDouble) acc.doubleDoubles++;
    if (final.tripleDouble) acc.tripleDoubles++;
  } else {
    acc.dnp++;
  }

  // Box-score invariant diagnostics (no duplicate points / valid shooting splits)
  if (st.fgm > st.fga) acc.invariants.fgmGtFga++;
  if ((st.made2 || 0) + (st.made3 || 0) !== (st.fgm || 0)) acc.invariants.fgmSumMismatch++;
  if (st.ftm > st.fta) acc.invariants.ftmGtFta++;
  if ((st.points || 0) !== 2 * (st.made2 || 0) + 3 * (st.made3 || 0) + (st.ftm || 0)) {
    acc.invariants.pointsIdentityMismatch++;
  }
  if ((st.points || 0) > final.playerScore) acc.invariants.pointsGtTeamScore++;
  if (session.telemetry && session.telemetry.ftWithoutFoulViolations) {
    acc.invariants.ftWithoutFoulViolations += session.telemetry.ftWithoutFoulViolations;
  }
  // Stage 1.5 attribution invariants
  if ((st.made3 || 0) > (st.att3 || 0)) acc.invariants.made3GtAtt3++;
  if ((st.att3 || 0) > (st.fga || 0)) acc.invariants.att3GtFga++;
  if (session.telemetry) {
    const telMatch = session.telemetry;
    if ((st.points || 0) !== (telMatch.playerKmPts || 0) + (telMatch.playerBgPts || 0)) {
      acc.invariants.ptsReconViolations++;
    }
    if ((st.assists || 0) > (telMatch.teamFgmMy || 0)) {
      acc.invariants.assistsGtTeamFgm++;
    }
  } else {
    acc.invariants.ptsReconViolations++;
  }

  if (loopInfo.guardExceeded) acc.guardExceeded++;
  if (!final.didNotPlay && !session.finished) acc.stuck++;
}

function summarizeFull(acc) {
  const matches = acc.matches || 1;
  const played = acc.played || 1;
  const allScores = acc.homeScores.concat(acc.awayScores);
  const sortedScores = allScores.slice().sort(function (a, b) { return a - b; });
  const inBand = allScores.filter(function (x) { return x >= 72 && x <= 94; }).length;

  const s = acc.stats;
  const perGame = function (key) { return s[key] / played; };
  const fgPct = s.fga > 0 ? (s.fgm / s.fga) * 100 : 0;
  const fg3Pct = s.att3 > 0 ? (s.made3 / s.att3) * 100 : 0;
  const ftPct = s.fta > 0 ? (s.ftm / s.fta) * 100 : 0;

  const quarterTotals = acc.quarterCounts.map(function (c, i) {
    return c ? acc.quarterSums[i] / c : 0;
  });
  const otQuarterTotals = acc.otQuarterCounts.map(function (c, i) {
    return c ? acc.otQuarterSums[i] / c : 0;
  });

  const totalMoments = acc.keyMoments + acc.chainMoments;
  const tel = acc.telemetry || {};
  const hasTel = acc.telemetryMatches > 0;
  const bgPossMy = hasTel ? tel.bgPossMy : acc.bgPossMy;
  const bgPossOpp = hasTel ? tel.bgPossOpp : acc.bgPossOpp;
  const kmPossMy = hasTel ? tel.kmPossMy : Math.max(0, acc.momentsMy - acc.chainMoments);
  const kmPossOpp = hasTel ? tel.kmPossOpp : acc.momentsOpp;
  const chainPossMy = hasTel ? tel.chainPossMy : acc.chainMoments;
  const effPossMy = bgPossMy + kmPossMy + chainPossMy;
  const effPossOpp = bgPossOpp + kmPossOpp;
  const regulationPossMy = hasTel ? tel.regulationPossMy : effPossMy;
  const regulationPossOpp = hasTel ? tel.regulationPossOpp : effPossOpp;
  const bgPtsMy = hasTel ? tel.bgPtsMy : acc.bgPtsMy;
  const bgPtsOpp = hasTel ? tel.bgPtsOpp : acc.bgPtsOpp;
  const ftTripsMy = hasTel ? tel.ftTripsMy : acc.ftTripsMy;
  const ftTripsOpp = hasTel ? tel.ftTripsOpp : acc.ftTripsOpp;

  return {
    scenario: acc.scenario,
    meta: acc.meta,
    matches: acc.matches,
    played: acc.played,
    dnp: acc.dnp,
    dnpPct: (acc.dnp / matches) * 100,
    wins: acc.wins,
    losses: acc.losses,
    winPct: (acc.wins / matches) * 100,
    homeWinPct: (acc.homeWins / matches) * 100,
    awayWinPct: (acc.awayWins / matches) * 100,
    otPct: (acc.ot / matches) * 100,
    fouledOutPct: (acc.fouledOut / matches) * 100,
    avgTargetMinutes: acc.targetMinutesSum / matches,
    avgMinutes: perGame('minutes'),
    myMean: mean(acc.myScores),
    oppMean: mean(acc.oppScores),
    homeMean: mean(acc.homeScores),
    awayMean: mean(acc.awayScores),
    avgTeamPts: mean(allScores),
    totalMean: mean(acc.totalScores),
    teamScoreStd: stddev(allScores),
    totalStd: stddev(acc.totalScores),
    teamScoreMin: sortedScores.length ? sortedScores[0] : 0,
    teamScoreMax: sortedScores.length ? sortedScores[sortedScores.length - 1] : 0,
    teamScoreP5: percentile(sortedScores, 0.05),
    teamScoreP95: percentile(sortedScores, 0.95),
    inBandPct: allScores.length ? (inBand / allScores.length) * 100 : 0,
    quarterTotals: quarterTotals,
    otQuarterTotals: otQuarterTotals,
    otQuarterGames: acc.otQuarterCounts.length ? acc.otQuarterCounts[0] : 0,
    keyMomentsPerMatch: acc.keyMoments / matches,
    chainMomentsPerMatch: acc.chainMoments / matches,
    totalMomentsPerMatch: totalMoments / matches,
    clutchMomentsPerMatch: acc.clutchMoments / matches,
    timeoutPlaysPerMatch: acc.timeoutPlays / matches,
    intentionalFoulsPerMatch: acc.intentionalFouls / matches,
    timeoutsPerMatch: acc.timeouts / matches,
    halfTimesPerMatch: acc.halfTimes / matches,
    pacePerTeam: (effPossMy + effPossOpp) / 2 / matches,
    regulationPacePerTeam: (regulationPossMy + regulationPossOpp) / 2 / matches,
    regulationPaceMy: regulationPossMy / matches,
    regulationPaceOpp: regulationPossOpp / matches,
    paceMy: effPossMy / matches,
    paceOpp: effPossOpp / matches,
    bgPossPerTeam: (bgPossMy + bgPossOpp) / 2 / matches,
    bgPossMy: bgPossMy / matches,
    bgPossOpp: bgPossOpp / matches,
    kmPossMy: kmPossMy / matches,
    kmPossOpp: kmPossOpp / matches,
    chainPossMy: chainPossMy / matches,
    regulationPossMy: regulationPossMy / matches,
    regulationPossOpp: regulationPossOpp / matches,
    effPossMy: effPossMy / matches,
    effPossOpp: effPossOpp / matches,
    momentsMyPerMatch: acc.momentsMy / matches,
    momentsOppPerMatch: acc.momentsOpp / matches,
    telemetrySource: hasTel ? 'session.telemetry' : 'harness-fallback',
    backgroundPpp: (bgPossMy + bgPossOpp) > 0
      ? (bgPtsMy + bgPtsOpp) / (bgPossMy + bgPossOpp)
      : 0,
    backgroundFtTripRatePct: (bgPossMy + bgPossOpp) > 0
      ? ((ftTripsMy + ftTripsOpp) / (bgPossMy + bgPossOpp)) * 100
      : 0,
    foulsPerTeam: (tel.foulsMy + tel.foulsOpp) / 2 / matches,
    foulsMyPerMatch: tel.foulsMy / matches,
    foulsOppPerMatch: tel.foulsOpp / matches,
    ftaPerTeam: (tel.ftaMy + tel.ftaOpp) / 2 / matches,
    ftmPerTeam: (tel.ftmMy + tel.ftmOpp) / 2 / matches,
    ftPct: (tel.ftaMy + tel.ftaOpp) > 0
      ? ((tel.ftmMy + tel.ftmOpp) / (tel.ftaMy + tel.ftaOpp)) * 100
      : 0,
    bonusTripsPerTeam: (tel.bonusTripsMy + tel.bonusTripsOpp) / 2 / matches,
    andOnesPerTeam: (tel.andOnesMy + tel.andOnesOpp) / 2 / matches,
    ftWithoutFoulViolations: acc.invariants.ftWithoutFoulViolations,
    telemetryPerGame: {
      playerKmPts: (tel.playerKmPts || 0) / played,
      playerBgPts: (tel.playerBgPts || 0) / played,
      teamFgmMy: (tel.teamFgmMy || 0) / played
    },
    stats: {
      minutes: perGame('minutes'),
      points: perGame('points'),
      assists: perGame('assists'),
      rebounds: perGame('rebounds'),
      steals: perGame('steals'),
      blocks: perGame('blocks'),
      fga: perGame('fga'),
      fgm: perGame('fgm'),
      made2: perGame('made2'),
      made3: perGame('made3'),
      att3: perGame('att3'),
      fta: perGame('fta'),
      ftm: perGame('ftm'),
      turnovers: perGame('turnovers'),
      fouls: perGame('fouls'),
      plusMinus: perGame('plusMinus'),
      drives: perGame('drives'),
      rating: perGame('rating'),
      momentsTotal: perGame('momentsTotal'),
      momentsWon: perGame('momentsWon'),
      clutchPoints: perGame('clutchPoints'),
      endEnergy: perGame('endEnergy'),
      fgPct: fgPct,
      fg3Pct: fg3Pct,
      ftPct: ftPct,
      doubleDoubles: acc.doubleDoubles,
      tripleDoubles: acc.tripleDoubles
    },
    invariants: acc.invariants,
    unfinished: acc.stuck,
    guardExceeded: acc.guardExceeded
  };
}

function runFullScenario(scenario, opts) {
  const engine = createEngine(deriveSeed(opts.seed, 'full:' + scenario.id));
  const NSB = engine.NSB;
  const rng = engine.rng;
  const acc = createFullAccumulator(scenario);
  const matchOpts = { workRate: 'normal', posture: 'balanced', loadManagement: false };

  for (let m = 0; m < opts.matches; m++) {
    const state = buildCareerState(NSB, scenario);
    const fixture = buildBaselineFixture(NSB, state, m);
    const session = NSB.match.createMatchSession(state, fixture, matchOpts);
    if (scenario.forceDnp) {
      // Pure bench / DNP player: never enters the court and triggers 0 moments.
      session.onCourt = false;
      session.subbedOffForGood = true;
      session.targetMinutes = 0;
    }

    if (!acc.meta) {
      acc.meta = {
        position: scenario.position,
        ovr: NSB.core.getPlayerOvr(state),
        teamShort: session.playerTeam.short,
        teamRating: session.playerTeam.rating,
        roleId: session.role.id,
        roleLabel: session.role.label,
        roleBaseTargetMinutes: session.role.targetMinutes,
        firstOppShort: session.oppTeam.short,
        firstOppRating: session.oppTeam.rating
      };
    }

    const track = newMatchTrack();
    instrumentSession(session, track);
    const loopInfo = runMatchLoop(session, opts.profile, rng, track, NSB.match.model);
    const final = session.buildFinalResult();
    accumulateMatch(acc, session, final, track, loopInfo);
  }

  return summarizeFull(acc);
}

function computePaceInvariance(full) {
  const ids = ['bench-dnp', 'rookie-pg', 'starter-pg', 'star-pg'].filter(function (id) {
    return Boolean(full.scenarios[id]);
  });
  const target = 74.0;
  const rows = ids.map(function (id) {
    const m = full.scenarios[id];
    return {
      scenario: id,
      moments: m.totalMomentsPerMatch,
      minutes: m.stats.minutes,
      regulationPacePerTeam: m.regulationPacePerTeam,
      totalEffectivePacePerTeam: m.pacePerTeam,
      deltaFromTarget: m.regulationPacePerTeam - target
    };
  });
  const paces = rows.map(function (r) { return r.regulationPacePerTeam; });
  const spread = paces.length ? Math.max.apply(null, paces) - Math.min.apply(null, paces) : 0;
  const maxAbsDelta = paces.length
    ? Math.max.apply(null, paces.map(function (p) { return Math.abs(p - target); }))
    : 0;
  const effOk = rows.every(function (r) {
    return between(r.totalEffectivePacePerTeam, 72, 76);
  });
  return {
    targetRegulationPacePerTeam: target,
    rows: rows,
    spread: spread,
    maxAbsDelta: maxAbsDelta,
    pass: rows.length > 0 && spread <= 0.5 && maxAbsDelta <= 0.5 && effOk
  };
}

// ----------------------------------------------------------------------------
// AI quick-sim benchmark
// ----------------------------------------------------------------------------

function summarizeAiScores(homeScores, awayScores) {
  const teamScores = homeScores.concat(awayScores);
  const totals = homeScores.map(function (h, i) { return h + awayScores[i]; });
  let homeWins = 0;
  for (let i = 0; i < homeScores.length; i++) {
    if (homeScores[i] > awayScores[i]) homeWins++;
  }
  const sorted = teamScores.slice().sort(function (a, b) { return a - b; });
  return {
    matches: homeScores.length,
    homeMean: mean(homeScores),
    awayMean: mean(awayScores),
    teamMean: mean(teamScores),
    totalMean: mean(totals),
    teamScoreStd: stddev(teamScores),
    totalStd: stddev(totals),
    minTeamScore: sorted.length ? sorted[0] : 0,
    maxTeamScore: sorted.length ? sorted[sorted.length - 1] : 0,
    homeWinPct: homeScores.length ? (homeWins / homeScores.length) * 100 : 0,
    homeWins: homeWins
  };
}

function newAiTelemetry() {
  return {
    matches: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeFta: 0,
    awayFta: 0,
    homeFtm: 0,
    awayFtm: 0,
    homeBonus: 0,
    awayBonus: 0,
    homeAndOnes: 0,
    awayAndOnes: 0,
    ftWithoutFoulViolations: 0
  };
}

function accumulateAiTelemetry(tel, res) {
  tel.matches += 1;
  if (res.fouls) {
    tel.homeFouls += res.fouls.home || 0;
    tel.awayFouls += res.fouls.away || 0;
  }
  if (res.fta) {
    tel.homeFta += res.fta.home || 0;
    tel.awayFta += res.fta.away || 0;
  }
  if (res.ftm) {
    tel.homeFtm += res.ftm.home || 0;
    tel.awayFtm += res.ftm.away || 0;
  }
  if (res.bonusTrips) {
    tel.homeBonus += res.bonusTrips.home || 0;
    tel.awayBonus += res.bonusTrips.away || 0;
  }
  if (res.andOnes) {
    tel.homeAndOnes += res.andOnes.home || 0;
    tel.awayAndOnes += res.andOnes.away || 0;
  }
  tel.ftWithoutFoulViolations += res.ftWithoutFoulViolations || 0;
}

function mergeAiTelemetry(target, src) {
  Object.keys(target).forEach(function (k) {
    target[k] += src[k] || 0;
  });
}

function summarizeAiTelemetry(tel) {
  const m = tel.matches || 1;
  const fouls = tel.homeFouls + tel.awayFouls;
  const fta = tel.homeFta + tel.awayFta;
  const ftm = tel.homeFtm + tel.awayFtm;
  const bonus = tel.homeBonus + tel.awayBonus;
  const andOnes = tel.homeAndOnes + tel.awayAndOnes;
  return {
    matches: tel.matches,
    foulsPerTeamPerGame: fouls / 2 / m,
    ftaPerTeamPerGame: fta / 2 / m,
    ftmPerTeamPerGame: ftm / 2 / m,
    ftPct: fta > 0 ? (ftm / fta) * 100 : 0,
    bonusTripsPerTeamPerGame: bonus / 2 / m,
    andOnesPerTeamPerGame: andOnes / 2 / m,
    ftWithoutFoulViolations: tel.ftWithoutFoulViolations
  };
}

function sampleAiPair(NSB, homeRating, awayRating, matches, poolTelemetry) {
  const hs = [];
  const as = [];
  const tel = newAiTelemetry();
  for (let i = 0; i < matches; i++) {
    const res = NSB.systems.league.simulateAiMatch({ rating: homeRating }, { rating: awayRating });
    hs.push(res.homeScore);
    as.push(res.awayScore);
    accumulateAiTelemetry(tel, res);
  }
  if (poolTelemetry) mergeAiTelemetry(poolTelemetry, tel);
  return {
    summary: summarizeAiScores(hs, as),
    telemetry: summarizeAiTelemetry(tel),
    rawTelemetry: tel,
    homeScores: hs,
    awayScores: as
  };
}

function runAiBenchmark(seed, matchesPerPair) {
  const engine = createEngine(deriveSeed(seed, 'ai'));
  const NSB = engine.NSB;
  const overallTel = newAiTelemetry();

  // 1. Rating grid (home x away)
  const allHome = [];
  const allAway = [];
  const pairs = [];
  for (let i = 0; i < RATING_GRID.length; i++) {
    for (let j = 0; j < RATING_GRID.length; j++) {
      const hr = RATING_GRID[i];
      const ar = RATING_GRID[j];
      const run = sampleAiPair(NSB, hr, ar, matchesPerPair, overallTel);
      const summary = run.summary;
      pairs.push({
        homeRating: hr,
        awayRating: ar,
        homeMean: summary.homeMean,
        awayMean: summary.awayMean,
        totalMean: summary.totalMean,
        homeWinPct: summary.homeWinPct
      });
      for (let k = 0; k < run.homeScores.length; k++) {
        allHome.push(run.homeScores[k]);
        allAway.push(run.awayScores[k]);
      }
    }
  }

  const overall = summarizeAiScores(allHome, allAway);

  // Equal-rating pair aggregate (pure home-court advantage)
  const eqHome = [];
  const eqAway = [];
  for (let r = 0; r < RATING_GRID.length; r++) {
    for (let k = 0; k < matchesPerPair; k++) {
      const res = NSB.systems.league.simulateAiMatch(
        { rating: RATING_GRID[r] },
        { rating: RATING_GRID[r] }
      );
      eqHome.push(res.homeScore);
      eqAway.push(res.awayScore);
      accumulateAiTelemetry(overallTel, res);
    }
  }
  const equalRating = summarizeAiScores(eqHome, eqAway);

  // 2. Named rating pairs for quick inspection
  const selectedPairs = [
    { home: 52, away: 51, label: 'BAL 52 vs MAD 51' },
    { home: 60, away: 60, label: '60 vs 60' },
    { home: 70, away: 60, label: '70 vs 60' },
    { home: 70, away: 70, label: '70 vs 70' },
    { home: 80, away: 70, label: '80 vs 70' },
    { home: 80, away: 80, label: '80 vs 80' },
    { home: 86, away: 50, label: '86 vs 50' }
  ].map(function (p) {
    const summary = sampleAiPair(NSB, p.home, p.away, Math.max(matchesPerPair, 100), overallTel).summary;
    return {
      label: p.label,
      homeRating: p.home,
      awayRating: p.away,
      homeMean: summary.homeMean,
      awayMean: summary.awayMean,
      totalMean: summary.totalMean,
      homeWinPct: summary.homeWinPct
    };
  });

  // 3. Same fixture mix as the full-match baseline (BAL 52 vs Div. 3 opponents, both venues)
  const playerTeam = NSB.data.getTeamById('bairro-alto');
  const opponents = divisionOpponents(NSB, playerTeam.id);
  const mixHome = [];
  const mixAway = [];
  const mixTel = newAiTelemetry();
  let balSum = 0;
  let oppSum = 0;
  for (let o = 0; o < opponents.length; o++) {
    const opp = opponents[o];
    for (let v = 0; v < 2; v++) {
      const isHome = v === 0;
      for (let k = 0; k < matchesPerPair; k++) {
        const homeTeam = isHome ? playerTeam : opp;
        const awayTeam = isHome ? opp : playerTeam;
        const res = NSB.systems.league.simulateAiMatch(homeTeam, awayTeam);
        mixHome.push(res.homeScore);
        mixAway.push(res.awayScore);
        accumulateAiTelemetry(mixTel, res);
        accumulateAiTelemetry(overallTel, res);
        balSum += isHome ? res.homeScore : res.awayScore;
        oppSum += isHome ? res.awayScore : res.homeScore;
      }
    }
  }
  const fixtureMix = summarizeAiScores(mixHome, mixAway);
  fixtureMix.playerTeam = playerTeam.short;
  fixtureMix.playerTeamRating = playerTeam.rating;
  fixtureMix.playerTeamMean = balSum / mixHome.length;
  fixtureMix.opponentMean = oppSum / mixHome.length;
  fixtureMix.telemetry = summarizeAiTelemetry(mixTel);

  return {
    matchesPerPair: matchesPerPair,
    ratingGrid: RATING_GRID,
    overall: overall,
    equalRating: equalRating,
    selectedPairs: selectedPairs,
    fixtureMix: fixtureMix,
    telemetry: summarizeAiTelemetry(overallTel),
    pairs: pairs
  };
}

// ----------------------------------------------------------------------------
// Frozen targets & evaluation
// ----------------------------------------------------------------------------

function evaluateTargets(unit, full, ai) {
  const rows = [];
  const on = unit.onCourt;
  // Stage 1.4: the rating curve now spans Div. 3 (~1.03) to Div. 1 (~1.11), so the
  // frozen background PPP guardrail is evaluated on the representative rating-grid
  // overall (50-86), while the default Div. 3 fixture remains visible in [1].
  const pppAvg = typeof unit.backgroundPpp === 'number'
    ? unit.backgroundPpp
    : (on.side.my.ppp + on.side.opp.ppp) / 2;

  rows.push({
    id: 'unit_ppp',
    label: 'Background points per possession (rating-grid avg)',
    value: fmt(pppAvg, 3),
    target: '1.05-1.12',
    pass: between(pppAvg, 1.05, 1.12)
  });

  const defaultFull = full.scenarios['rookie-pg'];
  if (defaultFull) {
    rows.push({
      id: 'full_team_mean',
      label: 'Interactive team mean points (rookie-pg)',
      value: fmt(defaultFull.avgTeamPts, 1),
      target: '76-82',
      pass: between(defaultFull.avgTeamPts, 76, 82)
    });
    rows.push({
      id: 'full_total_mean',
      label: 'Interactive total mean points (rookie-pg)',
      value: fmt(defaultFull.totalMean, 1),
      target: '150-162',
      pass: between(defaultFull.totalMean, 150, 162)
    });
    rows.push({
      id: 'full_team_band_pct',
      label: 'Team scores in 72-94 (rookie-pg)',
      value: fmt(defaultFull.inBandPct, 1) + '%',
      target: '>= 75%',
      pass: defaultFull.inBandPct >= 75
    });
    rows.push({
      id: 'full_pace',
      label: 'Effective pace, possessions/team (rookie-pg)',
      value: fmt(defaultFull.pacePerTeam, 1),
      target: '72-76',
      pass: between(defaultFull.pacePerTeam, 72, 76)
    });
    rows.push({
      id: 'full_home_win',
      label: 'Home win% (rookie-pg)',
      value: fmt(defaultFull.homeWinPct, 1) + '%',
      target: '54-58%',
      pass: between(defaultFull.homeWinPct, 54, 58)
    });
    rows.push({
      id: 'full_ot_rate',
      label: 'Overtime rate (rookie-pg)',
      value: fmt(defaultFull.otPct, 1) + '%',
      target: '4-7%',
      pass: between(defaultFull.otPct, 4, 7)
    });
    const keyMomentScenario = full.scenarios['starter-pg'] || defaultFull;
    rows.push({
      id: 'full_key_moments',
      label: 'Interactive moments per match (starter-pg)',
      value: fmt(keyMomentScenario.totalMomentsPerMatch, 2),
      target: '6-10',
      pass: between(keyMomentScenario.totalMomentsPerMatch, 6, 10)
    });
  }

  const starterPg = full.scenarios['starter-pg'];
  if (starterPg) {
    rows.push({
      id: 'starter_pg_pts',
      label: 'Starter PG points/game',
      value: fmt(starterPg.stats.points, 1) + ' @ ' + fmt(starterPg.stats.minutes, 1) + ' min',
      target: '12-22',
      pass: between(starterPg.stats.points, 12, 22)
    });
  }

  const starPg = full.scenarios['star-pg'];
  if (starPg) {
    rows.push({
      id: 'star_pg_pts',
      label: 'Star PG points/game',
      value: fmt(starPg.stats.points, 1) + ' @ ' + fmt(starPg.stats.minutes, 1) + ' min',
      target: '18-26',
      pass: between(starPg.stats.points, 18, 26)
    });
    rows.push({
      id: 'star_pg_ast',
      label: 'Star PG assists/game',
      value: fmt(starPg.stats.assists, 1),
      target: '5-8',
      pass: between(starPg.stats.assists, 5, 8)
    });
  }

  const starterC = full.scenarios['starter-c'];
  if (starterC) {
    rows.push({
      id: 'starter_c_reb',
      label: 'Starter C rebounds/game',
      value: fmt(starterC.stats.rebounds, 1) + ' @ ' + fmt(starterC.stats.minutes, 1) + ' min',
      target: '6-10',
      pass: between(starterC.stats.rebounds, 6, 10)
    });
  }

  if (defaultFull && ai && ai.fixtureMix) {
    const gap = defaultFull.totalMean - ai.fixtureMix.totalMean;
    rows.push({
      id: 'ai_interactive_gap',
      label: 'AI quick-sim vs interactive total gap (rookie-pg)',
      value: fmtSigned(gap, 1) + ' pts',
      target: '+/-2.0 pts',
      pass: Math.abs(gap) <= 2
    });
  }

  return rows;
}

// ----------------------------------------------------------------------------
// Report formatting
// ----------------------------------------------------------------------------

function formatUnitSection(unit) {
  const lines = [];
  lines.push('[1] UNIT POSSESSION BENCHMARK (real FIBA foul / FT events)');
  lines.push('  ' + unit.profileNote);
  lines.push('  Session integration: ' + unit.samplesPerSide + ' possessions/side/state (BAL 52 home vs MAD 51, team fouls reset every quarter)');
  lines.push('');
  lines.push('  SESSION INTEGRATION');
  const h0 = '  ' + padRight('State', 9) + padRight('Side', 5) +
    padLeft('PPP', 7) + padLeft('FG2%', 7) + padLeft('FG3%', 7) + padLeft('FT%', 7) +
    padLeft('FTA/pos', 8) + padLeft('ShootF%', 8) + padLeft('NonShF%', 8) +
    padLeft('BonusF%', 8) + padLeft('And1%', 7) + padLeft('TO%', 7) + padLeft('OREB%', 7) +
    padLeft('FTnF', 5) + padLeft('Pts% 2/3/FT', 17);
  lines.push(h0);
  ['onCourt', 'bench'].forEach(function (stateKey) {
    const state = unit[stateKey];
    ['my', 'opp'].forEach(function (sideKey) {
      const s = state.side[sideKey];
      lines.push('  ' + padRight(stateKey, 9) + padRight(sideKey.toUpperCase(), 5) +
        padLeft(fmt(s.ppp, 3), 7) +
        padLeft(fmt(s.fg2Pct, 1), 7) +
        padLeft(fmt(s.fg3Pct, 1), 7) +
        padLeft(fmt(s.ftPct, 1), 7) +
        padLeft(fmt(s.ftaPerPoss, 3), 8) +
        padLeft(fmt(s.shootingFoulPct, 1), 8) +
        padLeft(fmt(s.nonShootingFoulPct, 1), 8) +
        padLeft(fmt(s.bonusFTPct, 1), 8) +
        padLeft(fmt(s.andOnePct, 1), 7) +
        padLeft(fmt(s.turnoverPct, 1), 7) +
        padLeft(fmt(s.orebPct, 1), 7) +
        padLeft(String(s.ftWithoutFoulViolations), 5) +
        padLeft(fmt(s.pointsShare2Pct, 1) + '/' + fmt(s.pointsShare3Pct, 1) + '/' + fmt(s.pointsShareFtPct, 1), 17));
    });
  });
  lines.push('');
  lines.push('  DIRECT MODEL (NSB.match.model.simulatePossession; alternating possessions, quarter team-foul progression)');
  const h1 = '  ' + padRight('Sample', 20) +
    padLeft('PPP', 7) + padLeft('Pts/team', 9) +
    padLeft('FG2%', 7) + padLeft('FG3%', 7) + padLeft('FT%', 7) +
    padLeft('FTA/pos', 8) + padLeft('ShootF%', 8) + padLeft('NonShF%', 8) +
    padLeft('BonusF%', 8) + padLeft('And1%', 7) + padLeft('TO%', 7) + padLeft('OREB%', 7) +
    padLeft('FTnF', 5);
  lines.push(h1);
  const modelRows = [
    ['Div. 3 avg (55v54)', unit.model.div3.overall],
    ['Div. 2 avg (65v64)', unit.model.div2.overall],
    ['Div. 1 avg (79v80)', unit.model.div1.overall],
    ['Default (52v51)', unit.model.defaultPair.overall],
    ['Rating grid (50-86)', unit.model.overall]
  ];
  modelRows.forEach(function (row) {
    const s = row[1];
    const ptsTeam = s.ppp * 74;
    lines.push('  ' + padRight(row[0], 20) +
      padLeft(fmt(s.ppp, 3), 7) +
      padLeft(fmt(ptsTeam, 1), 9) +
      padLeft(fmt(s.fg2Pct, 1), 7) +
      padLeft(fmt(s.fg3Pct, 1), 7) +
      padLeft(fmt(s.ftPct, 1), 7) +
      padLeft(fmt(s.ftaPerPoss, 3), 8) +
      padLeft(fmt(s.shootingFoulPct, 1), 8) +
      padLeft(fmt(s.nonShootingFoulPct, 1), 8) +
      padLeft(fmt(s.bonusFTPct, 2), 8) +
      padLeft(fmt(s.andOnePct, 2), 7) +
      padLeft(fmt(s.turnoverPct, 1), 7) +
      padLeft(fmt(s.orebPct, 1), 7) +
      padLeft(String(s.ftWithoutFoulViolations), 5));
  });
  lines.push('');
  lines.push('  Grid pts/team at 74.0 regulation pace: ' + unit.model.ratingGrid.map(function (r) {
    return r.rating + ':' + fmt(r.pointsPerTeam, 1);
  }).join(' | '));
  const div3Pts = unit.model.div3.overall.ppp * 74;
  const div1Pts = unit.model.div1.overall.ppp * 74;
  lines.push('  Headline background PPP (rating-grid overall): ' + fmt(unit.backgroundPpp, 3) +
    ' (target 1.05-1.12) | projected pts/team at 74.0 poss: ' + fmt(unit.model.overall.pointsPerTeam, 1));
  lines.push('  Division check (projected pts/team at 74.0 poss): Div. 3 ' + fmt(div3Pts, 1) +
    ' | Div. 1 ' + fmt(div1Pts, 1));
  lines.push('  Points/possession (session on-court my+opp avg): ' + fmt((unit.onCourt.side.my.ppp + unit.onCourt.side.opp.ppp) / 2, 3) +
    '   (bench avg: ' + fmt((unit.bench.side.my.ppp + unit.bench.side.opp.ppp) / 2, 3) + ')');
  lines.push('  FT-without-foul violations (all unit samples): ' + unit.invariants.ftWithoutFoulViolations + ' (must be 0)');
  return lines;
}

function formatFullSection(full) {
  const lines = [];
  lines.push('[2] FULL-MATCH SIMULATION');
  lines.push('  createMatchSession + synthetic key moments (profile: ' + full.profile + ', seed-derived per scenario)');
  lines.push('  ' + full.matchesPerScenario + ' matches per scenario; Div. 3 opponents cycled, venue alternated.');
  lines.push('');

  lines.push('  TEAM & MATCH METRICS');
  const h1 = '  ' + padRight('Scenario', 11) + padRight('Pos', 4) + padRight('OVR', 4) +
    padRight('Role', 13) + padRight('TgtMin', 7) + padRight('Min', 6) +
    padRight('DNP%', 6) + padRight('Team Mean', 17) + padRight('Total', 7) +
    padRight('RegPace', 8) + padRight('EffPace', 8) + padRight('BG pace', 8) + padRight('HomeWin%', 9) +
    padRight('OT%', 6) + padRight('Moments', 8) + padRight('Win%', 7);
  lines.push(h1);
  Object.keys(full.scenarios).forEach(function (id) {
    const m = full.scenarios[id];
    lines.push('  ' + padRight(id, 11) + padRight(m.meta.position, 4) + padRight(String(m.meta.ovr), 4) +
      padRight(m.meta.roleId, 13) + padRight(fmt(m.avgTargetMinutes, 1), 7) +
      padRight(fmt(m.stats.minutes, 1), 6) + padRight(fmt(m.dnpPct, 1), 6) +
      padRight(fmt(m.myMean, 1) + ' / ' + fmt(m.oppMean, 1), 17) +
      padRight(fmt(m.totalMean, 1), 7) + padRight(fmt(m.regulationPacePerTeam, 1), 8) +
      padRight(fmt(m.pacePerTeam, 1), 8) +
      padRight(fmt(m.bgPossPerTeam, 1), 8) + padRight(fmt(m.homeWinPct, 1), 9) +
      padRight(fmt(m.otPct, 1), 6) + padRight(fmt(m.totalMomentsPerMatch, 2), 8) +
      padRight(fmt(m.winPct, 1), 7));
  });
  lines.push('');

  lines.push('  PLAYER LINES (per played match unless noted)');
  const h2 = '  ' + padRight('Scenario', 11) + padRight('Min', 6) + padRight('PTS', 7) +
    padRight('KM/BG', 10) + padRight('AST', 7) + padRight('REB', 7) + padRight('STL', 6) +
    padRight('BLK', 6) + padRight('FGM/FGA', 10) +
    padRight('FG%', 7) + padRight('3P%', 7) + padRight('FT%', 7) + padRight('TO', 6) +
    padRight('FLS', 6) + padRight('+/-', 7) + padRight('Rating', 7) + padRight('DD/TD', 8);
  lines.push(h2);
  Object.keys(full.scenarios).forEach(function (id) {
    const m = full.scenarios[id];
    const s = m.stats;
    const tpg = m.telemetryPerGame || { playerKmPts: 0, playerBgPts: 0 };
    lines.push('  ' + padRight(id, 11) + padRight(fmt(s.minutes, 1), 6) +
      padRight(fmt(s.points, 1), 7) +
      padRight(fmt(tpg.playerKmPts, 1) + '/' + fmt(tpg.playerBgPts, 1), 10) +
      padRight(fmt(s.assists, 1), 7) +
      padRight(fmt(s.rebounds, 1), 7) + padRight(fmt(s.steals, 1), 6) +
      padRight(fmt(s.blocks, 1), 6) +
      padRight(fmt(s.fgm, 1) + '/' + fmt(s.fga, 1), 10) +
      padRight(fmt(s.fgPct, 1), 7) +
      padRight(fmt(s.fg3Pct, 1), 7) + padRight(fmt(s.ftPct, 1), 7) +
      padRight(fmt(s.turnovers, 1), 6) + padRight(fmt(s.fouls, 1), 6) +
      padRight(fmtSigned(s.plusMinus, 1), 7) + padRight(fmt(s.rating, 2), 7) +
      padRight(m.stats.doubleDoubles + '/' + m.stats.tripleDoubles, 8));
  });
  lines.push('');

  const deepId = full.scenarios['rookie-pg'] ? 'rookie-pg' : Object.keys(full.scenarios)[0];
  const def = deepId ? full.scenarios[deepId] : null;
  if (def) {
    lines.push('  SCENARIO DEEP DIVE (' + deepId + ')');
    lines.push('    Score distribution: mean team ' + fmt(def.avgTeamPts, 1) + ', total ' + fmt(def.totalMean, 1) +
      ' (std ' + fmt(def.teamScoreStd, 1) + '), range ' + def.teamScoreMin + '-' + def.teamScoreMax +
      ', p5-p95 ' + fmt(def.teamScoreP5, 1) + '-' + fmt(def.teamScoreP95, 1) +
      ', in 72-94: ' + fmt(def.inBandPct, 1) + '%');
    lines.push('    Quarter totals (home+away avg): Q1 ' + fmt(def.quarterTotals[0], 1) +
      ' | Q2 ' + fmt(def.quarterTotals[1], 1) + ' | Q3 ' + fmt(def.quarterTotals[2], 1) +
      ' | Q4 ' + fmt(def.quarterTotals[3], 1) +
      (def.otQuarterTotals.length
        ? ' | OT ' + fmt(def.otQuarterTotals[0], 1) + ' (' + def.otQuarterGames + ' OT games)'
        : ''));
    lines.push('    Possessions (' + def.telemetrySource + '): background ' + fmt(def.bgPossPerTeam, 1) + '/team' +
      ' (my ' + fmt(def.bgPossMy, 1) + ', opp ' + fmt(def.bgPossOpp, 1) + ')' +
      ' | key moments my ' + fmt(def.kmPossMy, 2) + ' / opp ' + fmt(def.kmPossOpp, 2) +
      ' | chain my ' + fmt(def.chainPossMy, 2));
    lines.push('    Pace: regulation ' + fmt(def.regulationPacePerTeam, 1) + '/team' +
      ' (my ' + fmt(def.regulationPaceMy, 1) + ', opp ' + fmt(def.regulationPaceOpp, 1) + ')' +
      ' | total effective ' + fmt(def.pacePerTeam, 1) + '/team (my ' + fmt(def.paceMy, 1) + ', opp ' + fmt(def.paceOpp, 1) + ')');
    lines.push('    Background efficiency: ' + fmt(def.backgroundPpp, 3) + ' pts/poss | FT trip rate ' +
      fmt(def.backgroundFtTripRatePct, 1) + '%');
    lines.push('    Fouls/match: ' + fmt(def.foulsPerTeam, 1) + ' (my ' + fmt(def.foulsMyPerMatch, 1) + ', opp ' + fmt(def.foulsOppPerMatch, 1) + ')' +
      ' | FTA/FTM (FT%): ' + fmt(def.ftaPerTeam, 1) + '/' + fmt(def.ftmPerTeam, 1) + ' (' + fmt(def.ftPct, 1) + '%)' +
      ' | Bonus trips: ' + fmt(def.bonusTripsPerTeam, 2) + ' | And-ones: ' + fmt(def.andOnesPerTeam, 2));
    lines.push('    Player personal fouls: ' + fmt(def.stats.fouls, 2) + ' | Foul-out%: ' + fmt(def.fouledOutPct, 1) + '%' +
      ' | FT-without-foul violations: ' + def.invariants.ftWithoutFoulViolations);
    const defTpg = def.telemetryPerGame || { playerKmPts: 0, playerBgPts: 0, teamFgmMy: 0 };
    lines.push('    Player points split: KM ' + fmt(defTpg.playerKmPts, 1) + ' + BG ' + fmt(defTpg.playerBgPts, 1) +
      ' = ' + fmt(def.stats.points, 1) + ' PTS' +
      ' | team FGM (my) ' + fmt(defTpg.teamFgmMy, 1) + ' vs player AST ' + fmt(def.stats.assists, 1));
    lines.push('    Interactive moments: ' + fmt(def.keyMomentsPerMatch, 2) + ' key + ' +
      fmt(def.chainMomentsPerMatch, 2) + ' chain = ' + fmt(def.totalMomentsPerMatch, 2) + '/match' +
      ' | clutch ' + fmt(def.clutchMomentsPerMatch, 2) + ' | timeout plays ' + fmt(def.timeoutPlaysPerMatch, 2) +
      ' | intentional fouls ' + fmt(def.intentionalFoulsPerMatch, 2));
    lines.push('    Timeouts offered ' + fmt(def.timeoutsPerMatch, 2) + '/match | halftimes ' + fmt(def.halfTimesPerMatch, 2) + '/match');
    lines.push('    My moments ' + fmt(def.momentsMyPerMatch, 2) + ' | opponent moments ' + fmt(def.momentsOppPerMatch, 2));
    lines.push('    Invariants: fgm>fga ' + def.invariants.fgmGtFga + ' | 2PM+3PM!=FGM ' + def.invariants.fgmSumMismatch +
      ' | FTM>FTA ' + def.invariants.ftmGtFta + ' | PTS identity!= ' + def.invariants.pointsIdentityMismatch +
      ' | PTS>team ' + def.invariants.pointsGtTeamScore +
      ' | PTS!=KM+BG ' + def.invariants.ptsReconViolations +
      ' | 3PM>3PA ' + def.invariants.made3GtAtt3 +
      ' | 3PA>FGA ' + def.invariants.att3GtFga +
      ' | AST>teamFGM ' + def.invariants.assistsGtTeamFgm);
    lines.push('    Unfinished ' + def.unfinished + ' | guard exceeded ' + def.guardExceeded);
  }

  // Bench / 0-Moment Pace Invariance Check
  const inv = full.paceInvariance;
  if (inv) {
    lines.push('');
    lines.push('  PACE INVARIANCE CHECK (Regulation possessions/team vs shared CONFIG target 74.0)');
    lines.push('  ' + padRight('Scenario', 12) + padRight('Moments', 9) + padRight('Min', 7) +
      padRight('Reg Pace/team', 15) + padRight('Eff Pace/team', 15) + padRight('Reg Delta', 11) +
      padRight('Eff 72-76', 11) + 'Status');
    inv.rows.forEach(function (r) {
      const effOk = between(r.totalEffectivePacePerTeam, 72, 76);
      const rowOk = Math.abs(r.deltaFromTarget) <= 0.5 && effOk;
      lines.push('  ' + padRight(r.scenario, 12) + padRight(fmt(r.moments, 2), 9) +
        padRight(fmt(r.minutes, 1), 7) + padRight(fmt(r.regulationPacePerTeam, 2), 15) +
        padRight(fmt(r.totalEffectivePacePerTeam, 2), 15) +
        padRight(fmtSigned(r.deltaFromTarget, 2), 11) +
        padRight(effOk ? 'YES' : 'NO', 11) + (rowOk ? 'OK' : 'CHECK'));
    });
    lines.push('  Regulation pace spread (max-min): ' + fmt(inv.spread, 2) +
      ' | Max |delta from 74.0|: ' + fmt(inv.maxAbsDelta, 2) +
      ' | Result: ' + (inv.pass ? 'PASS' : 'FAIL') +
      ' (tolerance <= 0.50 spread and <= 0.50 delta; effective pace within 72-76)');
  }

  // Summarize invariants across all scenarios
  const allInv = {
    fgmGtFga: 0, fgmSumMismatch: 0, ftmGtFta: 0,
    pointsIdentityMismatch: 0, pointsGtTeamScore: 0, ftWithoutFoulViolations: 0,
    ptsReconViolations: 0, made3GtAtt3: 0, att3GtFga: 0, assistsGtTeamFgm: 0
  };
  let allUnfinished = 0;
  let allGuard = 0;
  Object.keys(full.scenarios).forEach(function (id) {
    const m = full.scenarios[id];
    Object.keys(allInv).forEach(function (k) { allInv[k] += m.invariants[k] || 0; });
    allUnfinished += m.unfinished;
    allGuard += m.guardExceeded;
  });
  lines.push('');
  lines.push('  All-scenario totals: matches ' + full.matchesPerScenario * Object.keys(full.scenarios).length +
    ' | unfinished ' + allUnfinished + ' | guard exceeded ' + allGuard +
    ' | invariant violations: fgm>fga ' + allInv.fgmGtFga + ', 2PM+3PM!=FGM ' + allInv.fgmSumMismatch +
    ', FTM>FTA ' + allInv.ftmGtFta + ', PTS identity ' + allInv.pointsIdentityMismatch +
    ', PTS>team ' + allInv.pointsGtTeamScore + ', FT-without-foul ' + allInv.ftWithoutFoulViolations +
    ', PTS!=KM+BG ' + allInv.ptsReconViolations + ', 3PM>3PA ' + allInv.made3GtAtt3 +
    ', 3PA>FGA ' + allInv.att3GtFga + ', AST>teamFGM ' + allInv.assistsGtTeamFgm);
  return lines;
}

function formatAiSection(ai) {
  const lines = [];
  const o = ai.overall;
  lines.push('[3] AI QUICK-SIM BENCHMARK');
  lines.push('  NSB.systems.league.simulateAiMatch across ' + ai.ratingGrid.length + 'x' + ai.ratingGrid.length +
    ' rating grid (50-86), ' + ai.matchesPerPair + ' matches/pair.');
  lines.push('  Overall: team mean ' + fmt(o.teamMean, 1) + ' | total mean ' + fmt(o.totalMean, 1) +
    ' | team score std ' + fmt(o.teamScoreStd, 1) + ' | range ' + o.minTeamScore + '-' + o.maxTeamScore +
    ' | home win% ' + fmt(o.homeWinPct, 1) + '%');
  lines.push('  Equal-rating matches: home win% ' + fmt(ai.equalRating.homeWinPct, 1) + '% | home mean ' +
    fmt(ai.equalRating.homeMean, 1) + ' vs away ' + fmt(ai.equalRating.awayMean, 1));
  lines.push('');
  lines.push('  Selected rating pairs:');
  ai.selectedPairs.forEach(function (p) {
    lines.push('    ' + padRight(p.label, 18) + ': ' + fmt(p.homeMean, 1) + ' - ' + fmt(p.awayMean, 1) +
      ' (total ' + fmt(p.totalMean, 1) + ', home win ' + fmt(p.homeWinPct, 1) + '%)');
  });
  lines.push('');
  const fm = ai.fixtureMix;
  lines.push('  Matched fixture mix (' + fm.playerTeam + ' ' + fm.playerTeamRating + ' vs Div. 3 opponents, alternate venue, ' +
    fm.matches + ' matches): ' + fm.playerTeam + ' mean ' + fmt(fm.playerTeamMean, 1) +
    ' | opp mean ' + fmt(fm.opponentMean, 1) + ' | total mean ' + fmt(fm.totalMean, 1) +
    ' | team std ' + fmt(fm.teamScoreStd, 1) + ' | home win% ' + fmt(fm.homeWinPct, 1) + '%');
  if (ai.telemetry) {
    const at = ai.telemetry;
    lines.push('  Fouls & FTs (team avg/match, ' + at.matches + ' AI matches): fouls ' + fmt(at.foulsPerTeamPerGame, 1) +
      ' | FTA/FTM (FT%): ' + fmt(at.ftaPerTeamPerGame, 1) + '/' + fmt(at.ftmPerTeamPerGame, 1) + ' (' + fmt(at.ftPct, 1) + '%)' +
      ' | bonus trips ' + fmt(at.bonusTripsPerTeamPerGame, 2) + ' | and-ones ' + fmt(at.andOnesPerTeamPerGame, 2) +
      ' | FT-without-foul violations: ' + at.ftWithoutFoulViolations);
  }
  if (fm.telemetry) {
    const mt = fm.telemetry;
    lines.push('  Fixture-mix fouls & FTs (team avg/match): fouls ' + fmt(mt.foulsPerTeamPerGame, 1) +
      ' | FTA/FTM (FT%): ' + fmt(mt.ftaPerTeamPerGame, 1) + '/' + fmt(mt.ftmPerTeamPerGame, 1) + ' (' + fmt(mt.ftPct, 1) + '%)' +
      ' | bonus trips ' + fmt(mt.bonusTripsPerTeamPerGame, 2) + ' | and-ones ' + fmt(mt.andOnesPerTeamPerGame, 2) +
      ' | FT-without-foul violations: ' + mt.ftWithoutFoulViolations);
  }
  return lines;
}

function formatTargetSection(targets) {
  const lines = [];
  lines.push('[4] FROZEN TARGET SUMMARY (Stage 1.1 guardrails)');
  lines.push('  ' + padRight('Result', 7) + padRight('Metric', 52) + padRight('Value', 24) + 'Target');
  targets.forEach(function (row) {
    lines.push('  ' + padRight(row.pass ? 'PASS' : 'FAIL', 7) +
      padRight(row.label, 52) + padRight(row.value, 24) + row.target);
  });
  const passed = targets.filter(function (t) { return t.pass; }).length;
  lines.push('');
  lines.push('  Targets passing: ' + passed + '/' + targets.length);
  return lines;
}

function formatReport(results, opts) {
  const lines = [];
  lines.push('================================================================================');
  lines.push('NEW STAR BASKET - STAGE 1.5 EVENT-DRIVEN PLAYER ATTRIBUTION (' + HARNESS_VERSION + ')');
  lines.push('================================================================================');
  lines.push('Seed: ' + opts.seed + ' | profile: ' + opts.profile +
    ' | full matches/scenario: ' + opts.matches +
    ' | unit samples/side/state: ' + opts.unitSamples +
    ' | AI matches/pair: ' + opts.aiMatches);
  const relRoot = path.relative(process.cwd(), ROOT) || '.';
  lines.push('Read-only harness: VM-loaded production files in ' + relRoot + ' (no browser, no service worker).');
  lines.push('');

  if (results.unit) {
    lines.push.apply(lines, formatUnitSection(results.unit));
    lines.push('');
  }
  if (results.full) {
    lines.push.apply(lines, formatFullSection(results.full));
    lines.push('');
  }
  if (results.ai) {
    lines.push.apply(lines, formatAiSection(results.ai));
    lines.push('');
  }
  if (results.targets) {
    lines.push.apply(lines, formatTargetSection(results.targets));
    lines.push('');
  }
  lines.push('Notes:');
  lines.push('  - Synthetic moments are NOT a physics simulation; they model success by difficulty tier + skill profile.');
  lines.push('  - Regulation pace uses session.telemetry regulation possessions (Q1-Q4, excludes OT).');
  lines.push('  - "Total effective pace" counts all background possessions + resolved key/chain moments (including OT).');
  lines.push('  - Use --json for machine-readable output; use --strict to exit 1 when any target fails.');
  lines.push('================================================================================');
  return lines.join('\n');
}

// ----------------------------------------------------------------------------
// Main
// ----------------------------------------------------------------------------

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error('Error: ' + err.message);
    process.exitCode = 2;
    return;
  }

  if (opts.help) {
    printHelp();
    return;
  }

  const results = { meta: { harness: HARNESS_VERSION, seed: opts.seed, profile: opts.profile, options: opts } };

  const needUnit = opts.mode === 'all' || opts.mode === 'unit';
  const needFull = opts.mode === 'all' || opts.mode === 'full';
  const needAi = opts.mode === 'all' || opts.mode === 'ai';

  if (needUnit) {
    results.unit = runUnitBenchmark(opts.seed, opts.unitSamples);
  }

  if (needFull) {
    const scenarios = opts.scenario
      ? SCENARIOS.filter(function (s) { return s.id === opts.scenario; })
      : SCENARIOS;
    const summaries = {};
    scenarios.forEach(function (scenario) {
      summaries[scenario.id] = runFullScenario(scenario, opts);
    });
    results.full = {
      profile: opts.profile,
      matchesPerScenario: opts.matches,
      scenarios: summaries
    };
    results.full.paceInvariance = computePaceInvariance(results.full);
  }

  if (needAi) {
    results.ai = runAiBenchmark(opts.seed, opts.aiMatches);
  }

  if (opts.mode === 'all') {
    results.targets = evaluateTargets(results.unit, results.full, results.ai);
  }

  if (opts.json) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    console.log(formatReport(results, opts));
  }

  if (opts.strict) {
    const targets = results.targets || (
      results.unit && results.full && results.ai
        ? evaluateTargets(results.unit, results.full, results.ai)
        : []
    );
    const anyFail = targets.some(function (t) { return !t.pass; });
    if (anyFail) process.exitCode = 1;
  }
}

main();
