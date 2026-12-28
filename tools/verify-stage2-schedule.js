#!/usr/bin/env node
'use strict';

/**
 * New Star Basket — Stage 2.2 Master Calendar, Compact 27-Division Engine & UI Verification
 * Node-only QA harness (NOT referenced by index.html or sw.js).
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
const failures = [];

function check(cond, label, detail) {
  if (cond) {
    passed += 1;
    console.log('  PASS  ' + label + (detail ? '  [' + detail + ']' : ''));
  } else {
    failures.push(label + (detail ? ' (' + detail + ')' : ''));
    console.log('  FAIL  ' + label + (detail ? '  [' + detail + ']' : ''));
  }
}

function buildSandbox() {
  const storage = {};
  const makeEl = () => {
    const el = {
      innerHTML: '',
      textContent: '',
      value: '',
      style: {},
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      setAttribute() {},
      getAttribute() { return null; },
      addEventListener() {},
      querySelector() { return makeEl(); },
      querySelectorAll() { return []; },
      appendChild() {},
      removeChild() {}
    };
    return el;
  };
  const ctx = vm.createContext({
    window: {},
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    isFinite,
    parseInt,
    parseFloat,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: k => { delete storage[k]; }
    },
    document: {
      getElementById: () => makeEl(),
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      body: makeEl(),
      addEventListener() {}
    }
  });
  ctx.window = ctx;
  ctx.NSB = { data: {}, core: {}, systems: {}, modules: {}, match: { modes: {} }, ui: { components: {}, screens: {}, modals: {} } };

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
  for (const rel of scripts) {
    if (rel === 'src/main.js') continue; // avoid boot side effects
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return { ctx, NSB: ctx.NSB, makeEl };
}

function hasBadText(html) {
  return /\b(?:undefined|NaN)\b/.test(String(html || ''));
}

console.log('Stage 2.2 Master Calendar, Compact 27-Division Engine & UI Verification\n');

const { NSB, makeEl } = buildSandbox();
const D = NSB.data;
const C = NSB.core;
const LG = NSB.systems.league;
const CAL = NSB.systems.calendar;

// 1. Calendar Cadence & Zero-Collision Check across 27 divisions x both presets
console.log('[1] Date-Driven Master Calendar (Sep 18 -> Jun 30)');
check(CAL.formatDay(1, true) === 'Sáb, 18 Set', 'World Day 1 is Sáb, 18 Set', CAL.formatDay(1, true));
check(CAL.formatDay(14, true).indexOf('1 Out') !== -1, 'World Day 14 is 1 Out', CAL.formatDay(14, true));
check(CAL.formatShortDate(286, true) === '30 Jun', 'World Day 286 is 30 Jun', CAL.formatShortDate(286, true));

let calCollisions = 0;
let compactCadenceViolations = 0;
for (const preset of ['compact', 'full']) {
  const rules = C.getDefaultScheduleRules(preset);
  for (const div of D.WORLD_DIVISIONS) {
    const legs = (rules.domesticLegs >= 2 || div.teamCount <= rules.autoDoubleMaxTeams) ? 2 : 1;
    const rounds = (div.teamCount % 2 === 1 ? div.teamCount : div.teamCount - 1) * legs;
    for (let s = 1; s <= 5; s++) {
      const days = CAL.generateWorldRoundDays(rounds, rules, s * 997 + div.id.length);
      if (days.length !== rounds) { calCollisions++; continue; }
      for (let i = 1; i < days.length; i++) {
        if (days[i] <= days[i - 1]) calCollisions++;
        if (preset === 'compact' && rounds <= 20) {
          const gap = days[i] - days[i - 1];
          if (gap < 3 || gap > 7) compactCadenceViolations++;
        }
      }
    }
  }
}
check(calCollisions === 0, 'Zero calendar date collisions across 270 generated schedules');
check(compactCadenceViolations === 0, 'Compact 1x weekly cadence stays strictly within 3-7 day gaps');

// 2. World v3 Creation, Compact Storage & Save Size (< 250 KB)
console.log('\n[2] World v3 Save Creation, 27 Divisions & Compact Storage');
const espState = C.createCareerState({
  name: 'Carlos Navarro',
  number: 11,
  position: 'PG',
  countryId: 'esp',
  nationality: 'esp',
  teamId: 'esp-3-01',
  schedulePreset: 'compact',
  worldMode: true
});
check(espState.version === 3 && C.isWorldSave(espState), 'New European career initializes at Save v3');
check(espState.player.countryId === 'esp' && espState.player.divisionId === 'esp-3', 'Starts in Spain Tier 3 (esp-3)');
const leagueKeys = Object.keys(espState.season.leagues);
check(leagueKeys.length === 27, 'All 27 European divisions initialized in state.season.leagues', leagueKeys.length);

const activeLg = espState.season.leagues['esp-3'];
const compactOthers = leagueKeys.filter(k => k !== 'esp-3').map(k => espState.season.leagues[k]);
check(Array.isArray(activeLg.fixtures) && activeLg.fixtures.length === 15, 'Active esp-3 (16 clubs, 1x) has 15 full fixture rounds', activeLg.fixtures && activeLg.fixtures.length);
check(compactOthers.every(lg => lg.compact === true && !lg.fixtures), 'All 26 background divisions stored compactly without fixtures[][]');

// Check Lithuania 10-team LKL auto-2x under Compact
const ltu1 = espState.season.leagues['ltu-1'];
check(ltu1 && ltu1.legs === 2 && ltu1.totalRounds === 18, 'Lithuania ltu-1 (10 clubs) auto-scales to 2x (18 rounds) under Compact', ltu1 ? (ltu1.legs + 'x / ' + ltu1.totalRounds + 'r') : 'missing');

// Check balanced Home/Away in single round-robin
const homeCounts = {};
const pairSet = new Set();
for (const round of activeLg.fixtures) {
  for (const m of round) {
    homeCounts[m.homeId] = (homeCounts[m.homeId] || 0) + 1;
    const key = [m.homeId, m.awayId].sort().join('|');
    pairSet.add(key);
  }
}
const expectedPairs = (16 * 15) / 2;
const minH = Math.min(...Object.values(homeCounts));
const maxH = Math.max(...Object.values(homeCounts));
check(pairSet.size === expectedPairs, 'Single round-robin plays every opponent exactly once', pairSet.size + '/' + expectedPairs);
check(minH >= 7 && maxH <= 8, 'Single round-robin has balanced Home/Away counts (7-8)', minH + '..' + maxH);

// Check Domestic Cup is country-scoped
const cupClubs = [];
for (const m of espState.season.cup.stages[0]) {
  cupClubs.push(m.homeId, m.awayId);
}
check(cupClubs.length === 8 && cupClubs.every(id => id.startsWith('esp-')), 'World Domestic Cup draws all 8 clubs from player country (esp)');

// Check serialized save size (< 250 KB)
const saveBytes = Buffer.byteLength(JSON.stringify(espState), 'utf8');
check(saveBytes < 250000, 'Serialized Save v3 size under 250 KB budget', (saveBytes / 1024).toFixed(1) + ' KB');

// 3. Upcoming Schedule API & Full Season Performance (< 30 ms / round)
console.log('\n[3] Upcoming Schedule Strip, Speed Benchmark & Full Season');
const upcoming = CAL.getUpcomingSchedule(espState, 4);
check(upcoming.length === 4 && upcoming[0].isNext === true && upcoming[0].day === activeLg.roundDays[0], 'getUpcomingSchedule returns 4 chronological fixtures', upcoming.map(u => u.shortDate + ':' + u.label).join(' | '));

const roundTimes = [];
let guard = 0;
while (!espState.season.finished && guard < 30) {
  guard++;
  const fix = LG.getPlayerNextFixture(espState);
  if (!fix) break;
  const playedDay = CAL.getNextFixtureDay(espState);
  const t0 = Date.now();
  if (fix.competition === 'league') {
    LG.recordRoundResults(espState, fix, 82, 76);
    roundTimes.push(Date.now() - t0);
  } else {
    LG.recordSpecialMatchResult(espState, fix, 80, 74, fix.isHome);
  }
  CAL.advanceToNextMatch(espState, playedDay);
}
const avgMs = roundTimes.reduce((a, b) => a + b, 0) / Math.max(1, roundTimes.length);
const maxMs = Math.max(...roundTimes);
check(espState.season.finished && espState.season.round === 15, 'Full 15-round Compact Spain season completes cleanly', 'rounds=' + espState.season.round);
check(avgMs < 35, '27-division round advance speed under budget (< 35ms avg)', 'avg=' + avgMs.toFixed(1) + 'ms, max=' + maxMs + 'ms');

const progressedCount = leagueKeys.filter(k => espState.season.leagues[k].round > 0).length;
check(progressedCount === 27, 'All 27 divisions advanced in parallel over the season', progressedCount + '/27');

const endSaveBytes = Buffer.byteLength(JSON.stringify(espState), 'utf8');
check(endSaveBytes < 250000, 'End-of-season Save v3 size stays under 250 KB', (endSaveBytes / 1024).toFixed(1) + ' KB');

// 4. Mid-Season Cross-Border Transfer & Season-End Offers
console.log('\n[4] Mid-Season Cross-Border Transfer & World Season-End');
const summary = LG.getSeasonSummaryAndOffers(espState, false);
check(Array.isArray(summary.offers) && summary.offers.length >= 2, 'World season-end offers generated', summary.offers.length + ' offers');
LG.startNextSeason(espState, summary.offers[0]);
check(espState.season.number === 2 && espState.version === 3 && Object.keys(espState.season.leagues).length === 27, 'World startNextSeason resets all 27 divisions cleanly');

// Mid-season cross-border transfer esp-3 -> ger-2
LG.applyMidSeasonTransfer(espState, { teamId: 'ger-2-01', divisionId: 'ger-2', wage: 110, winBonus: 50, pointBonus: 2, seasons: 2 });
check(espState.player.countryId === 'ger' && espState.player.divisionId === 'ger-2', 'Mid-season cross-border transfer updates country & division (ger-2)');
check(Array.isArray(espState.season.leagues['ger-2'].fixtures) && espState.season.leagues['ger-2'].compact === false, 'Target division (ger-2) materialized full fixtures on transfer');
check(espState.season.leagues['esp-3'].compact === true && !espState.season.leagues['esp-3'].fixtures, 'Previous division (esp-3) compacted after transfer');

// 5. UI Render Verification (Safe Default & Real Names)
console.log('\n[5] UI Clean Render (Onboarding, Hub, League Browser — Safe & Real Packs)');
NSB.core.store.setState(espState);
for (const packId of ['safe-default', 'real-names']) {
  D.namePacks.setActivePackId(packId, espState);
  const cHub = makeEl();
  NSB.ui.screens.hub.render(cHub, espState);
  check(cHub.innerHTML.length > 200 && !hasBadText(cHub.innerHTML) && cHub.innerHTML.indexOf('Próximos Jogos') !== -1, 'Hub renders cleanly with Próximos Jogos (' + packId + ')');

  const cLeague = makeEl();
  NSB.ui.screens.league.render(cLeague, espState);
  check(cLeague.innerHTML.length > 200 && !hasBadText(cLeague.innerHTML) && cLeague.innerHTML.indexOf('lg-country-select') !== -1, 'League browser renders cleanly with country/div selector (' + packId + ')');

  const cOb = makeEl();
  NSB.ui.screens.onboarding.setView('create');
  NSB.ui.screens.onboarding.render(cOb);
  check(cOb.innerHTML.length > 200 && !hasBadText(cOb.innerHTML) && cOb.innerHTML.indexOf('ob-country') !== -1, 'Onboarding create renders cleanly with country & preset pickers (' + packId + ')');
}

// 6. migrateState Idempotence on v3 & Legacy v2 -> v3 Season-End Upgrade
console.log('\n[6] Save v3 Migration & Legacy v2 -> v3 Upgrade');
const mig = C.migrateState(JSON.parse(JSON.stringify(espState)));
check(mig.version === 3 && mig.player.divisionId === 'ger-2' && Object.keys(mig.season.leagues).length === 27, 'migrateState preserves Save v3 cleanly');

const legacyV2 = C.createCareerState({ name: 'Legacy PT', position: 'PG', teamId: 'bairro-alto' });
check(legacyV2.version === 2 && !C.isWorldSave(legacyV2), 'Legacy v2 save remains v2 during current season');
LG.upgradeLegacySaveToWorld(legacyV2, { type: 'stay', teamId: 'bairro-alto', divisionId: 3, wage: 40, winBonus: 20, pointBonus: 1, seasons: 1 });
check(legacyV2.version === 3 && C.isWorldSave(legacyV2) && legacyV2.player.countryId === 'prt' && legacyV2.player.divisionId === 'prt-3' && legacyV2.player.teamId === 'prt-3-01', 'upgradeLegacySaveToWorld upgrades v2 Portugal save cleanly into prt-3 / prt-3-01');

console.log('\n============================================================');
console.log('Stage 2.2 checks passed: ' + passed + ' | failed: ' + failures.length);
if (failures.length) {
  console.error('Failures:\n - ' + failures.join('\n - '));
  process.exit(1);
}
