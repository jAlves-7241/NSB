#!/usr/bin/env node
'use strict';

/**
 * New Star Basket — Stage 2.3 Playoffs, 6-Stage Pyramid Cup, Supercup & 10-Season Promo/Relegation Verification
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
    console.log('  FAIL  ' + label + (detail ? ' (' + detail + ')' : ''));
  }
}

function buildSandbox() {
  const storage = {};
  const makeEl = () => ({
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
  });
  const ctx = vm.createContext({
    window: {}, console, Math, Date, JSON, Object, Array, Number, String, Boolean, RegExp, isFinite, parseInt, parseFloat, setTimeout, clearTimeout,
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
    if (rel === 'src/main.js') continue;
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return { ctx, NSB: ctx.NSB, makeEl };
}

function hasBadText(html) {
  return /\b(?:undefined|NaN)\b/.test(String(html || ''));
}

function playSeasonToEnd(NSB, state, winEverything, onMatch) {
  const LG = NSB.systems.league;
  const CAL = NSB.systems.calendar;
  let guard = 0;
  const counts = { league: 0, cup: 0, playoffs: 0, supercup: 0, intl: 0 };
  while (!state.season.finished && guard < 80) {
    guard++;
    const fix = LG.getPlayerNextFixture(state);
    if (!fix) break;
    const comp = fix.competition || 'league';
    counts[comp] = (counts[comp] || 0) + 1;
    if (onMatch) onMatch(fix, counts);
    const playedDay = CAL.getNextFixtureDay(state);
    const myWin = typeof winEverything === 'function' ? winEverything(fix, counts) : Boolean(winEverything);
    const homeScore = fix.isHome ? (myWin ? 90 : 70) : (myWin ? 70 : 90);
    const awayScore = fix.isHome ? (myWin ? 70 : 90) : (myWin ? 90 : 70);
    if (comp === 'league') {
      LG.recordRoundResults(state, fix, homeScore, awayScore);
    } else {
      LG.recordSpecialMatchResult(state, fix, homeScore, awayScore, myWin);
    }
    CAL.advanceToNextMatch(state, playedDay);
  }
  return { guard, counts };
}

console.log('Stage 2.3 Playoffs, 6-Stage Pyramid Cup, Supercup & Promo/Relegation Verification\n');

const { NSB, makeEl } = buildSandbox();
const D = NSB.data;
const C = NSB.core;
const LG = NSB.systems.league;
const CAL = NSB.systems.calendar;

// 1. Germany Tier 3 (playoff_finalists): Play full regular season + Pyramid Cup (6 stages!) + Promotion Playoffs + Stay-Offer Promotion!
console.log('[1] Germany Tier 3: 6-Stage Pyramid Cup + Playoff-Finalists Promotion + Stay Upgrade');
const gerState = C.createCareerState({
  name: 'Lukas Wagner', number: 7, position: 'SF',
  countryId: 'ger', nationality: 'ger', teamId: 'ger-3-01',
  schedulePreset: 'compact', worldMode: true
});
let sawPlayoffRender = false;
let sawCupRender = false;
const gerRun = playSeasonToEnd(NSB, gerState, true, (fix) => {
  if (fix.competition === 'playoffs' && !sawPlayoffRender) {
    sawPlayoffRender = true;
    const hEl = makeEl(), pEl = makeEl(), lEl = makeEl();
    NSB.ui.screens.hub.render(hEl, gerState);
    NSB.ui.screens.preMatch.render(pEl, gerState);
    NSB.ui.screens.league.render(lEl, gerState);
    check(hEl.innerHTML.indexOf('PLAYOFFS') !== -1 && !hasBadText(hEl.innerHTML), 'Hub renders active Playoff Series cleanly');
    check(pEl.innerHTML.indexOf('PLAYOFFS') !== -1 && !hasBadText(pEl.innerHTML), 'PreMatch renders active Playoff Series cleanly');
    check(!hasBadText(lEl.innerHTML) && lEl.innerHTML.indexOf('data-subtab="playoffs"') !== -1, 'League screen includes Playoffs sub-tab cleanly');
  }
  if (fix.competition === 'cup' && !sawCupRender) {
    sawCupRender = true;
    const pEl = makeEl();
    NSB.ui.screens.preMatch.render(pEl, gerState);
    check(!hasBadText(pEl.innerHTML), 'PreMatch renders 6-Stage Pyramid Cup cleanly');
  }
});
check(gerState.season.finished, 'Germany Tier 3 full season (Regular + Cup + Promotion Playoffs) completes', JSON.stringify(gerRun.counts));
check(gerRun.counts.cup === 6, 'Tier 3 Cinderella player plays all 6 Pyramid Cup stages to the trophy', gerRun.counts.cup);
check(gerRun.counts.playoffs >= 6, 'Germany Tier 3 Top-8 Promotion Playoffs played through to Final', gerRun.counts.playoffs + ' games');
check(gerState.season.cup && gerState.season.cup.playerWonCup === true, 'Player won the 6-Stage Pyramid Domestic Cup');

const gerSummary = LG.getSeasonSummaryAndOffers(gerState, false);
const gerStay = gerSummary.offers.find(o => o.type === 'stay');
check(gerSummary.promoted === true, 'Season summary recognizes Germany Tier 3 promotion');
check(gerStay && gerStay.divisionId === 'ger-2', 'Stay offer upgrades promoted club automatically to ger-2!', gerStay ? gerStay.divisionId : 'missing');

// Renew and confirm player + club physically moved up to ger-2!
LG.startNextSeason(gerState, gerStay);
check(gerState.player.divisionId === 'ger-2' && gerState.world.clubDivisionMap['ger-3-01'] === 'ger-2', 'Club ger-3-01 physically moved into ger-2 on startNextSeason');

// 2. Spain Tier 1: Pre-Season Supercup + Tier 1 Cup Entry at R16 (4 stages max) + Top-8 Championship Playoffs!
console.log('\n[2] Spain Tier 1: Pre-Season Supercup + Tier 1 Cup Entry + Championship Playoffs');
const espState = C.createCareerState({
  name: 'Sergio Llull Jr', number: 23, position: 'PG',
  countryId: 'esp', nationality: 'esp', divisionId: 'esp-1', teamId: 'esp-1-01',
  schedulePreset: 'compact', worldMode: true
});
let sawSupercup = false;
const espRun = playSeasonToEnd(NSB, espState, true, (fix) => {
  if (fix.competition === 'supercup' && !sawSupercup) {
    sawSupercup = true;
    const hEl = makeEl();
    NSB.ui.screens.hub.render(hEl, espState);
    check(hEl.innerHTML.indexOf('SUPERTAÇA') !== -1 && !hasBadText(hEl.innerHTML), 'Hub renders Pre-Season Supercup cleanly');
  }
});
check(espState.season.finished, 'Spain Tier 1 season completes cleanly', JSON.stringify(espRun.counts));
check(espRun.counts.supercup >= 1, 'Top Tier 1 club plays Pre-Season Supercup', espRun.counts.supercup + ' games');
check(espRun.counts.cup === 4, 'Tier 1 Top-8 club enters Pyramid Cup at Round of 16 (exact 4 stages to title)', espRun.counts.cup);
check(espRun.counts.playoffs >= 7, 'Spain Tier 1 Top-8 Championship Playoffs played (Bo3 QF + Bo3 SF + Bo5 Final)', espRun.counts.playoffs + ' games');

// 3. 10-Season Multi-Country Pyramid Conservation Invariant across ALL 27 Divisions (426 clubs)
console.log('\n[3] 10-Season Pyramid Conservation & Real Movement Invariant (All 9 Countries / 27 Divisions)');
const expectedCounts = {};
for (const div of D.WORLD_DIVISIONS) expectedCounts[div.id] = div.teamCount;

const multiState = C.createCareerState({
  name: 'Iron Man', number: 1, position: 'C',
  countryId: 'prt', nationality: 'prt', teamId: 'prt-3-01',
  schedulePreset: 'compact', worldMode: true
});

let conservationErrors = [];
let totalMovementsObserved = 0;
let maxSaveBytes = 0;
for (let s = 1; s <= 10; s++) {
  const beforeMap = Object.assign({}, multiState.world.clubDivisionMap);
  playSeasonToEnd(NSB, multiState, false); // lose games -> finish fast, still runs all 27 divisions & playoffs!
  const sum = LG.getSeasonSummaryAndOffers(multiState, false);
  const stay = sum.offers[0];
  LG.startNextSeason(multiState, stay);

  const afterMap = multiState.world.clubDivisionMap;
  const countsByDiv = {};
  for (const clubId of Object.keys(afterMap)) {
    const dId = afterMap[clubId];
    countsByDiv[dId] = (countsByDiv[dId] || 0) + 1;
    if (beforeMap[clubId] !== dId) totalMovementsObserved++;
  }
  if (Object.keys(afterMap).length !== 426) {
    conservationErrors.push('S' + s + ': total clubs=' + Object.keys(afterMap).length);
  }
  for (const dId of Object.keys(expectedCounts)) {
    if (countsByDiv[dId] !== expectedCounts[dId]) {
      conservationErrors.push('S' + s + ' ' + dId + ': ' + countsByDiv[dId] + '!=' + expectedCounts[dId]);
    }
  }
  const sz = Buffer.byteLength(JSON.stringify(multiState), 'utf8');
  if (sz > maxSaveBytes) maxSaveBytes = sz;
}
check(conservationErrors.length === 0, 'All 27 divisions conserve exact club counts across 10 consecutive seasons', conservationErrors.slice(0, 4).join(' | '));
check(totalMovementsObserved >= 400, 'Real cross-season promotions & relegations occurred across all 9 pyramids', totalMovementsObserved + ' club moves over 10 seasons');
check(multiState.world.history.championsBySeason.length === 10, '10 seasons of champions recorded in world.history', multiState.world.history.championsBySeason.length);
check(maxSaveBytes < 250000, 'Save v3 stays under 250 KB even after 10 seasons', (maxSaveBytes / 1024).toFixed(1) + ' KB max');

console.log('\n============================================================');
console.log('Stage 2.3 checks passed: ' + passed + ' | failed: ' + failures.length);
if (failures.length) {
  console.error('Failures:\n - ' + failures.join('\n - '));
  process.exit(1);
}
