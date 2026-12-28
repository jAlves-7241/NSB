#!/usr/bin/env node
'use strict';

/**
 * New Star Basket — Stage 2.4 Continental Competitions & FIBA 4-Year Cycle Verification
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

function playFullSeason(NSB, state, winAll, onMatch) {
  const LG = NSB.systems.league;
  const CAL = NSB.systems.calendar;
  let guard = 0;
  const counts = {};
  while (!state.season.finished && guard < 150) {
    guard++;
    const fix = LG.getPlayerNextFixture(state);
    if (!fix) break;
    const comp = fix.competition || 'league';
    counts[comp] = (counts[comp] || 0) + 1;
    if (onMatch) onMatch(fix, counts);
    const playedDay = CAL.getNextFixtureDay(state);
    const myWin = typeof winAll === 'function' ? winAll(fix, counts) : Boolean(winAll);
    const hs = fix.isHome ? (myWin ? 92 : 70) : (myWin ? 70 : 92);
    const as = fix.isHome ? (myWin ? 70 : 92) : (myWin ? 92 : 70);
    if (comp === 'league') {
      LG.recordRoundResults(state, fix, hs, as);
    } else {
      LG.recordSpecialMatchResult(state, fix, hs, as, myWin);
    }
    CAL.advanceToNextMatch(state, playedDay);
  }
  return { guard, counts };
}

console.log('Stage 2.4 Continental Competitions & FIBA 4-Year Cycle Verification\n');

const { NSB, makeEl } = buildSandbox();
const D = NSB.data;
const C = NSB.core;
const LG = NSB.systems.league;
const EUR = NSB.systems.europe;

// 1. Disjoint Continental Allocation
console.log('[1] Disjoint Continental Allocation (18 EL + 20 EC + 32 BCL + 32 FEC = 102 unique clubs)');
const st = C.createCareerState({
  name: 'Rudy Fernandez Jr', number: 5, position: 'SF',
  countryId: 'esp', nationality: 'esp', divisionId: 'esp-1', teamId: 'esp-1-01',
  schedulePreset: 'compact', worldMode: true
});
// Boost skills so player qualifies for National Team Windows & Summer EuroBasket
Object.keys(st.player.skills).forEach(k => { st.player.skills[k] = 82; });

const q = st.world.euroQualifiers;
const allQ = [].concat(q.euroleague, q.eurocup, q.bcl, q.fec);
check(q.euroleague.length === 18 && q.eurocup.length === 20 && q.bcl.length === 32 && q.fec.length === 32,
  'Exact club counts allocated (18/20/32/32)', q.euroleague.length + '/' + q.eurocup.length + '/' + q.bcl.length + '/' + q.fec.length);
check(new Set(allQ).size === 102, '100% disjoint club assignment across all 4 European competitions', new Set(allQ).size + '/102');
check(st.season.europe && st.season.europe.playerCompId === 'euroleague', 'Real Madrid (esp-1-01) assigned to EuroLeague');

const euroBytes = Buffer.byteLength(JSON.stringify({ europe: st.season.europe, intl: st.season.intl }), 'utf8');
check(euroBytes < 75000, 'Europe + FIBA initial serialized state compact (< 75 KB)', (euroBytes / 1024).toFixed(1) + ' KB');

// 2. Full Playable EuroLeague + ACB + Summer EuroBasket Season
console.log('\n[2] Full EuroLeague + ACB + Pyramid Cup + Summer EuroBasket Season');
let sawEuroRender = false;
let sawSummerRender = false;
const s1 = playFullSeason(NSB, st, true, (fix) => {
  if (fix.competition === 'euroleague' && !sawEuroRender) {
    sawEuroRender = true;
    const h = makeEl(), p = makeEl();
    NSB.ui.screens.hub.render(h, st);
    NSB.ui.screens.preMatch.render(p, st);
    check(!hasBadText(h.innerHTML) && !hasBadText(p.innerHTML), 'Hub & PreMatch render EuroLeague match cleanly');
  }
  if (fix.competition === 'fiba_eurobasket' && !sawSummerRender) {
    sawSummerRender = true;
    const h = makeEl(), p = makeEl();
    NSB.ui.screens.hub.render(h, st);
    NSB.ui.screens.preMatch.render(p, st);
    check(!hasBadText(h.innerHTML) && !hasBadText(p.innerHTML), 'Hub & PreMatch render Summer EuroBasket match cleanly');
  }
});
check(st.season.finished, 'Full EuroLeague + Domestic + EuroBasket Season 1 completes cleanly', JSON.stringify(s1.counts));
check((s1.counts.euroleague || 0) >= 19, 'EuroLeague played League Phase + Playoffs + Final Four', (s1.counts.euroleague || 0) + ' games');
check((s1.counts.fiba_eurobasket || 0) >= 5, 'Season 1 Summer EuroBasket played Group Stage + Knockouts', (s1.counts.fiba_eurobasket || 0) + ' games');

const totalSaveBytes = Buffer.byteLength(JSON.stringify(st), 'utf8');
check(totalSaveBytes < 250000, 'Full Save v3 (27 divisions + 4 Euro cups + EuroBasket) stays under 250 KB', (totalSaveBytes / 1024).toFixed(1) + ' KB');

// 3. EuroCup Champion -> Next Season's EuroLeague & 4-Year FIBA Cycle (S1 EuroBasket, S2 Off, S3 World Cup, S4 Olympics)
console.log('\n[3] EuroCup->EuroLeague Promotion & Authentic 4-Year FIBA Cycle (S1..S4)');
const hist1 = st.world.history.euroWinnersBySeason[st.world.history.euroWinnersBySeason.length - 1];
check(Boolean(hist1 && hist1.euroleague && hist1.eurocup && hist1.bcl && hist1.fec), 'All 4 European champions recorded in world.history', JSON.stringify(hist1));
const s1EuroCupChamp = hist1 && hist1.eurocup;

const summerTypes = [st.season.intl && st.season.intl.summerType];
for (let nextS = 2; nextS <= 4; nextS++) {
  const sum = LG.getSeasonSummaryAndOffers(st, false);
  LG.startNextSeason(st, sum.offers[0]);
  if (nextS === 2 && s1EuroCupChamp) {
    check(st.world.euroQualifiers.euroleague.indexOf(s1EuroCupChamp) !== -1 && st.world.euroQualifiers.euroleague.length === 18,
      'Season 1 EuroCup Champion promoted into Season 2 18-team EuroLeague!', s1EuroCupChamp);
  }
  summerTypes.push(st.season.intl && st.season.intl.summerType);
  playFullSeason(NSB, st, false);
}
check(
  summerTypes[0] === 'fiba_eurobasket' &&
  summerTypes[1] === null &&
  summerTypes[2] === 'fiba_world_cup' &&
  summerTypes[3] === 'fiba_olympics',
  'Exact 4-year real-life FIBA cycle: S1 EuroBasket, S2 Off, S3 World Cup, S4 Olympics',
  JSON.stringify(summerTypes)
);

// 4. Nuanced EuroLeague + FIBA Overlap & Contract Clause
console.log('\n[4] Nuanced EuroLeague + FIBA Overlap & Contract Clause');
st.player.contract.fibaReleaseClause = 'club_priority';
const ovBlocked = EUR.checkEuroFibaOverlap(st, { competition: 'euroleague', day: 56 }, { competition: 'fiba_windows', day: 56 }, { forceOverlap: true });
check(ovBlocked && ovBlocked.hasOverlap && ovBlocked.blockedByContract === true, 'Contract fibaReleaseClause=club_priority blocks FIBA skip');
st.player.contract.fibaReleaseClause = 'free';
st.player.relations.coach = 85;
const ovStar = EUR.checkEuroFibaOverlap(st, { competition: 'euroleague', day: 56 }, { competition: 'fiba_windows', day: 56 }, { forceOverlap: true });
check(ovStar && ovStar.hasOverlap && ovStar.blockedByContract === false && ovStar.canReschedule === true, 'High-status player with free clause unlocks Reschedule option');

// 5. Europa & FIBA Tabs Clean UI Render (Safe & Real Packs)
console.log('\n[5] League Screen Europa & FIBA Tabs (Safe & Real Packs)');
for (const packId of ['safe-default', 'real-names']) {
  D.namePacks.setActivePackId(packId, st);
  const el = makeEl();
  NSB.ui.screens.league.render(el, st);
  check(!hasBadText(el.innerHTML) && el.innerHTML.indexOf('data-subtab="europe"') !== -1 && el.innerHTML.indexOf('data-subtab="fiba"') !== -1,
    'League screen exposes Europa & FIBA tabs cleanly (' + packId + ')');
}

console.log('\n============================================================');
console.log('Stage 2.4 checks passed: ' + passed + ' | failed: ' + failures.length);
if (failures.length) {
  console.error('Failures:\n - ' + failures.join('\n - '));
  process.exit(1);
}
