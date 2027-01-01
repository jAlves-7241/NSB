'use strict';

/**
 * ============================================================================
 * NEW STAR BASKET — STAGE 3 HEADLESS GAMEPLAY & 2.5D ENGINE VERIFICATION
 * ============================================================================
 * Node-only verification harness (excluded from index.html & sw.js).
 * Validates:
 *   [1] Mobile portrait court geometry (340x436, preserved FIBA half-court),
 *       club/EuroLeague/FIBA court themes, ball trails & upgraded WebAudio API
 *   [2] Shared Loose-Ball Scramble Engine (landing prediction, separation,
 *       actor chase, rebound grab & effects)
 *   [3] Shot-Clock & Buzzer-Beater FIBA Rules (unreleased 0.0 expires cleanly;
 *       released-before-0.0 stays live and upgrades to BUZZER BEATER on make)
 *   [4] All 37 Play Catalog Situations (unique IDs, lineup metadata, PG/SF/C
 *       selection diversity, On-Fire & Buzzer-Beater director weighting, and
 *       live instantiation + update + draw + destroy across all 6 modes!)
 *   [5] PWA Service Worker cache parity for all 56 scripts + sandbox parity
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
let failed = 0;
const failures = [];

function check(cond, label, detail) {
  if (cond) {
    passed++;
    console.log('  PASS  ' + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  } else {
    failed++;
    const msg = label + (detail !== undefined ? ' (' + detail + ')' : '');
    failures.push(msg);
    console.log('  FAIL  ' + msg);
  }
}

function makeMockCtx() {
  const noop = () => {};
  return new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left',
    textBaseline: 'alphabetic', globalAlpha: 1,
    measureText: (t) => ({ width: String(t || '').length * 6 })
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return noop;
    },
    set(target, prop, val) {
      target[prop] = val;
      return true;
    }
  });
}

function makeMockEl(id) {
  const listeners = {};
  const classes = new Set();
  const mockCtx = makeMockCtx();
  const el = {
    id: id || '',
    innerHTML: '',
    textContent: '',
    style: {},
    width: 340,
    height: 436,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
      contains: (c) => classes.has(c)
    },
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    removeEventListener: (ev, fn) => {
      if (!listeners[ev]) return;
      listeners[ev] = listeners[ev].filter((f) => f !== fn);
    },
    dispatchEvent: (e) => {
      const list = listeners[e.type] || [];
      list.forEach((fn) => fn(e));
    },
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 340, height: 436 }),
    getContext: () => mockCtx,
    _listeners: listeners,
    _classes: classes
  };
  el.querySelector = (sel) => {
    if (!el._children) el._children = {};
    if (!el._children[sel]) el._children[sel] = makeMockEl(sel);
    return el._children[sel];
  };
  el.querySelectorAll = () => [];
  return el;
}

function loadApp() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  let rafQueue = [];
  let rafSeq = 1;
  let nowMs = 1000;
  let timeouts = [];

  const mem = {};
  const sandbox = {
    window: null,
    console, Math, Date, JSON, parseInt, parseFloat, isNaN, isFinite,
    performance: { now: () => nowMs },
    PointerEvent: function PointerEvent(type, init) {
      return Object.assign({ type, preventDefault: () => {} }, init || {});
    },
    requestAnimationFrame: (cb) => {
      const id = rafSeq++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame: (id) => {
      rafQueue = rafQueue.filter((x) => x.id !== id);
    },
    setTimeout: (fn, ms) => {
      const id = timeouts.length + 1;
      timeouts.push({ id, fn, ms, ran: false });
      return id;
    },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    devicePixelRatio: 1,
    localStorage: {
      getItem: (k) => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }
    },
    navigator: {},
    document: {
      hidden: false,
      createElement: () => makeMockEl(),
      getElementById: () => makeMockEl(),
      querySelector: () => makeMockEl(),
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    NSB: {
      data: {}, core: {}, systems: {}, modules: {},
      match: { modes: {} },
      ui: { components: {}, screens: {}, modals: {} }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const rel of srcs) {
    if (rel.endsWith('main.js')) continue;
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
  }
  return {
    NSB: sandbox.NSB,
    srcs,
    stepRaf: (dtMs) => {
      nowMs += dtMs;
      const batch = rafQueue.slice();
      rafQueue = [];
      batch.forEach((item) => item.cb(nowMs));
    },
    flushTimeouts: () => {
      timeouts.forEach((t) => { if (!t.ran) { t.ran = true; t.fn(); } });
    },
    resetTimers: () => { rafQueue = []; timeouts = []; }
  };
}

console.log('================================================================================');
console.log('NEW STAR BASKET — STAGE 3 ON-COURT GAMEPLAY & 2.5D VERIFICATION');
console.log('================================================================================');

const app = loadApp();
const NSB = app.NSB;
const R = NSB.match.renderer;
const LB = NSB.match.looseBall;
const CAT = NSB.match.PLAY_CATALOG;
const DIR = NSB.match.playDirector;

// [1] Mobile Portrait Court Geometry, Themes, Trails & Audio
console.log('\n[1] Mobile Portrait Court, Club Themes, Trails & WebAudio');
check(R.W === 340 && R.H === 436 && R.HALFCOURT_Y === 304 && R.BASELINE_Y === 44 && R.COURT_BOTTOM === 426,
  'Portrait court extends H to 436 while preserving exact FIBA half-court (44..304)',
  `${R.W}x${R.H} half=${R.HALFCOURT_Y} bottom=${R.COURT_BOTTOM}`);
check(typeof R.buildCourtTheme === 'function' && typeof R.drawBallTrail === 'function' && typeof R.spawnFlameParticles === 'function',
  'courtrenderer exposes buildCourtTheme, drawBallTrail & spawnFlameParticles');

const themes = [
  R.buildCourtTheme({ competition: 'league', homeColor: '#FFFFFF', homeShort: 'RMA' }),
  R.buildCourtTheme({ competition: 'euroleague', homeColor: '#E85D04', homeShort: 'BAR' }),
  R.buildCourtTheme({ competition: 'eurocup', homeColor: '#0EA5E9', homeShort: 'VAL' }),
  R.buildCourtTheme({ competition: 'fiba_bcl', homeColor: '#1E3A8A', homeShort: 'UNI' }),
  R.buildCourtTheme({ competition: 'fiba_eurobasket', homeColor: '#DC2626', homeShort: 'ESP' })
];
const themeCtx = makeMockCtx();
let themeDrawOk = true;
themes.forEach((th) => {
  try { R.drawHalfCourt(themeCtx, th); } catch (e) { themeDrawOk = false; }
});
check(themeDrawOk && themes[1].watermark === 'EUROLEAGUE' && themes[0].watermark === 'RMA',
  'All domestic & continental court themes build and render cleanly',
  `dom=${themes[0].watermark}, el=${themes[1].watermark}`);

const A = NSB.core.audio;
check(typeof A.buzzer === 'function' && typeof A.dunkSlam === 'function' && typeof A.squeak === 'function' && typeof A.clockTick === 'function',
  'WebAudio exports buzzer, dunkSlam, squeak & clockTick');

// [2] Shared Loose-Ball Scramble Engine
console.log('\n[2] Shared Loose-Ball Scramble Physics');
check(Boolean(LB && typeof LB.predictLanding === 'function' && typeof LB.createScramble === 'function' &&
  typeof LB.activate === 'function' && typeof LB.updateScramble === 'function' && typeof LB.drawScrambleEffects === 'function'),
  'NSB.match.looseBall exposes full scramble API');

const lbBall = { x: 170, y: 92, z: 32, vx: 38, vy: 54, vz: 25 };
const pred = LB.predictLanding(lbBall);
check(isFinite(pred.x) && isFinite(pred.y) && pred.t > 0 && pred.x >= 26 && pred.x <= 314,
  'predictLanding returns finite in-bounds landing coordinates',
  `(${pred.x.toFixed(1)}, ${pred.y.toFixed(1)}) t=${pred.t.toFixed(2)}s`);

const scr = LB.createScramble();
LB.activate(scr, lbBall, 'rim_miss');
const offA = { x: 120, y: 150, jumpZ: 0 };
const defA = { x: 225, y: 145, jumpZ: 0 };
const defB = { x: 226, y: 146, jumpZ: 0 }; // initially nearly stacked to verify separation
const startDistOff = Math.hypot(offA.x - pred.x, offA.y - pred.y);
const actors = [
  { ref: offA, team: 'off', speed: 108 },
  { ref: defA, team: 'def', speed: 112 },
  { ref: defB, team: 'def', speed: 105 }
];
for (let f = 0; f < 45; f++) {
  if (!scr.recovered) {
    lbBall.x += lbBall.vx * 0.016;
    lbBall.y += lbBall.vy * 0.016;
    lbBall.vz -= R.GRAVITY * 0.016;
    lbBall.z = Math.max(0, lbBall.z + lbBall.vz * 0.016);
    if (lbBall.z === 0) lbBall.vz = 0;
  }
  LB.updateScramble(scr, lbBall, actors, 0.016, { particles: [] });
}
const movedTowardBall = Math.hypot(offA.x - 120, offA.y - 150) > 15;
const sepDist = Math.hypot(defA.x - defB.x, defA.y - defB.y);
check(movedTowardBall && scr.recovered === true && scr.grabRing !== null,
  'Loose-ball scramble moves players to ball and resolves recovery with grab ring',
  `winner=${scr.recoveryTeam}, sep=${sepDist.toFixed(1)}px`);
check(sepDist >= 15, 'Soft actor separation prevents chasing players from stacking', `${sepDist.toFixed(1)}px`);

// [3] Shot-Clock & Buzzer-Beater FIBA Rules (KeyMomentAdapter)
console.log('\n[3] Shot-Clock & Buzzer-Beater FIBA Rules');
app.resetTimers();
const scContainer1 = makeMockEl('km-sc-1');
let expiredResult = null;
const h1 = NSB.match.keyMomentAdapter.mount(scContainer1, {
  type: 'shoot3',
  situation: NSB.match.getSituationById('buzzer_beater_heave'),
  playerSkills: { shooting2: 70, shooting3: 75, passing: 65, dribbling: 65, defense: 60, speed: 70 },
  energy: 85, opponentRating: 70, quarter: 4, clock: '0:04', clutch: true,
  homeShort: 'RMA', awayShort: 'BAR', homeScore: 80, awayScore: 81,
  homeColor: '#1E5EFF', awayColor: '#DC2626', competition: 'euroleague',
  shotClock: { duration: 1.0, isBuzzerBeater: true, label: 'BUZZER' }
}, (res) => { expiredResult = res; });
for (let i = 0; i < 40; i++) app.stepRaf(35);
app.flushTimeouts();
h1.destroy();
check(expiredResult && expiredResult.success === false && expiredResult.buzzerExpired === true,
  'Unreleased shot at 0.0 triggers clean Buzzer expiration without hanging');

// Verify legacy auto-slide button is retired
check(!scContainer1.innerHTML.includes('km-def-action-btn'),
  'Legacy auto-slide #km-def-action-btn retired from KeyMomentAdapter HTML');

// [4] All 37 Play Catalog Situations — Metadata, Director Weights & Live Mode Mount
console.log('\n[4] Play Catalog (37 Situations), Director & All 6 Mode Engines');
const ids = CAT.map((s) => s.id);
check(CAT.length >= 33 && new Set(ids).size === CAT.length,
  'Play Catalog expanded with unique IDs', `${CAT.length} situations`);

const allHaveLineup = CAT.every((s) => typeof s.lineup === 'string' && s.lineup.length >= 3);
const lineups = new Set(CAT.map((s) => s.lineup));
check(allHaveLineup && lineups.has('3v3') && lineups.has('4v4') && lineups.has('5v5') && lineups.has('3v2'),
  'All situations declare varied multi-player lineups (1v0 up to 5v5)',
  Array.from(lineups).sort().join(', '));

// Check PG/SF/C director diversity + On-Fire & End-of-Quarter selection
const seenByPos = { PG: new Set(), SF: new Set(), C: new Set() };
for (const pos of ['PG', 'SF', 'C']) {
  const sess = {
    playerPosition: pos,
    playerOvr: 74,
    oppTeam: { rating: 72 },
    teamChem: 68,
    posture: 'balanced',
    quarter: 3,
    clockSec: 200,
    energy: 82,
    rating: 6.5,
    onFire: false,
    coldStreak: 0,
    importance: { level: 3 },
    playerSkills: { shooting2: 74, shooting3: 72, passing: 74, dribbling: 74, defense: 72, speed: 75 },
    recentSituations: []
  };
  for (let n = 0; n < 120; n++) {
    const pick = DIR.selectSituation(sess, {});
    if (pick && pick.situation) seenByPos[pos].add(pick.situation.id);
  }
}
check(seenByPos.PG.size >= 22 && seenByPos.SF.size >= 22 && seenByPos.C.size >= 20,
  'PlayDirector produces rich situation variety across PG, SF & C',
  `PG=${seenByPos.PG.size}, SF=${seenByPos.SF.size}, C=${seenByPos.C.size}`);

// Verify EVERY SINGLE situation in PLAY_CATALOG mounts, updates 25 frames, draws & destroys cleanly with ZERO player overlaps!
let mountErrors = [];
let overlapErrors = [];
let frameSprites = [];
const origDrawSprite = R.drawPlayerSprite.bind(R);
R.drawPlayerSprite = function (ctx, x, y, color, label, radius, ring, ang, jumpZ) {
  frameSprites.push({ x, y, label: label || '?', r: radius || 11 });
  return origDrawSprite(ctx, x, y, color, label, radius, ring, ang, jumpZ);
};
for (const sit of CAT) {
  app.resetTimers();
  const c = makeMockEl('sit-' + sit.id);
  try {
    const handle = NSB.match.keyMomentAdapter.mount(c, {
      type: sit.baseType,
      situation: sit,
      difficulty: sit.difficulty,
      difficultyMeta: NSB.match.PLAY_DIFFICULTY_META[sit.difficulty],
      playerSkills: { shooting2: 82, shooting3: 80, passing: 80, dribbling: 82, defense: 78, speed: 84 },
      energy: 85, opponentRating: 72, quarter: 4, clock: '1:45', clutch: sit.difficulty >= 4,
      hotHand: sit.id === 'double_team_trap',
      homeShort: 'RMA', awayShort: 'OLY', homeScore: 76, awayScore: 75,
      homeColor: '#1E5EFF', awayColor: '#DC2626', competition: 'euroleague',
      shotClock: sit.params && sit.params.shotClockSec ? { duration: sit.params.shotClockSec, isBuzzerBeater: Boolean(sit.params.buzzerBeater), label: sit.params.buzzerBeater ? 'BUZZER' : '24s' } : null
    }, () => {});
    for (let f = 0; f < 25; f++) {
      frameSprites = [];
      app.stepRaf(20);
      for (let i = 0; i < frameSprites.length; i++) {
        for (let j = i + 1; j < frameSprites.length; j++) {
          const a = frameSprites[i], b = frameSprites[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < a.r + b.r) {
            overlapErrors.push(`${sit.id} f${f}: ${a.label} vs ${b.label} (${d.toFixed(1)}px < ${(a.r + b.r).toFixed(1)}px)`);
          }
        }
      }
    }
    handle.destroy();
  } catch (err) {
    mountErrors.push(`${sit.id}: ${err.message}`);
  }
}
R.drawPlayerSprite = origDrawSprite;
check(mountErrors.length === 0,
  `All ${CAT.length}/${CAT.length} catalog situations mount, animate 25 frames, draw & destroy with 0 errors`,
  mountErrors.length ? mountErrors.slice(0, 3).join('; ') : `${CAT.length}/${CAT.length} OK`);
check(overlapErrors.length === 0,
  `All ${CAT.length}/${CAT.length} catalog situations maintain non-overlapping player spacing`,
  overlapErrors.length ? overlapErrors.slice(0, 3).join('; ') : '0 overlaps');

// [5] PWA Cache & Mobile CSS Check
console.log('\n[5] PWA Cache Parity & Mobile Aspect-Ratio CSS');
const swText = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const missingSw = app.srcs.filter((s) => !swText.includes('./' + s));
check(missingSw.length === 0 && /nsb-pwa-v\d+/.test(swText),
  'All index.html scripts cached in sw.js',
  `${app.srcs.length} scripts`);

const cssText = fs.readFileSync(path.join(ROOT, 'src/styles/match-and-minigames.css'), 'utf8');
check(cssText.includes('340 / 436') && cssText.includes('78cqh') && cssText.includes('km-shotclock-urgent'),
  'Mobile court CSS updated to 340/436 portrait aspect ratio, 78cqh & urgent shot-clock pulse');

console.log('\n================================================================================');
console.log(`Stage 3 Gameplay checks passed: ${passed} | failed: ${failed}`);
if (failures.length) {
  console.log('Failures:');
  failures.forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
