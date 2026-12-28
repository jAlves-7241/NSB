#!/usr/bin/env node
'use strict';

/**
 * ============================================================================
 * New Star Basket - Stage 1.6 Calibration & Comprehensive Sensitivity Matrix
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
 *   matrix  Stage 1.6 validation matrix: divisions/competitions, roles/positions,
 *           player agency & live controls sensitivity, career economy/progression
 *           coupling (real applyPostMatchCareer), invariants & pace invariance.
 *
 * Usage:
 *   node tools/simulate-match.js
 *   node tools/simulate-match.js matrix
 *   node tools/simulate-match.js all --with-matrix
 *   node tools/simulate-match.js full --matches=200 --profile=average
 *   node tools/simulate-match.js unit --unit-samples=50000
 *   node tools/simulate-match.js ai --ai-matches=200
 *   node tools/simulate-match.js matrix --matrix-matches=200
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
const HARNESS_VERSION = 'stage-1.6';

const LOAD_FILES = [
  'src/data/leagues.js',
  'src/data/items.js',
  'src/data/sponsors.js',
  'src/data/events.js',
  'src/core/gamestate.js',
  'src/match/matchmodel.js',
  'src/systems/leaguesystem.js',
  'src/systems/calendarsystem.js',
  'src/systems/trainingsystem.js',
  'src/systems/eventsystem.js',
  'src/systems/careersystem.js',
  'src/match/playcatalog.js',
  'src/match/playdirector.js',
  'src/match/matchengine.js'
];

const DEFAULT_SEED = 20261227;
const DEFAULT_MATCHES = 500;
const DEFAULT_UNIT_SAMPLES = 20000;
const DEFAULT_AI_MATCHES = 100;
const DEFAULT_MATRIX_MATCHES = 200;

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
    'New Star Basket - Stage 1.6 Calibration & Sensitivity Matrix Harness',
    '',
    'Usage: node tools/simulate-match.js [mode] [options]',
    '',
    'Modes:',
    '  all      Run unit + full + AI benchmarks and print the target summary (default)',
    '  unit     Possession/unit benchmark (simulateSinglePossession)',
    '  full     Full interactive match simulation with synthetic key moments',
    '  ai       AI quick-sim benchmark (NSB.systems.league.simulateAiMatch)',
    '  matrix   Stage 1.6 validation matrix + career economy/progression coupling',
    '',
    'Options:',
    '  --seed=N             Base seed (default ' + DEFAULT_SEED + ')',
    '  --matches=N          Full matches per scenario (default ' + DEFAULT_MATCHES + ')',
    '  --unit-samples=N     Possessions per side per unit state (default ' + DEFAULT_UNIT_SAMPLES + ')',
    '  --ai-matches=N       AI matches per rating pair / fixture (default ' + DEFAULT_AI_MATCHES + ')',
    '  --matrix-matches=N   Matches per matrix scenario (default ' + DEFAULT_MATRIX_MATCHES + ')',
    '  --with-matrix        Also run the matrix when mode is all',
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
    matrixMatches: DEFAULT_MATRIX_MATCHES,
    withMatrix: false,
    profile: 'average',
    scenario: null,
    json: false,
    strict: false,
    help: false
  };

  const validModes = ['all', 'unit', 'full', 'ai', 'matrix'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg === '--with-matrix') {
      opts.withMatrix = true;
    } else if (arg.indexOf('--seed=') === 0) {
      opts.seed = parseInt(arg.slice(7), 10);
    } else if (arg.indexOf('--matches=') === 0) {
      opts.matches = parseInt(arg.slice(10), 10);
    } else if (arg.indexOf('--unit-samples=') === 0) {
      opts.unitSamples = parseInt(arg.slice(15), 10);
    } else if (arg.indexOf('--ai-matches=') === 0) {
      opts.aiMatches = parseInt(arg.slice(13), 10);
    } else if (arg.indexOf('--matrix-matches=') === 0) {
      opts.matrixMatches = parseInt(arg.slice(17), 10);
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
  if (!Number.isInteger(opts.matrixMatches) || opts.matrixMatches <= 0) throw new Error('--matrix-matches must be a positive integer');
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
    difficultyCounts: { 1: 0, 2: 0, 3: 0, 4: 0 },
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

  if (st.difficultyCounts) {
    for (let tier = 1; tier <= 4; tier++) {
      acc.difficultyCounts[tier] += st.difficultyCounts[tier] || 0;
    }
  }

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
  const inBand66 = allScores.filter(function (x) { return x >= 66 && x <= 94; }).length;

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
    inBand66Pct: allScores.length ? (inBand66 / allScores.length) * 100 : 0,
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
    difficultyCounts: acc.difficultyCounts,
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
// Stage 1.6 — Comprehensive validation matrix & career economy coupling
// ----------------------------------------------------------------------------

const MATRIX_DEFAULT_MATCH_OPTS = { workRate: 'normal', posture: 'balanced', loadManagement: false };
const ECONOMY_ROUNDS = 14;
const ECONOMY_POINT_BONUS = 2;         // representative mid-contract €/unit
const ECONOMY_SPONSOR_ID = 'nrg-soda'; // mid-tier sponsor (tier 2: €45/match + €2/pt + €20 win)
const ECONOMY_TEAM_DIV1 = 'porto-galacticos'; // mid-Div. 1 club (rating 79)

// Stage 1.1 documented baseline player lines (500-match docs/stage1_baseline.md).
// Auxiliary shot/distribution totals are derived from the Stage 1.1 old-harness
// box score while keeping the documented PTS/AST/REB/FG%/3P%/FT% anchors.
const STAGE11_BASELINE_LINES = {
  'rookie-pg': {
    minutes: 22.3, points: 6.6, assists: 1.9, rebounds: 1.2, steals: 0.1, blocks: 0.1,
    fgPct: 64.3, fg3Pct: 56.9, ftPct: 71.4, turnovers: 0.2, fouls: 0.1,
    plusMinus: 0.3, rating: 6.68, drives: 0.76,
    totals: { made2: 26, made3: 10, ftm: 10, fga: 56, att3: 18, fta: 14 }
  },
  'starter-pg': {
    minutes: 29.5, points: 9.7, assists: 2.6, rebounds: 1.7, steals: 0.2, blocks: 0.2,
    fgPct: 64.3, fg3Pct: 56.6, ftPct: 73.5, turnovers: 0.4, fouls: 0.2,
    plusMinus: 1.9, rating: 6.92, drives: 1.29,
    totals: { made2: 41, made3: 12, ftm: 18, fga: 82, att3: 21, fta: 24 }
  },
  'star-pg': {
    minutes: 31.4, points: 13.7, assists: 4.3, rebounds: 2.5, steals: 0.2, blocks: 0.2,
    fgPct: 71.3, fg3Pct: 64.7, ftPct: 71.4, turnovers: 0.4, fouls: 0.2,
    plusMinus: 11.2, rating: 7.17, drives: 1.5,
    totals: { made2: 52, made3: 21, ftm: 25, fga: 102, att3: 32, fta: 35 }
  }
};

function normalCdf(z) {
  // Abramowitz & Stegun 7.1.26 approximation
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

function inBandNormalPct(meanScore, stdScore, minScore, maxScore) {
  if (!(stdScore > 0)) return 0;
  const lo = typeof minScore === 'number' ? minScore : 72;
  const hi = typeof maxScore === 'number' ? maxScore : 94;
  return (normalCdf((hi - meanScore) / stdScore) - normalCdf((lo - meanScore) / stdScore)) * 100;
}

function applyUniformBoostToOvr(NSB, state, targetOvr) {
  const pos = NSB.data.POSITIONS.find(function (p) { return p.id === state.player.position; }) || NSB.data.POSITIONS[0];
  let bestBoost = 0;
  let bestDiff = Infinity;
  for (let b = 0; b <= 99; b++) {
    Object.keys(state.player.skills).forEach(function (k) {
      state.player.skills[k] = clamp((pos.baseSkills[k] || 1) + b, 1, 99);
    });
    const ovr = NSB.core.getPlayerOvr(state);
    const diff = Math.abs(ovr - targetOvr);
    if (diff < bestDiff) { bestDiff = diff; bestBoost = b; }
    if (diff === 0) break;
  }
  Object.keys(state.player.skills).forEach(function (k) {
    state.player.skills[k] = clamp((pos.baseSkills[k] || 1) + bestBoost, 1, 99);
  });
  return NSB.core.getPlayerOvr(state);
}

function buildMatrixState(NSB, cfg) {
  cfg = cfg || {};
  const position = cfg.position || 'PG';
  const divId = cfg.divisionId || 3;
  const div = NSB.data.getDivision(divId);
  const teamId = cfg.teamId || div.teams[0].id;

  const st = NSB.core.createCareerState({
    name: 'Matrix ' + (cfg.label || position),
    position: position,
    teamId: 'bairro-alto',
    number: 7,
    skin: '#E8B892',
    hair: '#2C1B18',
    band: '#F26419'
  });

  st.player.divisionId = div.id;
  st.player.teamId = teamId;
  st.player.wage = div.baseWage;
  st.player.contract = { seasonsLeft: 1, winBonus: div.winBonus, pointBonus: cfg.pointBonus || 0 };
  NSB.systems.league.initSeason(st, div.id);

  if (typeof cfg.targetOvr === 'number') {
    applyUniformBoostToOvr(NSB, st, cfg.targetOvr);
  } else if (cfg.skillBoost) {
    Object.keys(st.player.skills).forEach(function (k) {
      st.player.skills[k] = clamp(st.player.skills[k] + cfg.skillBoost, 1, 99);
    });
  }

  if (cfg.relations) {
    Object.keys(cfg.relations).forEach(function (k) {
      st.player.relations[k] = clamp(cfg.relations[k], 0, 100);
    });
  }
  if (cfg.recentForm) {
    st.player.recentForm = cfg.recentForm.map(function (row) { return Object.assign({}, row); });
  }
  if (typeof cfg.startEnergy === 'number') st.player.energy = cfg.startEnergy;
  if (typeof cfg.fatigueLoad === 'number') st.player.fatigueLoad = cfg.fatigueLoad;
  return st;
}

function divisionOpponentIds(NSB, divisionId, teamId) {
  const div = NSB.data.getDivision(divisionId);
  return div.teams.filter(function (t) { return t.id !== teamId; }).map(function (t) { return t.id; });
}

function intlOpponentIds(NSB) {
  return NSB.data.INTERNATIONAL_OPPONENTS.map(function (t) { return t.id; });
}

function resolveMatrixFixtureSpec(NSB, state, scenario) {
  const spec = typeof scenario.fixtureSpec === 'function'
    ? scenario.fixtureSpec(NSB, state)
    : (scenario.fixtureSpec || { competition: 'league' });
  const comp = spec.competition || 'league';
  let opponents = spec.opponents;
  if (!opponents) {
    if (comp === 'intl') opponents = intlOpponentIds(NSB);
    else opponents = divisionOpponentIds(NSB, state.player.divisionId, state.player.teamId);
  }
  return {
    competition: comp,
    opponents: opponents,
    stageIndex: spec.stageIndex,
    label: spec.label
  };
}

/**
 * Balanced home/away fixture cycle: every opponent once at home and once away
 * before repeating (keeps home-win and fixture-mix samples balanced).
 */
function buildMatrixFixture(NSB, state, spec, matchIndex) {
  const comp = spec.competition || 'league';
  const playerTeamId = comp === 'intl' ? NSB.data.NATIONAL_TEAM.id : state.player.teamId;
  const opps = spec.opponents;
  const cycle = opps.length * 2;
  const slot = matchIndex % cycle;
  const oppId = opps[slot % opps.length];
  const isHome = slot < opps.length;
  const fixture = {
    competition: comp,
    label: spec.label || (comp === 'cup' ? 'Cup fixture' : (comp === 'intl' ? 'International fixture' : 'Matrix fixture')),
    roundIndex: 0,
    matchIndex: 0,
    homeId: isHome ? playerTeamId : oppId,
    awayId: isHome ? oppId : playerTeamId,
    isHome: isHome,
    opponentId: oppId
  };
  if (comp === 'cup') fixture.stageIndex = typeof spec.stageIndex === 'number' ? spec.stageIndex : 1;
  return fixture;
}

function runMatrixScenario(scenario, opts) {
  const matches = opts.matrixMatches || DEFAULT_MATRIX_MATCHES;
  const engine = createEngine(deriveSeed(opts.seed, 'matrix:' + scenario.id));
  const NSB = engine.NSB;
  const rng = engine.rng;
  const acc = createFullAccumulator(scenario);
  const matchOpts = scenario.matchOpts || MATRIX_DEFAULT_MATCH_OPTS;
  const profileName = scenario.profile || 'average';

  const extras = {
    energySubs: 0,
    matchesWithEnergySub: 0,
    firstEnergySubMinuteSum: 0,
    subReasons: {},
    loadMgmtActiveMatches: 0,
    targetMinutesSum: 0
  };
  let firstStartEnergy = null;

  for (let m = 0; m < matches; m++) {
    const state = scenario.buildState(NSB, m);
    if (firstStartEnergy === null) firstStartEnergy = state.player.energy;
    const spec = resolveMatrixFixtureSpec(NSB, state, scenario);
    const fixture = buildMatrixFixture(NSB, state, spec, m);
    const session = NSB.match.createMatchSession(state, fixture, matchOpts);

    if (scenario.expectRole && session.role.id !== scenario.expectRole) {
      throw new Error('Matrix scenario ' + scenario.id + ': expected role ' + scenario.expectRole +
        ' but got ' + session.role.id);
    }
    if (scenario.expectLoadMgmt === true && !session.loadManagement) {
      throw new Error('Matrix scenario ' + scenario.id + ': load management was expected to be active');
    }

    if (!acc.meta) {
      acc.meta = {
        position: scenario.position || state.player.position,
        ovr: NSB.core.getPlayerOvr(state),
        teamShort: session.playerTeam.short,
        teamRating: session.playerTeam.rating,
        oppShort: session.oppTeam.short,
        oppRating: session.oppTeam.rating,
        roleId: session.role.id,
        roleLabel: session.role.label,
        roleBaseTargetMinutes: session.role.targetMinutes,
        competition: fixture.competition,
        startEnergy: state.player.energy
      };
    }

    const track = newMatchTrack();
    instrumentSession(session, track);

    const origSubOut = session.subOut;
    let matchEnergySubs = 0;
    let firstEnergyMin = null;
    session.subOut = function (reason, cooldown) {
      if (!this.onCourt) return origSubOut.call(this, reason, cooldown);
      const txt = String(reason || '');
      let kind = 'other';
      if (txt.indexOf('Energia crítica') !== -1) kind = 'energy';
      else if (txt.indexOf('Rotação programada') !== -1) kind = 'rotation';
      else if (txt.indexOf('Problemas de faltas') !== -1) kind = 'foul_trouble';
      else if (txt.indexOf('Jogo decidido') !== -1) kind = 'blowout';
      else if (txt.indexOf('Sequência difícil') !== -1) kind = 'cold';
      extras.subReasons[kind] = (extras.subReasons[kind] || 0) + 1;
      if (kind === 'energy') {
        matchEnergySubs++;
        if (firstEnergyMin === null) firstEnergyMin = session.elapsedMinutes;
      }
      return origSubOut.call(this, reason, cooldown);
    };

    const loopInfo = runMatchLoop(session, profileName, rng, track, NSB.match.model);
    const final = session.buildFinalResult();
    accumulateMatch(acc, session, final, track, loopInfo);

    if (matchEnergySubs > 0) {
      extras.energySubs += matchEnergySubs;
      extras.matchesWithEnergySub++;
      extras.firstEnergySubMinuteSum += firstEnergyMin || 0;
    }
    if (session.loadManagement) extras.loadMgmtActiveMatches++;
    extras.targetMinutesSum += session.targetMinutes || 0;
  }

  const summary = summarizeFull(acc);
  summary.scenarioId = scenario.id;
  summary.startEnergy = firstStartEnergy;
  summary.extras = {
    energySubs: extras.energySubs,
    energySubMatchesPct: matches ? (extras.matchesWithEnergySub / matches) * 100 : 0,
    avgFirstEnergySubMinute: extras.matchesWithEnergySub
      ? extras.firstEnergySubMinuteSum / extras.matchesWithEnergySub
      : null,
    subReasons: extras.subReasons,
    loadMgmtActivePct: matches ? (extras.loadMgmtActiveMatches / matches) * 100 : 0
  };
  return summary;
}

function matrixBaseScenario(id) {
  if (id === 'starter-pg') {
    return { id: 'starter-pg', position: 'PG', cfg: { position: 'PG', divisionId: 3, teamId: 'bairro-alto', skillBoost: 3 }, expectRole: 'starter' };
  }
  if (id === 'star-pg') {
    return { id: 'star-pg', position: 'PG', cfg: { position: 'PG', divisionId: 3, teamId: 'bairro-alto', skillBoost: 38 }, expectRole: 'star' };
  }
  return { id: 'rookie-pg', position: 'PG', cfg: { position: 'PG', divisionId: 3, teamId: 'bairro-alto', skillBoost: 0 }, expectRole: 'sixth_man' };
}

function makeMatrixScenario(base) {
  return {
    id: base.id,
    label: base.label || base.id,
    position: base.position || 'PG',
    buildState: base.buildState || function (NSB) { return buildMatrixState(NSB, base.cfg); },
    fixtureSpec: base.fixtureSpec || { competition: 'league' },
    matchOpts: base.matchOpts || MATRIX_DEFAULT_MATCH_OPTS,
    profile: base.profile || 'average',
    expectRole: base.expectRole,
    expectLoadMgmt: base.expectLoadMgmt
  };
}

function runMatrixDivisions(opts) {
  const defs = [
    { id: 'div3', label: 'Div. 3 (BAL 52)', divisionId: 3, teamId: 'bairro-alto', cfg: { position: 'PG', divisionId: 3, teamId: 'bairro-alto', skillBoost: 0 }, hint: [76, 78.5] },
    { id: 'div2', label: 'Div. 2 (mid club 65)', divisionId: 2, teamId: 'aveiro-rockets', cfg: { position: 'PG', divisionId: 2, teamId: 'aveiro-rockets', targetOvr: 64 }, hint: [78, 81] },
    { id: 'div1', label: 'Div. 1 (mid club 79)', divisionId: 1, teamId: 'porto-galacticos', cfg: { position: 'PG', divisionId: 1, teamId: 'porto-galacticos', targetOvr: 78 }, hint: [80, 83.5] },
    { id: 'cup', label: 'Cup (Div2 65 vs Div1 81)', divisionId: 2, teamId: 'aveiro-rockets', cfg: { position: 'PG', divisionId: 2, teamId: 'aveiro-rockets', targetOvr: 64 }, fixtureSpec: { competition: 'cup', opponents: ['dragoes-bc'], stageIndex: 1, label: 'Cup semi-final' } },
    { id: 'intl', label: 'International (POR 80)', divisionId: 3, teamId: 'bairro-alto', cfg: { position: 'PG', divisionId: 3, teamId: 'bairro-alto', targetOvr: 84 }, fixtureSpec: { competition: 'intl', label: 'International fixture' } }
  ];
  return defs.map(function (d) {
    const summary = runMatrixScenario(makeMatrixScenario({
      id: 'division:' + d.id,
      position: 'PG',
      buildState: function (NSB) { return buildMatrixState(NSB, d.cfg); },
      fixtureSpec: d.fixtureSpec || { competition: 'league' }
    }), opts);
    return {
      id: d.id,
      label: d.label,
      hint: d.hint || null,
      divisionId: d.divisionId,
      summary: summary
    };
  });
}

function runMatrixRoles(opts) {
  const positions = ['PG', 'SF', 'C'];
  const franchiseForm = [];
  for (let i = 0; i < 5; i++) {
    franchiseForm.push({ rating: 9.0, efficiency: 0.75, points: 25, assists: 5, minutes: 34, plusMinus: 12 });
  }
  const roleDefs = [
    {
      roleId: 'deep_bench',
      label: 'deep_bench',
      makeCfg: function (pos) { return { position: pos, divisionId: 3, teamId: 'bairro-alto', skillBoost: -25 }; }
    },
    {
      roleId: 'sixth_man',
      label: 'sixth_man',
      makeCfg: function (pos) { return { position: pos, divisionId: 3, teamId: 'bairro-alto', targetOvr: 51 }; }
    },
    {
      roleId: 'starter',
      label: 'starter',
      makeCfg: function (pos) { return { position: pos, divisionId: 3, teamId: 'bairro-alto', targetOvr: 54 }; }
    },
    {
      roleId: 'star',
      label: 'star',
      makeCfg: function (pos) { return { position: pos, divisionId: 3, teamId: 'bairro-alto', targetOvr: 76 }; }
    },
    {
      roleId: 'franchise',
      label: 'franchise (Div. 1)',
      makeCfg: function (pos) {
        return {
          position: pos, divisionId: 1, teamId: 'atlantico-sc', targetOvr: 84,
          relations: { coach: 85, team: 60, fans: 70 },
          recentForm: franchiseForm
        };
      }
    }
  ];

  const rows = [];
  positions.forEach(function (pos) {
    roleDefs.forEach(function (rd) {
      const cfg = rd.makeCfg(pos);
      const id = 'role:' + rd.roleId + ':' + pos;
      const summary = runMatrixScenario(makeMatrixScenario({
        id: id,
        label: rd.roleId + ' ' + pos,
        position: pos,
        cfg: cfg,
        expectRole: rd.roleId
      }), opts);
      rows.push({
        roleId: rd.roleId,
        roleLabel: rd.label,
        position: pos,
        summary: summary
      });
    });
  });
  return rows;
}

function runMatrixSensitivity(opts) {
  const bases = [matrixBaseScenario('starter-pg'), matrixBaseScenario('star-pg')];
  const out = { profile: [], posture: [], workRate: [], energy: [], loadManagement: [] };

  bases.forEach(function (base) {
    ['poor', 'average', 'elite'].forEach(function (prof) {
      const summary = runMatrixScenario(makeMatrixScenario({
        id: 'sens:profile:' + base.id + ':' + prof,
        position: base.position,
        cfg: base.cfg,
        expectRole: base.expectRole,
        profile: prof
      }), opts);
      out.profile.push({ base: base.id, value: prof, summary: summary });
    });

    ['collective', 'balanced', 'star'].forEach(function (posture) {
      const summary = runMatrixScenario(makeMatrixScenario({
        id: 'sens:posture:' + base.id + ':' + posture,
        position: base.position,
        cfg: base.cfg,
        expectRole: base.expectRole,
        matchOpts: { workRate: 'normal', posture: posture, loadManagement: false }
      }), opts);
      out.posture.push({ base: base.id, value: posture, summary: summary });
    });

    ['easy', 'normal', 'hard'].forEach(function (wr) {
      const summary = runMatrixScenario(makeMatrixScenario({
        id: 'sens:workrate:' + base.id + ':' + wr,
        position: base.position,
        cfg: base.cfg,
        expectRole: base.expectRole,
        matchOpts: { workRate: wr, posture: 'balanced', loadManagement: false }
      }), opts);
      out.workRate.push({ base: base.id, value: wr, summary: summary });
    });

    [25, 65, 95].forEach(function (energy) {
      const cfg = Object.assign({}, base.cfg, { startEnergy: energy });
      const summary = runMatrixScenario(makeMatrixScenario({
        id: 'sens:energy:' + base.id + ':' + energy,
        position: base.position,
        cfg: cfg,
        expectRole: base.expectRole
      }), opts);
      out.energy.push({ base: base.id, value: energy, summary: summary });
    });
  });

  // Load management on a star: use the weakest Div. 3 opponent so the fixture
  // is load-management eligible (importance level 1), then compare off vs on.
  const starBase = matrixBaseScenario('star-pg');
  [false, true].forEach(function (lm) {
    const summary = runMatrixScenario(makeMatrixScenario({
      id: 'sens:loadmgmt:star-pg:' + (lm ? 'on' : 'off'),
      position: starBase.position,
      cfg: starBase.cfg,
      expectRole: starBase.expectRole,
      expectLoadMgmt: lm ? true : undefined,
      fixtureSpec: { competition: 'league', opponents: ['madeira-waves'], label: 'Load management fixture' },
      matchOpts: { workRate: 'normal', posture: 'balanced', loadManagement: lm }
    }), opts);
    out.loadManagement.push({ base: 'star-pg', value: lm, summary: summary });
  });

  return out;
}

function distributeIntegerTotal(total, n, offset) {
  const arr = new Array(n);
  const base = Math.floor(total / n);
  const rem = total - base * n;
  for (let i = 0; i < n; i++) {
    arr[i] = base + (((i + (offset || 0)) % n) < rem ? 1 : 0);
  }
  return arr;
}

function baselineStatSequence(line, n) {
  const mk = function (avg) { return distributeIntegerTotal(Math.round(avg * n), n, 1); };
  const made2 = distributeIntegerTotal(line.totals.made2, n, 0);
  const made3 = distributeIntegerTotal(line.totals.made3, n, 3);
  const ftm = distributeIntegerTotal(line.totals.ftm, n, 5);
  const assists = mk(line.assists);
  const rebounds = mk(line.rebounds);
  const steals = mk(line.steals);
  const blocks = mk(line.blocks);
  const drives = mk(line.drives);
  const turnovers = mk(line.turnovers);
  const fouls = mk(line.fouls);
  const minutes = mk(line.minutes);
  const fga = mk(line.totals.fga);
  const att3 = mk(line.totals.att3);
  const fta = mk(line.totals.fta);
  const seq = [];
  for (let i = 0; i < n; i++) {
    const m2 = made2[i];
    const m3 = made3[i];
    const fgm = m2 + m3;
    const fgaI = Math.max(fgm, fga[i]);
    const att3I = Math.min(fgaI, att3[i]);
    const ftaI = Math.max(ftm[i], fta[i]);
    seq.push({
      minutes: minutes[i],
      points: 2 * m2 + 3 * m3 + ftm[i],
      fgm: fgm,
      fga: fgaI,
      made2: m2,
      made3: m3,
      att3: att3I,
      ftm: ftm[i],
      fta: ftaI,
      assists: assists[i],
      rebounds: rebounds[i],
      steals: steals[i],
      blocks: blocks[i],
      drives: drives[i],
      turnovers: turnovers[i],
      fouls: fouls[i],
      plusMinus: Math.round(line.plusMinus),
      rating: line.rating
    });
  }
  return seq;
}

function countDoubleDouble(st) {
  let count = 0;
  if ((st.points || 0) >= 10) count++;
  if ((st.assists || 0) >= 10) count++;
  if ((st.rebounds || 0) >= 10) count++;
  if ((st.steals || 0) >= 10) count++;
  return count;
}

function simulateEconomySeason(opts, divisionId, teamId, scenarioId, mode, refSeason) {
  const scenarioDef = matrixBaseScenario(scenarioId);
  const seedLabel = 'matrix-economy:' + mode + ':' + divisionId + ':' + scenarioId;
  const engine = createEngine(deriveSeed(opts.seed, seedLabel));
  const NSB = engine.NSB;
  const rng = engine.rng;
  const state = buildMatrixState(NSB, Object.assign({}, scenarioDef.cfg, {
    divisionId: divisionId,
    teamId: teamId,
    label: scenarioId
  }));
  state.player.sponsor = { id: ECONOMY_SPONSOR_ID, gamesLeft: 99 };
  state.player.contract.pointBonus = ECONOMY_POINT_BONUS;

  const training = NSB.systems.training;
  const origAddXp = training.addSkillXp;
  const origDecay = training.applySkillDecayCheck;
  const origQueueSpecial = NSB.systems.league.maybeQueueSpecialMatch;
  const xpMetrics = {
    xpBySkill: { shooting2: 0, shooting3: 0, passing: 0, dribbling: 0, defense: 0, speed: 0 },
    totalXp: 0,
    levelUps: 0,
    decays: 0
  };
  training.addSkillXp = function (st, skillKey, xpAmount) {
    xpMetrics.totalXp += xpAmount;
    xpMetrics.xpBySkill[skillKey] = (xpMetrics.xpBySkill[skillKey] || 0) + xpAmount;
    const ups = origAddXp.call(this, st, skillKey, xpAmount);
    if (ups > 0) xpMetrics.levelUps += ups;
    return ups;
  };
  training.applySkillDecayCheck = function (st) {
    const dec = origDecay.call(this, st);
    if (Array.isArray(dec)) xpMetrics.decays += dec.length;
    return dec;
  };
  // Economy check measures the 14-round league season only: disable Cup/Intl
  // scheduling so the calendar stays a pure 14-round league cadence.
  NSB.systems.league.maybeQueueSpecialMatch = function () { return undefined; };

  const baselineLine = STAGE11_BASELINE_LINES[scenarioId];
  const baselineSeq = mode === 'baseline'
    ? baselineStatSequence(baselineLine, ECONOMY_ROUNDS)
    : null;
  const invAcc = mode === 'real' ? createFullAccumulator({ id: scenarioId }) : null;

  const agg = {
    games: 0,
    played: 0,
    dnp: 0,
    wins: 0,
    baseWageSum: 0,
    winBonusSum: 0,
    pointBonusSum: 0,
    sponsorPaySum: 0,
    staffFeeSum: 0,
    netCashSum: 0,
    coachDelta: 0,
    teamDelta: 0,
    fansDelta: 0,
    personalDelta: 0,
    doubleDoubles: 0,
    tripleDoubles: 0,
    mvps: 0,
    pointsSum: 0,
    assistsSum: 0,
    reboundsSum: 0,
    minutesSum: 0,
    ratingSum: 0,
    plusMinusSum: 0,
    startEnergySum: 0,
    endEnergySum: 0,
    matches: [],
    roleId: null,
    roleLabel: null,
    ovr: NSB.core.getPlayerOvr(state),
    teamRating: NSB.data.getTeamById(teamId).rating
  };

  let firstSessionRole = null;
  try {
    for (let round = 0; round < ECONOMY_ROUNDS; round++) {
      state.season.pendingSpecialMatch = null;
      const fixture = NSB.systems.league.getPlayerNextFixture(state);
      if (!fixture) break;

      let finalResult;
      let track = null;
      let loopInfo = null;
      let sessionRef = null;
      let matchStartEnergy = null;

      if (mode === 'baseline') {
        const ref = refSeason.matches[round];
        matchStartEnergy = typeof ref.startEnergy === 'number' ? ref.startEnergy : null;
        const st = ref.didNotPlay
          ? {
            minutes: 0, points: 0, fgm: 0, fga: 0, made2: 0, made3: 0, att3: 0,
            ftm: 0, fta: 0, assists: 0, rebounds: 0, steals: 0, blocks: 0,
            drives: 0, turnovers: 0, fouls: 0, plusMinus: 0, rating: 6.0
          }
          : baselineSeq[round];
        const ddCount = ref.didNotPlay ? 0 : countDoubleDouble(st);
        finalResult = {
          fixture: fixture,
          competition: 'league',
          workRate: 'normal',
          posture: 'balanced',
          loadManagement: false,
          role: ref.role,
          importance: null,
          didNotPlay: Boolean(ref.didNotPlay),
          fouledOut: false,
          wentToOvertime: ref.wentToOvertime,
          quarterScores: ref.quarterScores,
          homeScore: ref.homeScore,
          awayScore: ref.awayScore,
          playerScore: ref.playerScore,
          oppScore: ref.oppScore,
          won: ref.won,
          rating: st.rating,
          efficiency: 0.55,
          doubleDouble: ddCount >= 2,
          tripleDouble: ddCount >= 3,
          endEnergy: ref.endEnergy,
          stats: st
        };
      } else {
        const session = NSB.match.createMatchSession(state, fixture, MATRIX_DEFAULT_MATCH_OPTS);
        sessionRef = session;
        matchStartEnergy = session.startEnergy;
        if (!firstSessionRole) firstSessionRole = { id: session.role.id, label: session.role.label };
        track = newMatchTrack();
        instrumentSession(session, track);
        loopInfo = runMatchLoop(session, 'average', rng, track, NSB.match.model);
        finalResult = session.buildFinalResult();
      }

      if (mode === 'real') {
        accumulateMatch(invAcc, sessionRef, finalResult, track, loopInfo);
      }

      const summary = NSB.systems.career.applyPostMatchCareer(state, finalResult);
      const st = finalResult.stats;
      const fin = summary.finance;
      const del = summary.deltas;

      agg.games++;
      if (summary.didNotPlay) agg.dnp++; else agg.played++;
      if (summary.won) agg.wins++;
      agg.baseWageSum += fin.baseWage;
      agg.winBonusSum += fin.winBonus;
      agg.pointBonusSum += fin.pointBonus;
      agg.sponsorPaySum += fin.sponsorPay;
      agg.staffFeeSum += fin.staffFee;
      agg.netCashSum += fin.total;
      agg.coachDelta += del.coach;
      agg.teamDelta += del.team;
      agg.fansDelta += del.fans;
      agg.personalDelta += del.personal;
      if (summary.doubleDouble) agg.doubleDoubles++;
      if (summary.tripleDouble) agg.tripleDoubles++;
      if (summary.mvp) agg.mvps++;
      agg.pointsSum += st.points || 0;
      agg.assistsSum += st.assists || 0;
      agg.reboundsSum += st.rebounds || 0;
      agg.minutesSum += st.minutes || 0;
      agg.ratingSum += finalResult.rating || 0;
      agg.plusMinusSum += st.plusMinus || 0;
      if (typeof matchStartEnergy === 'number') agg.startEnergySum += matchStartEnergy;
      agg.endEnergySum += finalResult.endEnergy || 0;

      agg.matches.push({
        startEnergy: matchStartEnergy,
        won: finalResult.won,
        homeScore: finalResult.homeScore,
        awayScore: finalResult.awayScore,
        playerScore: finalResult.playerScore,
        oppScore: finalResult.oppScore,
        quarterScores: finalResult.quarterScores,
        wentToOvertime: finalResult.wentToOvertime,
        endEnergy: finalResult.endEnergy,
        role: sessionRef ? sessionRef.role : finalResult.role,
        didNotPlay: summary.didNotPlay,
        mvp: summary.mvp,
        doubleDouble: summary.doubleDouble,
        tripleDouble: summary.tripleDouble
      });
    }
  } finally {
    training.addSkillXp = origAddXp;
    training.applySkillDecayCheck = origDecay;
    NSB.systems.league.maybeQueueSpecialMatch = origQueueSpecial;
  }

  const games = agg.games || 1;
  const played = agg.played || 1;
  const totalXp = xpMetrics.totalXp;
  const xpBySkillPerMatch = {};
  Object.keys(xpMetrics.xpBySkill).forEach(function (k) {
    xpBySkillPerMatch[k] = xpMetrics.xpBySkill[k] / games;
  });

  // Aggregate per-match invariants for the real season (same instrumented pipeline).
  let realInvariants = null;
  if (invAcc) {
    const invSummary = summarizeFull(invAcc);
    realInvariants = mergeInvariantTotals(invSummary);
  }

  const roleSeq = [];
  agg.matches.forEach(function (m) {
    const rid = m.role ? m.role.id : null;
    if (rid && roleSeq[roleSeq.length - 1] !== rid) roleSeq.push(rid);
  });

  return {
    divisionId: divisionId,
    teamId: teamId,
    teamShort: NSB.data.getTeamById(teamId).short,
    scenarioId: scenarioId,
    mode: mode,
    roleId: firstSessionRole ? firstSessionRole.id : (agg.matches[0] && agg.matches[0].role ? agg.matches[0].role.id : null),
    roleLabel: firstSessionRole ? firstSessionRole.label : (agg.matches[0] && agg.matches[0].role ? agg.matches[0].role.label : null),
    rolePath: roleSeq.join(' > '),
    avgStartEnergyPerMatch: agg.startEnergySum / games,
    avgEndEnergyPerMatch: agg.endEnergySum / games,
    games: agg.games,
    played: agg.played,
    dnp: agg.dnp,
    wins: agg.wins,
    ovr: agg.ovr,
    teamRating: agg.teamRating,
    avgPointsPerGame: agg.pointsSum / games,
    avgAssistsPerGame: agg.assistsSum / games,
    avgReboundsPerGame: agg.reboundsSum / games,
    avgMinutesPerGame: agg.minutesSum / played,
    avgRatingPerGame: agg.ratingSum / played,
    avgPlusMinusPerGame: agg.plusMinusSum / played,
    avgCashPerMatch: agg.netCashSum / games,
    avgBaseWagePerMatch: agg.baseWageSum / games,
    avgWinBonusPerMatch: agg.winBonusSum / games,
    avgPointBonusPerMatch: agg.pointBonusSum / games,
    avgSponsorPayPerMatch: agg.sponsorPaySum / games,
    avgStaffFeePerMatch: agg.staffFeeSum / games,
    coachDeltaTotal: agg.coachDelta,
    teamDeltaTotal: agg.teamDelta,
    fansDeltaTotal: agg.fansDelta,
    personalDeltaTotal: agg.personalDelta,
    coachDeltaPerMatch: agg.coachDelta / games,
    teamDeltaPerMatch: agg.teamDelta / games,
    fansDeltaPerMatch: agg.fansDelta / games,
    doubleDoublePct: agg.played ? (agg.doubleDoubles / agg.played) * 100 : 0,
    tripleDoublePct: agg.played ? (agg.tripleDoubles / agg.played) * 100 : 0,
    mvpPct: agg.played ? (agg.mvps / agg.played) * 100 : 0,
    doubleDoubles: agg.doubleDoubles,
    tripleDoubles: agg.tripleDoubles,
    mvps: agg.mvps,
    totalXp: totalXp,
    avgXpPerMatch: totalXp / games,
    skillUps: xpMetrics.levelUps,
    decays: xpMetrics.decays,
    xpBySkillTotal: xpMetrics.xpBySkill,
    xpBySkillPerMatch: xpBySkillPerMatch,
    invariants: realInvariants,
    matches: agg.matches
  };
}

function runEconomyChecks(opts) {
  const divisions = [
    { divisionId: 3, teamId: 'bairro-alto' },
    { divisionId: 1, teamId: ECONOMY_TEAM_DIV1 }
  ];
  const scenarioIds = ['rookie-pg', 'starter-pg', 'star-pg'];
  const seasons = [];
  const baselineSeasons = [];

  divisions.forEach(function (d) {
    scenarioIds.forEach(function (sid) {
      const real = simulateEconomySeason(opts, d.divisionId, d.teamId, sid, 'real', null);
      const base = simulateEconomySeason(opts, d.divisionId, d.teamId, sid, 'baseline', real);
      seasons.push(real);
      baselineSeasons.push(base);
    });
  });

  return {
    baselineLines: STAGE11_BASELINE_LINES,
    conditions: {
      rounds: ECONOMY_ROUNDS,
      pointBonus: ECONOMY_POINT_BONUS,
      sponsorId: ECONOMY_SPONSOR_ID
    },
    seasons: seasons,
    baselineSeasons: baselineSeasons
  };
}

function mergeInvariantTotals(res) {
  if (!res || !res.invariants) return null;
  const inv = res.invariants;
  return {
    unfinished: res.unfinished,
    guardExceeded: res.guardExceeded,
    fgmGtFga: inv.fgmGtFga,
    fgmSumMismatch: inv.fgmSumMismatch,
    ftmGtFta: inv.ftmGtFta,
    pointsIdentityMismatch: inv.pointsIdentityMismatch,
    pointsGtTeamScore: inv.pointsGtTeamScore,
    ftWithoutFoulViolations: inv.ftWithoutFoulViolations,
    ptsReconViolations: inv.ptsReconViolations,
    made3GtAtt3: inv.made3GtAtt3,
    att3GtFga: inv.att3GtFga,
    assistsGtTeamFgm: inv.assistsGtTeamFgm
  };
}

function addInvariants(target, src) {
  Object.keys(target).forEach(function (k) {
    target[k] += (src && src[k]) || 0;
  });
}

function allMatrixSummaries(matrix) {
  const list = [];
  matrix.divisions.forEach(function (r) { list.push(r.summary); });
  matrix.roles.forEach(function (r) { list.push(r.summary); });
  Object.keys(matrix.sensitivity).forEach(function (group) {
    matrix.sensitivity[group].forEach(function (r) { list.push(r.summary); });
  });
  return list;
}

function buildMatrixChecks(matrix) {
  const checks = [];
  const add = function (id, label, pass, detail) {
    checks.push({ id: id, label: label, pass: Boolean(pass), detail: detail || '' });
  };
  const sens = matrix.sensitivity;
  const pick = function (group, base, value) {
    return sens[group].find(function (r) { return r.base === base && r.value === value; });
  };

  // Division ordering & hints
  const divById = {};
  matrix.divisions.forEach(function (d) { divById[d.id] = d.summary; });
  if (divById.div3 && divById.div2 && divById.div1) {
    const m3 = divById.div3.avgTeamPts;
    const m2 = divById.div2.avgTeamPts;
    const m1 = divById.div1.avgTeamPts;
    add('division_scaling', 'Division team means scale Div. 3 < Div. 2 < Div. 1',
      m3 < m2 && m2 < m1,
      fmt(m3, 1) + ' < ' + fmt(m2, 1) + ' < ' + fmt(m1, 1));
    const hintPass =
      between(m3, 76, 78.5) && between(m2, 78, 81.5) && between(m1, 80, 84);
    add('division_hints', 'Division team means near target bands (D3 76-78.5 / D2 78-81.5 / D1 80-84)',
      hintPass,
      fmt(m3, 1) + ' / ' + fmt(m2, 1) + ' / ' + fmt(m1, 1));
  }

  // Role ordering per position: bench < sixth_man < starter < star; franchise >= star (soft)
  const posList = ['PG', 'SF', 'C'];
  const roleOrder = ['deep_bench', 'sixth_man', 'starter', 'star', 'franchise'];
  const getRole = function (roleId, pos) {
    const row = matrix.roles.find(function (r) { return r.roleId === roleId && r.position === pos; });
    return row ? row.summary : null;
  };
  let minOrderOk = true;
  let ptsOrderOk = true;
  let posIdentityOk = true;
  const roleDetails = [];
  posList.forEach(function (pos) {
    const minutes = roleOrder.map(function (rid) { return getRole(rid, pos).stats.minutes; });
    const pts = roleOrder.map(function (rid) { return getRole(rid, pos).stats.points; });
    for (let i = 1; i < 4; i++) {
      if (!(minutes[i] > minutes[i - 1])) minOrderOk = false;
      if (!(pts[i] > pts[i - 1])) ptsOrderOk = false;
    }
    // Franchise is measured on a Div. 1 club (tougher opponents, blowout rest)
    if (!(minutes[4] > minutes[2])) minOrderOk = false;
    roleDetails.push(pos + ' min ' + minutes.map(function (v) { return fmt(v, 1); }).join('<'));
  });
  add('role_minutes', 'Role minutes: deep_bench < sixth_man < starter < star; franchise heavy (>= starter)', minOrderOk, roleDetails.join(' | '));
  add('role_points', 'Role scoring increases through star (deep_bench < sixth_man < starter < star)', ptsOrderOk, '');

  // Position identity: PG assists > C assists; C rebounds > PG rebounds; C blocks > PG blocks
  const pgStar = getRole('starter', 'PG');
  const sfStar = getRole('starter', 'SF');
  const cStar = getRole('starter', 'C');
  if (pgStar && sfStar && cStar) {
    posIdentityOk = pgStar.stats.assists > cStar.stats.assists &&
      cStar.stats.rebounds > pgStar.stats.rebounds &&
      cStar.stats.blocks >= pgStar.stats.blocks;
    add('position_identity', 'Position identity (PG AST > C AST; C REB/BLK > PG)',
      posIdentityOk,
      'AST PG ' + fmt(pgStar.stats.assists, 1) + ' vs C ' + fmt(cStar.stats.assists, 1) +
      ' | REB C ' + fmt(cStar.stats.rebounds, 1) + ' vs PG ' + fmt(pgStar.stats.rebounds, 1) +
      ' | BLK C ' + fmt(cStar.stats.blocks, 1) + ' vs PG ' + fmt(pgStar.stats.blocks, 1));
  }

  // Profile monotonicity per base
  ['starter-pg', 'star-pg'].forEach(function (base) {
    const order = ['poor', 'average', 'elite'];
    const rows = order.map(function (v) { return pick('profile', base, v); });
    if (rows.some(function (r) { return !r; })) return;
    const series = function (fn) { return rows.map(function (r) { return fn(r.summary); }); };
    const mono = function (arr) { return arr[0] < arr[1] && arr[1] < arr[2]; };
    const pts = series(function (s) { return s.stats.points; });
    const fg = series(function (s) { return s.stats.fgPct; });
    const rating = series(function (s) { return s.stats.rating; });
    const pm = series(function (s) { return s.stats.plusMinus; });
    const win = series(function (s) { return s.winPct; });
    add('profile_pts_' + base, 'Skill profile monotonic PTS (' + base + ': poor < average < elite)',
      mono(pts), pts.map(function (v) { return fmt(v, 1); }).join(' < '));
    add('profile_fg_' + base, 'Skill profile monotonic FG% (' + base + ')',
      mono(fg), fg.map(function (v) { return fmt(v, 1); }).join(' < '));
    add('profile_rating_' + base, 'Skill profile monotonic Rating (' + base + ')',
      mono(rating), rating.map(function (v) { return fmt(v, 2); }).join(' < '));
    add('profile_pm_' + base, 'Skill profile monotonic +/- (' + base + ')',
      mono(pm), pm.map(function (v) { return fmtSigned(v, 1); }).join(' < '));
    add('profile_win_' + base, 'Skill profile monotonic Win% (' + base + ')',
      mono(win), win.map(function (v) { return fmt(v, 1) + '%'; }).join(' < '));
  });

  // Posture checks
  ['starter-pg', 'star-pg'].forEach(function (base) {
    const order = ['collective', 'balanced', 'star'];
    const rows = order.map(function (v) { return pick('posture', base, v); });
    if (rows.some(function (r) { return !r; })) return;
    const ast = rows.map(function (r) { return r.summary.stats.assists; });
    const fga = rows.map(function (r) { return r.summary.stats.fga; });
    const pts = rows.map(function (r) { return r.summary.stats.points; });
    const usage = rows.map(function (r) {
      const s = r.summary.stats;
      return s.fga + 0.44 * s.fta + s.turnovers;
    });
    add('posture_ast_' + base, 'Posture: collective raises AST, star lowers it (' + base + ')',
      ast[0] > ast[1] && ast[1] > ast[2],
      ast.map(function (v) { return fmt(v, 1); }).join(' > '));
    add('posture_fga_' + base, 'Posture: star raises FGA, collective lowers it (' + base + ')',
      fga[2] > fga[1] && fga[1] > fga[0],
      fga.map(function (v) { return fmt(v, 1); }).join(' < '));
    add('posture_usage_' + base, 'Posture: hero-ball usage proxy star > balanced > collective (' + base + ')',
      usage[2] > usage[1] && usage[1] > usage[0],
      usage.map(function (v) { return fmt(v, 1); }).join(' < '));
    add('posture_pts_' + base, 'Posture: star posture raises PTS above balanced and collective (' + base + ')',
      pts[2] > pts[1] && pts[2] > pts[0],
      pts.map(function (v) { return fmt(v, 1); }).join(' / '));
  });

  // Work-rate checks
  ['starter-pg', 'star-pg'].forEach(function (base) {
    const order = ['easy', 'normal', 'hard'];
    const rows = order.map(function (v) { return pick('workRate', base, v); });
    if (rows.some(function (r) { return !r; })) return;
    const fls = rows.map(function (r) { return r.summary.stats.fouls; });
    const endEnergy = rows.map(function (r) { return r.summary.stats.endEnergy; });
    const defEvents = rows.map(function (r) { return r.summary.stats.steals + r.summary.stats.blocks; });
    const oppMean = rows.map(function (r) { return r.summary.oppMean; });
    const myMean = rows.map(function (r) { return r.summary.myMean; });
    add('workrate_fouls_' + base, 'Work rate: hard raises fouls, easy lowers them (' + base + ')',
      fls[2] > fls[1] && fls[1] > fls[0],
      fls.map(function (v) { return fmt(v, 2); }).join(' < '));
    add('workrate_energy_' + base, 'Work rate: hard drains more energy, easy saves it (' + base + ')',
      endEnergy[0] > endEnergy[1] && endEnergy[1] > endEnergy[2],
      endEnergy.map(function (v) { return fmt(v, 1); }).join(' > '));
    add('workrate_def_' + base, 'Work rate: hard raises defensive events (STL+BLK) (' + base + ')',
      defEvents[2] > defEvents[0],
      defEvents.map(function (v) { return fmt(v, 2); }).join(' / '));
    add('workrate_opp_' + base, 'Work rate: hard suppresses opponent scoring, easy concedes more (' + base + ')',
      oppMean[2] < oppMean[0],
      oppMean.map(function (v) { return fmt(v, 1); }).join(' / '));
    add('workrate_off_' + base, 'Work rate: hard lifts own scoring, easy lowers it (' + base + ')',
      myMean[2] > myMean[0],
      myMean.map(function (v) { return fmt(v, 1); }).join(' / '));
  });

  // Starting energy checks
  ['starter-pg', 'star-pg'].forEach(function (base) {
    const order = [25, 65, 95];
    const rows = order.map(function (v) { return pick('energy', base, v); });
    if (rows.some(function (r) { return !r; })) return;
    const minutes = rows.map(function (r) { return r.summary.stats.minutes; });
    const pts = rows.map(function (r) { return r.summary.stats.points; });
    const rating = rows.map(function (r) { return r.summary.stats.rating; });
    const myMean = rows.map(function (r) { return r.summary.myMean; });
    const eSubs = rows.map(function (r) { return r.summary.extras.energySubs; });
    add('energy_minutes_' + base, 'Starting energy: low energy triggers earlier fatigue subs / fewer minutes (' + base + ')',
      minutes[0] < minutes[1] && minutes[0] < minutes[2] && eSubs[0] > eSubs[1] && eSubs[0] > eSubs[2],
      minutes.map(function (v) { return fmt(v, 1); }).join(' / ') + ' min; energy subs ' + eSubs.join('/'));
    add('energy_pts_' + base, 'Starting energy: low energy lowers PTS (' + base + ')',
      pts[0] < pts[1] && pts[0] < pts[2],
      pts.map(function (v) { return fmt(v, 1); }).join(' / '));
    add('energy_rating_' + base, 'Starting energy: low energy lowers efficiency / Rating (' + base + ')',
      rating[0] < rating[1] && rating[0] < rating[2],
      rating.map(function (v) { return fmt(v, 2); }).join(' / '));
    add('energy_team_' + base, 'Starting energy: low energy lowers own team score (' + base + ')',
      myMean[0] < myMean[1] && myMean[0] < myMean[2],
      myMean.map(function (v) { return fmt(v, 1); }).join(' / '));
  });

  // Load management checks
  const lmOff = pick('loadManagement', 'star-pg', false);
  const lmOn = pick('loadManagement', 'star-pg', true);
  if (lmOff && lmOn) {
    const minOn = lmOn.summary.stats.minutes;
    const minOff = lmOff.summary.stats.minutes;
    const eOn = lmOn.summary.stats.endEnergy;
    const eOff = lmOff.summary.stats.endEnergy;
    add('loadmgmt_minutes', 'Load management caps star minutes (~20-25) vs off',
      minOn >= 19.5 && minOn <= 25.5 && minOn < minOff,
      fmt(minOn, 1) + ' vs ' + fmt(minOff, 1) + ' min');
    add('loadmgmt_energy', 'Load management lowers energy drain (higher end energy)',
      eOn > eOff,
      fmt(eOn, 1) + ' vs ' + fmt(eOff, 1));
    add('loadmgmt_active', 'Load management flag active on eligible fixture',
      lmOn.summary.extras.loadMgmtActivePct === 100,
      fmt(lmOn.summary.extras.loadMgmtActivePct, 1) + '% active');
  }

  // Pace & invariants checks across every matrix scenario
  add('pace_invariance', 'Regulation pace 74.00 across every matrix scenario (spread 0.00)',
    matrix.pace.pass,
    'spread ' + fmt(matrix.pace.spread, 2) + ' | max |delta| ' + fmt(matrix.pace.maxAbsDelta, 2));
  const inv = matrix.invariants;
  const invTotal = inv.unfinished + inv.guardExceeded + inv.fgmGtFga + inv.fgmSumMismatch +
    inv.ftmGtFta + inv.pointsIdentityMismatch + inv.pointsGtTeamScore +
    inv.ftWithoutFoulViolations + inv.ptsReconViolations + inv.made3GtAtt3 +
    inv.att3GtFga + inv.assistsGtTeamFgm;
  add('matrix_invariants', 'Zero unfinished/guard/box-score/FT/PTS/AST invariant violations across matrix',
    invTotal === 0, 'violations ' + invTotal + ' across ' + matrix.totalMatches + ' matches');

  // All difficulty tiers exercised
  const diff = matrix.difficultyCounts;
  const diffTotal = (diff[1] || 0) + (diff[2] || 0) + (diff[3] || 0) + (diff[4] || 0);
  add('difficulty_tiers', 'All difficulty tiers 1-4 exercised in matrix moments',
    diffTotal > 0 && diff[1] > 0 && diff[2] > 0 && diff[3] > 0 && diff[4] > 0,
    'tier1 ' + diff[1] + ', tier2 ' + diff[2] + ', tier3 ' + diff[3] + ', tier4 ' + diff[4]);

  // Economy seasons complete 14 games & zero real-season invariant violations
  let economyComplete = true;
  let economyInvOk = true;
  matrix.economy.seasons.forEach(function (s) {
    if (s.games !== ECONOMY_ROUNDS) economyComplete = false;
    if (s.invariants) {
      const bad = s.invariants.guardExceeded + s.invariants.fgmGtFga + s.invariants.fgmSumMismatch +
        s.invariants.ftmGtFta + s.invariants.pointsIdentityMismatch + s.invariants.pointsGtTeamScore +
        s.invariants.made3GtAtt3 + s.invariants.att3GtFga;
      if (bad > 0) economyInvOk = false;
    }
  });
  add('economy_complete', 'Economy seasons complete 14 rounds with applyPostMatchCareer',
    economyComplete, '6 seasons x ' + ECONOMY_ROUNDS + ' rounds');
  add('economy_invariants', 'Economy season box-score invariants clean', economyInvOk, '');

  return checks;
}

function runMatrixBenchmark(opts) {
  const started = Date.now();
  const divisions = runMatrixDivisions(opts);
  const roles = runMatrixRoles(opts);
  const sensitivity = runMatrixSensitivity(opts);
  const economy = runEconomyChecks(opts);

  const matrix = {
    matchesPerScenario: opts.matrixMatches || DEFAULT_MATRIX_MATCHES,
    divisions: divisions,
    roles: roles,
    sensitivity: sensitivity,
    economy: economy
  };

  // Aggregate invariants, pace, difficulty across every matrix scenario
  const summaries = allMatrixSummaries(matrix);
  const invariants = {
    unfinished: 0, guardExceeded: 0, fgmGtFga: 0, fgmSumMismatch: 0, ftmGtFta: 0,
    pointsIdentityMismatch: 0, pointsGtTeamScore: 0, ftWithoutFoulViolations: 0,
    ptsReconViolations: 0, made3GtAtt3: 0, att3GtFga: 0, assistsGtTeamFgm: 0
  };
  const difficultyCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let totalMatches = 0;
  const paces = [];
  summaries.forEach(function (s) {
    totalMatches += s.matches;
    addInvariants(invariants, mergeInvariantTotals(s));
    for (let t = 1; t <= 4; t++) difficultyCounts[t] += (s.difficultyCounts && s.difficultyCounts[t]) || 0;
    paces.push(s.regulationPacePerTeam);
  });
  // Economy real seasons invariants into matrix totals
  economy.seasons.forEach(function (s) {
    if (!s.invariants) return;
    addInvariants(invariants, s.invariants);
    totalMatches += s.played;
  });

  const minPace = Math.min.apply(null, paces);
  const maxPace = Math.max.apply(null, paces);
  const maxAbsDelta = Math.max.apply(null, paces.map(function (p) { return Math.abs(p - 74.0); }));
  const diffTotal = difficultyCounts[1] + difficultyCounts[2] + difficultyCounts[3] + difficultyCounts[4];
  matrix.totalMatches = totalMatches;
  matrix.invariants = invariants;
  matrix.difficultyCounts = difficultyCounts;
  matrix.difficultyShares = {
    1: diffTotal ? (difficultyCounts[1] / diffTotal) * 100 : 0,
    2: diffTotal ? (difficultyCounts[2] / diffTotal) * 100 : 0,
    3: diffTotal ? (difficultyCounts[3] / diffTotal) * 100 : 0,
    4: diffTotal ? (difficultyCounts[4] / diffTotal) * 100 : 0
  };
  matrix.pace = {
    target: 74.0,
    min: minPace,
    max: maxPace,
    spread: maxPace - minPace,
    maxAbsDelta: maxAbsDelta,
    pass: paces.length > 0 && (maxPace - minPace) <= 0.005 && maxAbsDelta <= 0.005
  };
  matrix.checks = buildMatrixChecks(matrix);
  matrix.elapsedSec = (Date.now() - started) / 1000;
  return matrix;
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
      label: 'Team scores in 66-94 (rookie-pg)',
      value: fmt(defaultFull.inBand66Pct, 1) + '%',
      target: '>= 75%',
      pass: defaultFull.inBand66Pct >= 75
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
      target: '2.0-5.5%',
      pass: between(defaultFull.otPct, 2.0, 5.5)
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
      ', in 72-94 (legacy): ' + fmt(def.inBandPct, 1) + '%' +
      ', in 66-94 (guardrail #4): ' + fmt(def.inBand66Pct, 1) + '%');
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
  lines.push('[4] FROZEN TARGET SUMMARY (guardrails; #4/#7 revised in Stage 1.6)');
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

function formatVarianceSection(unit, full, ai) {
  const lines = [];
  lines.push('[5] AUTHENTIC-VARIANCE DIAGNOSTICS (Stage 1.6 guardrails #4/#7: 66-94 band, OT 2.0-5.5%)');
  const def = full && full.scenarios && full.scenarios['rookie-pg'];
  if (def) {
    const normalPct = inBandNormalPct(def.avgTeamPts, def.teamScoreStd, 72, 94);
    const normalPct66 = inBandNormalPct(def.avgTeamPts, def.teamScoreStd, 66, 94);
    const bestMean = 83;
    const bestPct = inBandNormalPct(bestMean, def.teamScoreStd, 72, 94);
    lines.push('  Interactive rookie-pg: team mean ' + fmt(def.avgTeamPts, 1) +
      ' | team score std ' + fmt(def.teamScoreStd, 2) +
      ' | p5-p95 ' + fmt(def.teamScoreP5, 1) + '-' + fmt(def.teamScoreP95, 1) +
      ' | scores in 72-94 (legacy): ' + fmt(def.inBandPct, 1) + '%' +
      ' | scores in 66-94 (guardrail #4): ' + fmt(def.inBand66Pct, 1) + '%');
    lines.push('    Guardrail #4 band 66-94: observed ' + fmt(def.inBand66Pct, 1) +
      '% | normal approx ' + fmt(normalPct66, 1) + '% | target >= 75%.');
    lines.push('    Legacy 72-94 diagnostic: observed ' + fmt(def.inBandPct, 1) +
      '% | normal approx ' + fmt(normalPct, 1) + '%. Best possible legacy share at mean ' + bestMean +
      ' with the same std: ' + fmt(bestPct, 1) + '%.');
    // Solve for std that would be required to reach 75% in the legacy band at the current mean (normal approx)
    let reqStd = 0;
    for (let s = 20; s >= 3; s -= 0.05) {
      const zLo = (72 - def.avgTeamPts) / s;
      const zHi = (94 - def.avgTeamPts) / s;
      const pct = (normalCdf(zHi) - normalCdf(zLo)) * 100;
      if (pct >= 75) { reqStd = s; break; }
    }
    lines.push('    Legacy 72-94 note: reaching >=75% at mean ' + fmt(def.avgTeamPts, 1) +
      ' would require team std <= ~' + fmt(reqStd, 1) +
      '; authentic independent-possession variance is preserved, so Stage 1.6 re-based guardrail #4 to 66-94.');
    const tieProb = 100 / (2 * Math.sqrt(Math.PI) * def.teamScoreStd);
    lines.push('    Tie/OT note: discrete-normal tie chance at this std ~' + fmt(tieProb, 2) +
      '%; interactive regulation OT rate ' + fmt(def.otPct, 1) + '% (guardrail #7 target 2.0-5.5%).');
    if (def.teamScoreStd >= 9.5 && def.teamScoreStd <= 10.5) {
      lines.push('    Single-team std ' + fmt(def.teamScoreStd, 2) + ' is inside the authentic 9.5-10.5 band.');
    }
  }
  if (ai) {
    const fm = ai.fixtureMix;
    lines.push('  AI matched fixture mix: team std ' + fmt(fm.teamScoreStd, 2) +
      ' | home win% ' + fmt(fm.homeWinPct, 1) + '%');
    lines.push('  AI equal-rating: home win% ' + fmt(ai.equalRating.homeWinPct, 1) + '%' +
      ' | equal-rating team std ' + fmt(ai.equalRating.teamScoreStd, 2));
    lines.push('  AI grid overall: team std ' + fmt(ai.overall.teamScoreStd, 2) +
      ' (includes between-matchup rating spread) | grid home win% ' + fmt(ai.overall.homeWinPct, 1) + '%');
  }
  if (unit && unit.model && unit.model.div3 && unit.model.div1) {
    lines.push('  Direct model projected pts/team at 74.0 poss: Div. 3 ' + fmt(unit.model.div3.overall.ppp * 74, 1) +
      ' | Div. 2 ' + fmt(unit.model.div2.overall.ppp * 74, 1) +
      ' | Div. 1 ' + fmt(unit.model.div1.overall.ppp * 74, 1) +
      ' | rating-grid overall PPP ' + fmt(unit.backgroundPpp, 3));
  }
  return lines;
}

function formatMatrixSection(matrix) {
  const lines = [];
  lines.push('[6] STAGE 1.6 VALIDATION MATRIX (' + matrix.matchesPerScenario + ' matches/scenario unless noted; ' +
    matrix.totalMatches + ' total matches; ' + fmt(matrix.elapsedSec, 1) + 's)');
  lines.push('');

  // ---- 6.1 Divisions & competition contexts ----
  lines.push('  6.1 DIVISIONS & COMPETITION CONTEXTS');
  lines.push('  ' + padRight('Context', 27) + padRight('Team', 5) + padRight('Comp', 6) +
    padLeft('My', 6) + padLeft('Opp', 6) + padLeft('TeamMean', 9) + padLeft('Std', 6) +
    padLeft('RegPace', 8) + padLeft('EffPace', 8) + padLeft('Home%', 7) + padLeft('OT%', 6) +
    padLeft('Band%', 7) + padLeft('Viol', 5));
  matrix.divisions.forEach(function (d) {
    const m = d.summary;
    const meta = m.meta || {};
    const viol = m.unfinished + m.guardExceeded +
      m.invariants.fgmGtFga + m.invariants.fgmSumMismatch + m.invariants.ftmGtFta +
      m.invariants.pointsIdentityMismatch + m.invariants.pointsGtTeamScore +
      m.invariants.ftWithoutFoulViolations + m.invariants.ptsReconViolations +
      m.invariants.made3GtAtt3 + m.invariants.att3GtFga + m.invariants.assistsGtTeamFgm;
    lines.push('  ' + padRight(d.label, 27) + padRight(meta.teamShort || '', 5) +
      padRight(meta.competition || '', 6) +
      padLeft(fmt(m.myMean, 1), 6) + padLeft(fmt(m.oppMean, 1), 6) +
      padLeft(fmt(m.avgTeamPts, 1), 9) + padLeft(fmt(m.teamScoreStd, 2), 6) +
      padLeft(fmt(m.regulationPacePerTeam, 2), 8) + padLeft(fmt(m.pacePerTeam, 2), 8) +
      padLeft(fmt(m.homeWinPct, 1), 7) + padLeft(fmt(m.otPct, 1), 6) +
      padLeft(fmt(m.inBandPct, 1), 7) + padLeft(String(viol), 5));
  });
  lines.push('  Division hint bands: ' + matrix.divisions.filter(function (d) { return d.hint; }).map(function (d) {
    const m = d.summary;
    return d.id + ' ' + fmt(m.avgTeamPts, 1) + ' [' + d.hint[0] + '-' + d.hint[1] + '] ' +
      (between(m.avgTeamPts, d.hint[0], d.hint[1]) ? 'OK' : 'CHECK');
  }).join(' | '));
  lines.push('');

  // ---- 6.2 Roles & positions ----
  lines.push('  6.2 ROLES & POSITIONS');
  lines.push('  ' + padRight('Role', 20) + padRight('Pos', 4) + padLeft('OVR', 4) + ' ' +
    padRight('Team', 6) + padLeft('TgtMin', 7) + padLeft('Min', 6) + padLeft('DNP%', 6) +
    padLeft('PTS', 6) + padLeft('AST', 6) + padLeft('REB', 6) + padLeft('STL', 6) +
    padLeft('BLK', 6) + padLeft('FG%', 6) + padLeft('3P%', 6) + padLeft('FT%', 6) +
    padLeft('TO', 5) + padLeft('FLS', 5) + padLeft('FO%', 5) + padLeft('+/-', 6) +
    padLeft('Rtg', 5) + padLeft('DD%', 5) + padLeft('USG', 5));
  matrix.roles.forEach(function (r) {
    const m = r.summary;
    const meta = m.meta || {};
    const s = m.stats;
    const ddPct = m.played ? (s.doubleDoubles / m.played) * 100 : 0;
    const usage = s.fga + 0.44 * s.fta + s.turnovers;
    lines.push('  ' + padRight(r.roleLabel, 20) + padRight(r.position, 4) +
      padLeft(String(meta.ovr || ''), 4) + ' ' + padRight(meta.teamShort || '', 6) +
      padLeft(fmt(m.avgTargetMinutes, 1), 7) + padLeft(fmt(s.minutes, 1), 6) +
      padLeft(fmt(m.dnpPct, 1), 6) + padLeft(fmt(s.points, 1), 6) +
      padLeft(fmt(s.assists, 1), 6) + padLeft(fmt(s.rebounds, 1), 6) +
      padLeft(fmt(s.steals, 1), 6) + padLeft(fmt(s.blocks, 1), 6) +
      padLeft(fmt(s.fgPct, 1), 6) + padLeft(fmt(s.fg3Pct, 1), 6) +
      padLeft(fmt(s.ftPct, 1), 6) + padLeft(fmt(s.turnovers, 1), 5) +
      padLeft(fmt(s.fouls, 1), 5) + padLeft(fmt(m.fouledOutPct, 1), 5) +
      padLeft(fmtSigned(s.plusMinus, 1), 6) + padLeft(fmt(s.rating, 2), 5) +
      padLeft(fmt(ddPct, 1), 5) + padLeft(fmt(usage, 1), 5));
  });
  lines.push('');

  // ---- 6.3 Player agency & live controls sensitivity ----
  lines.push('  6.3 PLAYER AGENCY & LIVE CONTROLS SENSITIVITY');
  const sens = matrix.sensitivity;

  lines.push('  Skill profiles (synthetic moment resolver: poor / average / elite)');
  lines.push('  ' + padRight('Base', 11) + padRight('Profile', 9) +
    padLeft('Min', 6) + padLeft('PTS', 6) + padLeft('FG%', 6) + padLeft('3P%', 6) +
    padLeft('FT%', 6) + padLeft('Rtg', 6) + padLeft('+/-', 7) + padLeft('Win%', 7) +
    padLeft('MyMean', 8) + padLeft('OppMean', 9));
  sens.profile.forEach(function (r) {
    const m = r.summary; const s = m.stats;
    lines.push('  ' + padRight(r.base, 11) + padRight(r.value, 9) +
      padLeft(fmt(s.minutes, 1), 6) + padLeft(fmt(s.points, 1), 6) +
      padLeft(fmt(s.fgPct, 1), 6) + padLeft(fmt(s.fg3Pct, 1), 6) +
      padLeft(fmt(s.ftPct, 1), 6) + padLeft(fmt(s.rating, 2), 6) +
      padLeft(fmtSigned(s.plusMinus, 1), 7) + padLeft(fmt(m.winPct, 1), 7) +
      padLeft(fmt(m.myMean, 1), 8) + padLeft(fmt(m.oppMean, 1), 9));
  });
  lines.push('');

  lines.push('  Offensive posture (collective / balanced / star)');
  lines.push('  ' + padRight('Base', 11) + padRight('Posture', 11) +
    padLeft('PTS', 6) + padLeft('FGA', 6) + padLeft('AST', 6) + padLeft('TO', 5) +
    padLeft('USG', 6) + padLeft('FG%', 6) + padLeft('Rtg', 6) + padLeft('+/-', 7) +
    padLeft('MyMean', 8));
  sens.posture.forEach(function (r) {
    const m = r.summary; const s = m.stats;
    const usage = s.fga + 0.44 * s.fta + s.turnovers;
    lines.push('  ' + padRight(r.base, 11) + padRight(r.value, 11) +
      padLeft(fmt(s.points, 1), 6) + padLeft(fmt(s.fga, 1), 6) +
      padLeft(fmt(s.assists, 1), 6) + padLeft(fmt(s.turnovers, 1), 5) +
      padLeft(fmt(usage, 1), 6) + padLeft(fmt(s.fgPct, 1), 6) +
      padLeft(fmt(s.rating, 2), 6) + padLeft(fmtSigned(s.plusMinus, 1), 7) +
      padLeft(fmt(m.myMean, 1), 8));
  });
  lines.push('');

  lines.push('  Work rate (easy / normal / hard)');
  lines.push('  ' + padRight('Base', 11) + padRight('WorkRate', 9) +
    padLeft('Min', 6) + padLeft('PTS', 6) + padLeft('FLS', 5) + padLeft('FO%', 5) +
    padLeft('STL', 5) + padLeft('BLK', 5) + padLeft('DExp', 5) + padLeft('EndE', 6) +
    padLeft('Rtg', 6) + padLeft('MyMean', 8) + padLeft('OppMean', 8));
  sens.workRate.forEach(function (r) {
    const m = r.summary; const s = m.stats;
    lines.push('  ' + padRight(r.base, 11) + padRight(r.value, 9) +
      padLeft(fmt(s.minutes, 1), 6) + padLeft(fmt(s.points, 1), 6) +
      padLeft(fmt(s.fouls, 2), 5) + padLeft(fmt(m.fouledOutPct, 1), 5) +
      padLeft(fmt(s.steals, 2), 5) + padLeft(fmt(s.blocks, 2), 5) +
      padLeft(fmt(s.steals + s.blocks, 2), 5) + padLeft(fmt(s.endEnergy, 1), 6) +
      padLeft(fmt(s.rating, 2), 6) + padLeft(fmt(m.myMean, 1), 8) +
      padLeft(fmt(m.oppMean, 1), 8));
  });
  lines.push('');

  lines.push('  Starting energy (25 / 65 / 95)');
  lines.push('  ' + padRight('Base', 11) + padLeft('StartE', 7) + padLeft('TgtMin', 7) +
    padLeft('Min', 6) + padLeft('PTS', 6) + padLeft('FG%', 6) + padLeft('Rtg', 6) +
    padLeft('+/-', 7) + padLeft('EndE', 6) + padLeft('MyMean', 8) + padLeft('OppMean', 8) +
    padLeft('ESubs', 7) + padLeft('ESubM%', 8));
  sens.energy.forEach(function (r) {
    const m = r.summary; const s = m.stats; const ex = m.extras;
    lines.push('  ' + padRight(r.base, 11) + padLeft(String(r.value), 7) +
      padLeft(fmt(m.avgTargetMinutes, 1), 7) + padLeft(fmt(s.minutes, 1), 6) +
      padLeft(fmt(s.points, 1), 6) + padLeft(fmt(s.fgPct, 1), 6) +
      padLeft(fmt(s.rating, 2), 6) + padLeft(fmtSigned(s.plusMinus, 1), 7) +
      padLeft(fmt(s.endEnergy, 1), 6) + padLeft(fmt(m.myMean, 1), 8) +
      padLeft(fmt(m.oppMean, 1), 8) + padLeft(String(ex.energySubs), 7) +
      padLeft(fmt(ex.energySubMatchesPct, 1), 8));
  });
  lines.push('');

  lines.push('  Load management on star (same weakest-opponent fixture; off vs on)');
  lines.push('  ' + padRight('Base', 11) + padRight('LM', 4) + padLeft('Active%', 8) +
    padLeft('TgtMin', 7) + padLeft('Min', 6) + padLeft('PTS', 6) + padLeft('AST', 6) +
    padLeft('EndE', 6) + padLeft('Drain', 6) + padLeft('MyMean', 8) +
    padLeft('RegPace', 8) + padLeft('Rtg', 6));
  sens.loadManagement.forEach(function (r) {
    const m = r.summary; const s = m.stats; const ex = m.extras;
    const drain = (m.startEnergy || 0) - s.endEnergy;
    lines.push('  ' + padRight(r.base, 11) + padRight(r.value ? 'ON' : 'OFF', 4) +
      padLeft(fmt(ex.loadMgmtActivePct, 1), 8) + padLeft(fmt(m.avgTargetMinutes, 1), 7) +
      padLeft(fmt(s.minutes, 1), 6) + padLeft(fmt(s.points, 1), 6) +
      padLeft(fmt(s.assists, 1), 6) + padLeft(fmt(s.endEnergy, 1), 6) +
      padLeft(fmt(drain, 1), 6) + padLeft(fmt(m.myMean, 1), 8) +
      padLeft(fmt(m.regulationPacePerTeam, 2), 8) + padLeft(fmt(s.rating, 2), 6));
  });
  lines.push('');

  lines.push('  Moment difficulty tiers exercised across matrix:');
  lines.push('    Tier 1: ' + padLeft(String(matrix.difficultyCounts[1]), 7) + ' (' + fmt(matrix.difficultyShares[1], 1) + '%)' +
    ' | Tier 2: ' + padLeft(String(matrix.difficultyCounts[2]), 7) + ' (' + fmt(matrix.difficultyShares[2], 1) + '%)' +
    ' | Tier 3: ' + padLeft(String(matrix.difficultyCounts[3]), 7) + ' (' + fmt(matrix.difficultyShares[3], 1) + '%)' +
    ' | Tier 4: ' + padLeft(String(matrix.difficultyCounts[4]), 7) + ' (' + fmt(matrix.difficultyShares[4], 1) + '%)');
  lines.push('');

  // ---- 6.4 Economy & progression coupling ----
  lines.push('  6.4 CAREER ECONOMY & PROGRESSION COUPLING (real applyPostMatchCareer)');
  lines.push('  ' + ECONOMY_ROUNDS + '-round league seasons, fresh state, average profile, Cup/Intl scheduling disabled; no' +
    ' between-match life actions/training/drinks (natural calendar rest only).');
  lines.push('  Contract pointBonus = ' + ECONOMY_POINT_BONUS + ' EUR/unit; sponsor = ' + ECONOMY_SPONSOR_ID +
    ' (mid-tier: EUR45/match + EUR2/pt + EUR20/win).');
  lines.push('  Baseline = synthetic Stage 1.1 stat lines run through the same career/schedule/outcome/played pipeline.');

  const economy = matrix.economy;
  const byDiv = {};
  economy.seasons.forEach(function (s) { byDiv[s.divisionId] = byDiv[s.divisionId] || { real: [], base: [] }; byDiv[s.divisionId].real.push(s); });
  economy.baselineSeasons.forEach(function (s) { byDiv[s.divisionId] = byDiv[s.divisionId] || { real: [], base: [] }; byDiv[s.divisionId].base.push(s); });

  [3, 1].forEach(function (divId) {
    const divName = divId === 3 ? 'DIV. 3' : 'DIV. 1';
    lines.push('');
    lines.push('  ' + divName + ' SEASONS (team ' + (divId === 3 ? 'BAL 52' : 'GAL 79') + ')');
    lines.push('  ' + padRight('Scenario', 11) + padRight('Source', 15) +
      padLeft('Played', 7) + ' ' + padRight('Role', 12) +
      padLeft('PTS', 6) + padLeft('AST', 6) + padLeft('REB', 6) +
      padLeft('Cash/g', 8) + padLeft('Base', 6) + padLeft('WinB', 6) + padLeft('PntB', 6) +
      padLeft('Spons', 7) + padLeft('XP/g', 7) + padLeft('Ups', 5) + padLeft('Dec', 4) +
      padLeft('CoachD', 7) + padLeft('TeamD', 7) + padLeft('FansD', 7) +
      padLeft('DD%', 6) + padLeft('TD%', 5) + padLeft('MVP%', 6));
    const rows = [];
    ['rookie-pg', 'starter-pg', 'star-pg'].forEach(function (sid) {
      const real = (byDiv[divId].real.find(function (x) { return x.scenarioId === sid; }));
      const base = (byDiv[divId].base.find(function (x) { return x.scenarioId === sid; }));
      rows.push({ source: 'Stage 1.1 base', s: base });
      rows.push({ source: 'Stage 1.6 sim', s: real });
    });
    rows.forEach(function (row) {
      const s = row.s;
      lines.push('  ' + padRight(s.scenarioId, 11) + padRight(row.source, 15) +
        padLeft(s.played + '/' + s.games, 7) + ' ' + padRight(s.roleId || '-', 12) +
        padLeft(fmt(s.avgPointsPerGame, 1), 6) + padLeft(fmt(s.avgAssistsPerGame, 1), 6) +
        padLeft(fmt(s.avgReboundsPerGame, 1), 6) + padLeft(fmt(s.avgCashPerMatch, 1), 8) +
        padLeft(fmt(s.avgBaseWagePerMatch, 1), 6) + padLeft(fmt(s.avgWinBonusPerMatch, 1), 6) +
        padLeft(fmt(s.avgPointBonusPerMatch, 1), 6) + padLeft(fmt(s.avgSponsorPayPerMatch, 1), 7) +
        padLeft(fmt(s.avgXpPerMatch, 1), 7) + padLeft(String(s.skillUps), 5) +
        padLeft(String(s.decays), 4) + padLeft(fmtSigned(s.coachDeltaTotal, 1), 7) +
        padLeft(fmtSigned(s.teamDeltaTotal, 1), 7) + padLeft(fmtSigned(s.fansDeltaTotal, 1), 7) +
        padLeft(fmt(s.doubleDoublePct, 1), 6) + padLeft(fmt(s.tripleDoublePct, 1), 5) +
        padLeft(fmt(s.mvpPct, 1), 6));
    });
    // Drift summary lines
    ['rookie-pg', 'starter-pg', 'star-pg'].forEach(function (sid) {
      const real = byDiv[divId].real.find(function (x) { return x.scenarioId === sid; });
      const base = byDiv[divId].base.find(function (x) { return x.scenarioId === sid; });
      const pct = function (a, b) { return b > 0 ? ((a - b) / b) * 100 : 0; };
      lines.push('    drift ' + padRight(sid, 12) +
        'Cash ' + fmtSigned(pct(real.avgCashPerMatch, base.avgCashPerMatch), 1) + '%' +
        ' | PntBonus ' + fmtSigned(pct(real.avgPointBonusPerMatch, base.avgPointBonusPerMatch), 1) + '%' +
        ' | Sponsor ' + fmtSigned(pct(real.avgSponsorPayPerMatch, base.avgSponsorPayPerMatch), 1) + '%' +
        ' | XP ' + fmtSigned(pct(real.avgXpPerMatch, base.avgXpPerMatch), 1) + '%' +
        ' | Ups ' + base.skillUps + '->' + real.skillUps +
        ' | CoachD ' + fmtSigned(base.coachDeltaTotal, 0) + '->' + fmtSigned(real.coachDeltaTotal, 0) +
        ' | TeamD ' + fmtSigned(base.teamDeltaTotal, 0) + '->' + fmtSigned(real.teamDeltaTotal, 0) +
        ' | FansD ' + fmtSigned(base.fansDeltaTotal, 0) + '->' + fmtSigned(real.fansDeltaTotal, 0) +
        ' | DD% ' + fmt(base.doubleDoublePct, 1) + '->' + fmt(real.doubleDoublePct, 1) +
        ' | MVP% ' + fmt(base.mvpPct, 1) + '->' + fmt(real.mvpPct, 1));
    });
    lines.push('    sim role path: ' + ['rookie-pg', 'starter-pg', 'star-pg'].map(function (sid) {
      const real = byDiv[divId].real.find(function (x) { return x.scenarioId === sid; });
      return sid + ' ' + real.rolePath;
    }).join(' | '));
    lines.push('    sim match energy start->end avg: ' + ['rookie-pg', 'starter-pg', 'star-pg'].map(function (sid) {
      const real = byDiv[divId].real.find(function (x) { return x.scenarioId === sid; });
      return sid + ' ' + fmt(real.avgStartEnergyPerMatch, 1) + '->' + fmt(real.avgEndEnergyPerMatch, 1);
    }).join(' | '));
  });

  lines.push('');
  lines.push('  XP per match by skill (Div. 3 seasons)');
  lines.push('  ' + padRight('Scenario', 11) + padRight('Source', 15) +
    padLeft('shoot2', 8) + padLeft('shoot3', 8) + padLeft('pass', 8) + padLeft('drib', 8) +
    padLeft('def', 8) + padLeft('speed', 8) + padLeft('total', 9));
  ['rookie-pg', 'starter-pg', 'star-pg'].forEach(function (sid) {
    const real = byDiv[3].real.find(function (x) { return x.scenarioId === sid; });
    const base = byDiv[3].base.find(function (x) { return x.scenarioId === sid; });
    [['Stage 1.1 base', base], ['Stage 1.6 sim', real]].forEach(function (pair) {
      const s = pair[1]; const x = s.xpBySkillPerMatch;
      lines.push('  ' + padRight(s.scenarioId, 11) + padRight(pair[0], 15) +
        padLeft(fmt(x.shooting2, 1), 8) + padLeft(fmt(x.shooting3, 1), 8) +
        padLeft(fmt(x.passing, 1), 8) + padLeft(fmt(x.dribbling, 1), 8) +
        padLeft(fmt(x.defense, 1), 8) + padLeft(fmt(x.speed, 1), 8) +
        padLeft(fmt(s.avgXpPerMatch, 1), 9));
    });
  });
  lines.push('');

  // ---- 6.5 Invariants & checks ----
  lines.push('  6.5 INVARIANTS & MATRIX CHECKS');
  lines.push('  Pace invariance across ' + allMatrixSummaries(matrix).length + ' matrix scenarios: target ' +
    fmt(matrix.pace.target, 2) + ' | min ' + fmt(matrix.pace.min, 2) +
    ' | max ' + fmt(matrix.pace.max, 2) + ' | spread ' + fmt(matrix.pace.spread, 2) +
    ' | max |delta| ' + fmt(matrix.pace.maxAbsDelta, 2) +
    ' | ' + (matrix.pace.pass ? 'PASS' : 'FAIL'));
  const inv = matrix.invariants;
  lines.push('  Totals across matrix (' + matrix.totalMatches + ' matches): unfinished ' + inv.unfinished +
    ' | guard exceeded ' + inv.guardExceeded +
    ' | FGM>FGA ' + inv.fgmGtFga + ' | 2PM+3PM!=FGM ' + inv.fgmSumMismatch +
    ' | FTM>FTA ' + inv.ftmGtFta + ' | PTS identity ' + inv.pointsIdentityMismatch +
    ' | PTS>team ' + inv.pointsGtTeamScore + ' | FT-without-foul ' + inv.ftWithoutFoulViolations +
    ' | PTS!=KM+BG ' + inv.ptsReconViolations + ' | 3PM>3PA ' + inv.made3GtAtt3 +
    ' | 3PA>FGA ' + inv.att3GtFga + ' | AST>teamFGM ' + inv.assistsGtTeamFgm);
  lines.push('');
  lines.push('  ' + padRight('Result', 7) + padRight('Check', 78) + 'Detail');
  matrix.checks.forEach(function (c) {
    lines.push('  ' + padRight(c.pass ? 'PASS' : 'FAIL', 7) + padRight(c.label, 78) + c.detail);
  });
  const passed = matrix.checks.filter(function (c) { return c.pass; }).length;
  lines.push('');
  lines.push('  Matrix checks passing: ' + passed + '/' + matrix.checks.length);
  return lines;
}

function formatReport(results, opts) {
  const lines = [];
  lines.push('================================================================================');
  lines.push('NEW STAR BASKET - STAGE 1.6 CALIBRATION & SENSITIVITY (' + HARNESS_VERSION + ')');
  lines.push('================================================================================');
  lines.push('Seed: ' + opts.seed + ' | profile: ' + opts.profile +
    ' | full matches/scenario: ' + opts.matches +
    ' | unit samples/side/state: ' + opts.unitSamples +
    ' | AI matches/pair: ' + opts.aiMatches +
    (results.matrix ? ' | matrix matches/scenario: ' + opts.matrixMatches : ''));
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
  if (results.unit || results.full || results.ai) {
    lines.push.apply(lines, formatVarianceSection(results.unit, results.full, results.ai));
    lines.push('');
  }
  if (results.matrix) {
    lines.push.apply(lines, formatMatrixSection(results.matrix));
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
  const needMatrix = opts.mode === 'matrix' || (opts.mode === 'all' && opts.withMatrix);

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

  if (needMatrix) {
    results.matrix = runMatrixBenchmark(opts);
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
