'use strict';

/**
 * ============================================================================
 * NEW STAR BASKET — DEFENDER AI REFORMULATION VERIFICATION HARNESS
 * ============================================================================
 * Validates all layers of NSB.match.defenseAI:
 *   [1] Shell Man-to-Man (1st line of pass tight vs. help-side midline sag + closeout)
 *   [2] Toggleable Script-to-AI Handoff (postScript: 'ai' vs 'hold', interruptible)
 *   [3] Reorganized Help-Side Rim Reactions (charge / contest / stunt / stay + X-out)
 *   [4] On-Ball & Off-Ball Screen Detection + all 7 Coverages + Atomic Switches
 *   [5] Zone & Hybrid Schemes (2-3, 3-2, 1-3-1, Box-and-1) cohesive ball-shifting
 *   [6] 5v5 Post-Script Crossing Stress Test (zero NaNs, zero collapsed collisions)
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

function loadDefenseEnv() {
  const sandbox = {
    window: null,
    console, Math, Date, JSON, parseInt, parseFloat, isNaN, isFinite,
    devicePixelRatio: 1
  };
  sandbox.window = sandbox;
  sandbox.window.NSB = { data: {}, core: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }, systems: {}, modules: {}, match: { modes: {} }, ui: {} };
  const ctx = vm.createContext(sandbox);

  const files = [
    'src/match/courtrenderer.js',
    'src/match/defense/courtgeometry.js',
    'src/match/defense/steering.js',
    'src/match/defense/behaviors.js',
    'src/match/defense/coordinator.js'
  ];
  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return sandbox.window.NSB;
}

const NSB = loadDefenseEnv();
const R = NSB.match.renderer;
const DAI = NSB.match.defenseAI;

console.log('\n[1] Shell Man-to-Man (First Line of Pass vs Help Side + Closeout)');
{
  const ballHandler = { x: 76, y: 208, vx: 0, vy: 0, label: 'TU' };
  const strongWing = { x: 38, y: 112, vx: 0, vy: 0, label: '3PT' };
  const weakCorner = { x: 304, y: 92, vx: 0, vy: 0, label: '3PT' };

  const dOn = { x: 96, y: 182, vx: 0, vy: 0, label: 'DEF' };
  const dStrong = { x: 66, y: 108, vx: 0, vy: 0, label: 'D2' };
  const dWeak = { x: 274, y: 96, vx: 0, vy: 0, label: 'AJD' };

  const td = DAI.createTeamDefense({
    R,
    scheme: 'man_to_man',
    oppRating: 75,
    mode: 'driving'
  });

  const offense = [
    { id: 'bh', ref: ballHandler, role: 'ballhandler', isBallHandler: true },
    { id: 'strong', ref: strongWing, role: 'spacer', isBallHandler: false },
    { id: 'weak', ref: weakCorner, role: 'spacer', isBallHandler: false }
  ];
  const defenders = [
    { id: 'd_on', ref: dOn, role: 'onball' },
    { id: 'd_strong', ref: dStrong, role: 'roam' },
    { id: 'd_weak', ref: dWeak, role: 'roam' }
  ];

  let out = null;
  for (let i = 0; i < 90; i++) {
    out = td.update(1 / 60, { defenders, offense });
  }

  const strongDist = R.dist(dStrong.x, dStrong.y, strongWing.x, strongWing.y);
  const weakDist = R.dist(dWeak.x, dWeak.y, weakCorner.x, weakCorner.y);
  const dStrongW = out.defenders.find((d) => d.ref === dStrong);
  const dWeakW = out.defenders.find((d) => d.ref === dWeak);

  check(out.ctx.offenseInfo.strong.passLineRole === 'one_pass_away', 'Strong-side teammate classified as first line of pass', out.ctx.offenseInfo.strong.passLineRole);
  check(out.ctx.offenseInfo.weak.passLineRole === 'two_passes_away', 'Weak-side corner classified as help side', out.ctx.offenseInfo.weak.passLineRole);
  check(dStrongW.shellState === 'first_pass_line', 'Strong-side defender enters first_pass_line stance', dStrongW.shellState);
  check(dWeakW.shellState === 'help_side', 'Weak-side defender enters help_side stance', dWeakW.shellState);
  check(strongDist < 36, 'First-line-of-pass defender marks tightly (<36px)', strongDist.toFixed(1) + 'px');
  check(weakDist > strongDist + 14, 'Help-side defender leaves significantly more space than 1st pass line', 'weak=' + weakDist.toFixed(1) + ' vs strong=' + strongDist.toFixed(1));
  check(dWeak.x < weakCorner.x - 32, 'Help-side defender sags toward basket-ball midline', 'dWeak.x=' + dWeak.x.toFixed(1));

  // Pass thrown toward weak-side corner -> live closeout!
  const ballInFlight = { x: 180, y: 150, vx: 180, vy: -90, flying: true, intent: 'pass', targetTm: weakCorner };
  const preCloseX = dWeak.x;
  for (let i = 0; i < 20; i++) {
    out = td.update(1 / 60, { defenders, offense, ball: ballInFlight });
  }
  check(dWeakW.shellState === 'closeout', 'Weak-side defender triggers closeout on incoming pass', dWeakW.shellState);
  check(dWeak.x > preCloseX + 15, 'Weak-side defender sprints outward toward corner shooter on closeout', preCloseX.toFixed(1) + ' -> ' + dWeak.x.toFixed(1));
}

console.log('\n[2] Toggleable Script-to-AI Handoff (postScript & interruptible)');
{
  const bh = { x: 170, y: 230, vx: 0, vy: 0 };
  const cutter = { x: 260, y: 140, vx: 0, vy: 0 };

  const defHold = { x: 200, y: 180, vx: 0, vy: 0 };
  R.attachScript(defHold, {
    motion: 'waypoints', loop: 'once', postScript: 'hold', speed: 120,
    waypoints: [{ x: 200, y: 140 }]
  });

  const defAI = { x: 140, y: 180, vx: 0, vy: 0 };
  R.attachScript(defAI, {
    motion: 'waypoints', loop: 'once', postScript: 'ai', speed: 120,
    waypoints: [{ x: 140, y: 140 }]
  });

  const defInt = { x: 165, y: 190, vx: 0, vy: 0 };
  R.attachScript(defInt, {
    motion: 'waypoints', loop: 'once', postScript: 'ai', interruptible: true, speed: 60,
    waypoints: [{ x: 60, y: 190 }]
  });

  const td = DAI.createTeamDefense({ R, scheme: 'man_to_man', oppRating: 72 });
  const offense = [
    { id: 'bh', ref: bh, role: 'ballhandler', isBallHandler: true },
    { id: 'cut', ref: cutter, role: 'cutter', isBallHandler: false }
  ];
  const defenders = [
    { id: 'd_hold', ref: defHold, role: 'roam' },
    { id: 'd_ai', ref: defAI, role: 'roam' },
    { id: 'd_int', ref: defInt, role: 'onball' }
  ];

  // Step 0.5s with driving=false: defHold & defAI finish their 40px routes (~0.33s)
  for (let i = 0; i < 45; i++) {
    td.update(1 / 60, { defenders, offense, isDriving: false });
  }
  check(defHold._script.done === true && !defHold._script.handedOff, 'postScript="hold" stops cleanly without handing off', 'x=' + defHold.x.toFixed(1) + ',y=' + defHold.y.toFixed(1));
  check(Math.abs(defHold.y - 140) < 2, 'postScript="hold" stays pinned at final waypoint', 'y=' + defHold.y.toFixed(1));
  check(defAI._script.handedOff === true, 'postScript="ai" hands off seamlessly once route finishes');

  // Verify interruptible defender breaks out early on nearby drive
  bh.y = 195;
  td.update(1 / 60, { defenders, offense, isDriving: true });
  check(defInt._script.handedOff === true, 'interruptible=true defender breaks out early on nearby drive');
}

console.log('\n[3] Help-Side Rim Reactions (Charge / Contest / Stunt / Stay + X-Out)');
{
  function runHelpScenario(helpPolicy, addXOut) {
    const bh = { x: 112, y: 168, vx: 65, vy: -95 };
    const corner = { x: 304, y: 88, vx: 0, vy: 0, label: '3PT' };
    const wing = { x: 280, y: 175, vx: 0, vy: 0, label: 'C2' };
    const dOn = { x: 112, y: 185, vx: 0, vy: 0, beaten: true };
    const dHelp = { x: 224, y: 108, homeX: 224, homeY: 108, vx: 0, vy: 0, phase: 'idle', phaseTimer: 0, planted: false };
    const dX = { x: 252, y: 158, vx: 0, vy: 0 };

    const offense = [
      { id: 'bh', ref: bh, role: 'ballhandler', isBallHandler: true },
      { id: 'corner', ref: corner, role: 'spacer', isBallHandler: false }
    ];
    const defenders = [
      { id: 'd_on', ref: dOn, role: 'onball' },
      { id: 'd_help', ref: dHelp, role: 'help' }
    ];
    if (addXOut) {
      offense.push({ id: 'wing', ref: wing, role: 'cutter', isBallHandler: false });
      defenders.push({ id: 'd_x', ref: dX, role: 'roam' });
    }

    const td = DAI.createTeamDefense({ R, scheme: 'man_to_man', helpPolicy, oppRating: 78, mode: 'driving' });
    let sawStunting = false;
    let out = null;
    for (let i = 0; i < 65; i++) {
      bh.x = R.clamp(bh.x + 0.4, 80, 166);
      bh.y = R.clamp(bh.y - 0.85, 108, 220);
      out = td.update(1 / 60, { defenders, offense, isDriving: true, onBallBeaten: true });
      if (dHelp.phase === 'stunting') sawStunting = true;
    }
    return { dHelp, dX, corner, wing, sawStunting, out };
  }

  const rCharge = runHelpScenario('commit_charge', true);
  check(rCharge.dHelp.phase === 'committed' && rCharge.dHelp.planted === true, 'commit_charge rotates to FIBA charge spot and locks feet', 'planted=' + rCharge.dHelp.planted);
  const dXWrap = rCharge.out.defenders.find((d) => d.ref === rCharge.dX);
  check(dXWrap.shellState === 'x_out_split', 'Secondary weak-side defender executes X-out split when primary help commits', dXWrap.shellState);

  const rContest = runHelpScenario('commit_contest', false);
  check(rContest.dHelp.phase === 'contesting' && !rContest.dHelp.planted, 'commit_contest steps to rim contest spot without planting charge', rContest.dHelp.phase);

  const rStunt = runHelpScenario('stunt_fake', false);
  check(rStunt.sawStunting && rStunt.dHelp.phase === 'staying', 'stunt_fake feints toward driving lane then recovers to corner shooter', 'sawStunting=' + rStunt.sawStunting + ', end=' + rStunt.dHelp.phase);

  const rStay = runHelpScenario('stay_shooter', false);
  check(rStay.dHelp.phase === 'staying' && rStay.dHelp.x > 240, 'stay_shooter hugs corner shooter leaving rim open', 'dHelp.x=' + rStay.dHelp.x.toFixed(1));
}

console.log('\n[4] Screen Detection, All 7 Coverages & Atomic Switches');
{
  const coverages = ['drop', 'over', 'under', 'hedge', 'blitz', 'switch', 'ice', 'auto'];
  for (const cov of coverages) {
    const bh = { x: 170, y: 222, vx: 40, vy: -10 };
    const scr = { x: 196, y: 198, vx: 0, vy: 0, rolling: false };
    const dOn = { x: 172, y: 188, vx: 0, vy: 0 };
    const dBig = { x: 196, y: 168, vx: 0, vy: 0 };
    const offense = [
      { id: 'bh', ref: bh, role: 'ballhandler', isBallHandler: true },
      { id: 'scr', ref: scr, role: 'screener', isBallHandler: false }
    ];
    const defenders = [
      { id: 'd_on', ref: dOn, role: 'onball' },
      { id: 'd_big', ref: dBig, role: cov === 'hedge' ? 'hedge' : 'drop' }
    ];

    let switched = false;
    const td = DAI.createTeamDefense({
      R,
      scheme: 'man_to_man',
      screenCoverage: cov,
      oppRating: 76,
      mode: 'driving',
      onSwitch: () => { switched = true; }
    });

    let out = null;
    for (let i = 0; i < 30; i++) {
      out = td.update(1 / 60, { defenders, offense, screenUseWindow: 0.4 });
    }
    const validNums = isFinite(dOn.x) && isFinite(dOn.y) && isFinite(dBig.x) && isFinite(dBig.y);
    const sep = R.dist(dOn.x, dOn.y, dBig.x, dBig.y);
    check(validNums && out.activeScreens.length >= 1, 'Screen coverage "' + cov + '" detects screen & runs cleanly', 'sep=' + sep.toFixed(1) + 'px');
    if (cov === 'switch') {
      const wOn = out.defenders.find((d) => d.ref === dOn);
      const wBig = out.defenders.find((d) => d.ref === dBig);
      check(switched && wBig.assignedOffId === 'bh' && wOn.assignedOffId === 'scr', 'Atomic switch swaps matchups cleanly without path-crossing', 'dBig->' + wBig.assignedOffId + ', dOn->' + wOn.assignedOffId);
    }
    if (cov === 'blitz') {
      check(sep >= 18, 'Blitz V-wedge trap keeps both defenders separated cleanly', 'sep=' + sep.toFixed(1) + 'px');
    }
  }
}

console.log('\n[5] Zone & Hybrid Schemes Cohesive Shifting');
{
  const schemes = ['zone_2_3', 'zone_3_2', 'zone_1_3_1', 'box_and_1'];
  for (const scheme of schemes) {
    const bh = { x: 64, y: 196, vx: 0, vy: 0 };
    const offList = [
      { id: 'o0', ref: bh, role: 'ballhandler', isBallHandler: true },
      { id: 'o1', ref: { x: 40, y: 92, vx: 0, vy: 0 }, role: 'spacer', isBallHandler: false },
      { id: 'o2', ref: { x: 296, y: 92, vx: 0, vy: 0 }, role: 'spacer', isBallHandler: false },
      { id: 'o3', ref: { x: 266, y: 190, vx: 0, vy: 0 }, role: 'cutter', isBallHandler: false },
      { id: 'o4', ref: { x: 170, y: 122, vx: 0, vy: 0 }, role: 'cutter', isBallHandler: false }
    ];
    const defRefs = [
      { x: 120, y: 175, vx: 0, vy: 0 },
      { x: 220, y: 175, vx: 0, vy: 0 },
      { x: 90, y: 110, vx: 0, vy: 0 },
      { x: 170, y: 105, vx: 0, vy: 0 },
      { x: 250, y: 110, vx: 0, vy: 0 }
    ];
    const defs = defRefs.map((ref, idx) => ({ id: 'z_' + idx, ref, role: idx === 0 ? 'onball' : 'roam' }));
    const td = DAI.createTeamDefense({ R, scheme, oppRating: 75 });

    for (let i = 0; i < 60; i++) td.update(1 / 60, { defenders: defs, offense: offList });
    const avgLeftX = defRefs.reduce((s, d) => s + d.x, 0) / defRefs.length;

    // Swing ball to the right wing
    bh.x = 278;
    for (let i = 0; i < 90; i++) td.update(1 / 60, { defenders: defs, offense: offList });
    const avgRightX = defRefs.reduce((s, d) => s + d.x, 0) / defRefs.length;

    let minDefSep = 999;
    for (let a = 0; a < defRefs.length; a++) {
      for (let b = a + 1; b < defRefs.length; b++) {
        minDefSep = Math.min(minDefSep, R.dist(defRefs[a].x, defRefs[a].y, defRefs[b].x, defRefs[b].y));
      }
    }

    check(avgRightX > avgLeftX + 22, 'Scheme "' + scheme + '" shifts cohesively with ball side', 'leftAvgX=' + avgLeftX.toFixed(1) + ' -> rightAvgX=' + avgRightX.toFixed(1));
    check(minDefSep >= 18, 'Scheme "' + scheme + '" maintains collision-free defender spacing', 'minSep=' + minDefSep.toFixed(1) + 'px');
  }
}

console.log('\n[6] 5v5 Post-Script Crossing Stress Test (Zero Collisions / Zero NaNs)');
{
  const offRefs = [
    { x: 170, y: 236, vx: 0, vy: 0 },
    { x: 56, y: 170, vx: 40, vy: -12 },
    { x: 284, y: 170, vx: -40, vy: -12 },
    { x: 40, y: 92, vx: 0, vy: 0 },
    { x: 300, y: 92, vx: 0, vy: 0 }
  ];
  const defRefs = [
    { x: 170, y: 196, vx: 0, vy: 0 },
    { x: 96, y: 156, vx: 0, vy: 0 },
    { x: 244, y: 156, vx: 0, vy: 0 },
    { x: 112, y: 108, vx: 0, vy: 0 },
    { x: 228, y: 108, vx: 0, vy: 0 }
  ];
  // Give 3 defenders crossing scripted routes that end with postScript='ai'!
  R.attachScript(defRefs[1], { motion: 'waypoints', loop: 'once', postScript: 'ai', speed: 95, waypoints: [{ x: 210, y: 148 }] });
  R.attachScript(defRefs[2], { motion: 'waypoints', loop: 'once', postScript: 'ai', speed: 95, waypoints: [{ x: 130, y: 148 }] });
  R.attachScript(defRefs[3], { motion: 'waypoints', loop: 'once', postScript: 'ai', speed: 90, waypoints: [{ x: 170, y: 116 }] });

  const td = DAI.createTeamDefense({ R, scheme: 'man_to_man', oppRating: 76 });
  const offense = offRefs.map((ref, i) => ({ id: 'o' + i, ref, role: i === 0 ? 'ballhandler' : 'cutter', isBallHandler: i === 0 }));
  const defenders = defRefs.map((ref, i) => ({ id: 'd' + i, ref, role: i === 0 ? 'onball' : 'roam' }));

  let minPostScriptSep = 999;
  let anyNaN = false;
  let anyOob = false;
  for (let f = 0; f < 180; f++) {
    // Move crossing cutters
    offRefs[1].x = R.clamp(offRefs[1].x + offRefs[1].vx / 60, 32, 308);
    offRefs[2].x = R.clamp(offRefs[2].x + offRefs[2].vx / 60, 32, 308);
    if (offRefs[1].x >= 280 || offRefs[1].x <= 50) offRefs[1].vx *= -1;
    if (offRefs[2].x >= 280 || offRefs[2].x <= 50) offRefs[2].vx *= -1;

    td.update(1 / 60, { defenders, offense });

    // Check separation & validity after all scripts have handed off (f >= 90)
    for (let a = 0; a < defRefs.length; a++) {
      const d = defRefs[a];
      if (!isFinite(d.x) || !isFinite(d.y)) anyNaN = true;
      if (d.x < 12 || d.x > 328 || d.y < 60 || d.y > 304) anyOob = true;
      if (f >= 95) {
        for (let b = a + 1; b < defRefs.length; b++) {
          minPostScriptSep = Math.min(minPostScriptSep, R.dist(d.x, d.y, defRefs[b].x, defRefs[b].y));
        }
      }
    }
  }
  const allHandedOff = defRefs[1]._script.handedOff && defRefs[2]._script.handedOff && defRefs[3]._script.handedOff;
  check(allHandedOff, 'All 3 crossing scripted defenders handed off to live AI cleanly');
  check(!anyNaN && !anyOob, 'Zero NaNs and zero out-of-bounds over 180 frames of 5v5 motion');
  check(minPostScriptSep >= 18, 'Post-script 5v5 crossing defenders avoid collisions cleanly', 'minSep=' + minPostScriptSep.toFixed(1) + 'px');
}

console.log('\n============================================================');
console.log('DEFENDER AI VERIFICATION SUMMARY: ' + passed + ' passed, ' + failed + ' failed');
if (failures.length) {
  console.log('Failures:');
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(1);
}
