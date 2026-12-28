#!/usr/bin/env node
'use strict';

/**
 * New Star Basket — Stage 2.1 World Data, Dual Name Packs & PWA Verification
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

const storage = {};
const ctx = vm.createContext({
  window: {}, console, Math, Date, JSON, Object, Array, Number, String, Boolean, RegExp, isFinite,
  localStorage: {
    getItem: k => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: k => { delete storage[k]; }
  }
});
ctx.window = ctx;
ctx.NSB = { data: {}, core: {}, systems: {}, modules: {}, match: { modes: {} }, ui: { components: {}, screens: {}, modals: {} } };

const dataFiles = [
  'src/data/namepacks.js',
  'src/data/leagues.js',
  'src/data/clubs.js',
  'src/data/namepack_real.js',
  'src/data/items.js',
  'src/data/sponsors.js',
  'src/data/events.js',
  'src/core/gamestate.js'
];
for (const rel of dataFiles) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
}

const D = ctx.NSB.data;
const NP = D.namePacks;
const C = ctx.NSB.core;

console.log('Stage 2.1 World Data & Dual Name Pack Verification\n');

// 1. Countries, Divisions & Clubs Integrity
const playableCountries = D.getCountries(true);
check(playableCountries.length === 9, '9 playable European countries registered', playableCountries.map(c => c.id).join(','));
check(D.getCountries(false).length === 10, '10 total country entries (incl. roe)');
check(D.getWorldDivisions().length === 27, '27 world divisions registered');
check(Array.isArray(D.CLUBS) && D.CLUBS.length === 426, '426 domestic clubs loaded', D.CLUBS.length);
check(Array.isArray(D.GUEST_CLUBS) && D.GUEST_CLUBS.length === 12, '12 Rest-of-Europe guest clubs loaded', D.GUEST_CLUBS.length);

let sumDivClubs = 0;
const seenClubIds = new Set();
let dupClubIds = 0;
let countMismatch = [];
for (const div of D.WORLD_DIVISIONS) {
  const clubs = D.getWorldClubsByDivision(div.id);
  sumDivClubs += clubs.length;
  if (clubs.length !== div.teamCount) countMismatch.push(div.id + ':' + clubs.length + '!=' + div.teamCount);
  for (const c of clubs) {
    if (seenClubIds.has(c.id)) dupClubIds += 1;
    seenClubIds.add(c.id);
  }
}
check(countMismatch.length === 0, 'Every division club count matches teamCount spec', countMismatch.join(', '));
check(sumDivClubs === 426 && dupClubIds === 0, 'All 426 domestic clubs uniquely assigned to 27 divisions');

const euroLicenses = D.CLUBS.concat(D.GUEST_CLUBS).filter(c => c.euroLicense);
check(euroLicenses.length === 18, 'Exactly 18 EuroLeague core license clubs', euroLicenses.length);

// 2. Dual Name Packs & Resolution
const packs = NP.listPacks();
check(packs.length === 2 && packs[0].id === 'safe-default' && packs[1].id === 'real-names', 'Both built-in packs registered in order', packs.map(p => p.id).join(', '));
check(NP.getActivePackId() === 'safe-default', 'Fresh boot defaults to safe-default pack');
check(D.getWorldClub('esp-1-01').name === 'Madrid Blancos', 'Safe-default esp-1-01', D.getWorldClub('esp-1-01').name);
check(D.getWorldClub('ltu-1-01').name === 'Kaunas Greens', 'Safe-default ltu-1-01', D.getWorldClub('ltu-1-01').name);
check(D.getTeamById('bairro-alto').name === 'BC Bairro Alto', 'Safe-default legacy bairro-alto preserved');

// Switch to real-names
NP.setActivePackId('real-names');
check(D.getWorldClub('esp-1-01').name === 'Real Madrid', 'Real-names esp-1-01 resolves', D.getWorldClub('esp-1-01').name);
check(D.getWorldClub('ltu-1-01').name === 'Žalgiris Kaunas', 'Real-names ltu-1-01 resolves', D.getWorldClub('ltu-1-01').name);
check(D.getWorldClub('roe-guest-01').name === 'Maccabi Tel Aviv', 'Real-names guest Maccabi resolves', D.getWorldClub('roe-guest-01').name);
check(D.getCompetition('euroleague').name === 'Turkish Airlines EuroLeague', 'Real-names EuroLeague resolves', D.getCompetition('euroleague').name);
check(D.getDivision(1).name === 'Liga Betclic Masculina', 'Real-names legacy div 1 resolves', D.getDivision(1).name);
check(D.getTeamById('aguias-metro').name === 'SL Benfica', 'Real-names legacy club resolves', D.getTeamById('aguias-metro').name);

// 100% Real-Names Pack Coverage
const rp = NP.getPack('real-names');
const missingClubs = D.CLUBS.concat(D.GUEST_CLUBS).filter(c => !(rp.clubs && rp.clubs[c.id] && rp.clubs[c.id].name));
const missingDivs = D.WORLD_DIVISIONS.filter(d => !(rp.divisions && rp.divisions[d.id] && rp.divisions[d.id].name));
const missingComps = D.COMPETITIONS.filter(cp => !(rp.competitions && rp.competitions[cp.id] && rp.competitions[cp.id].name));
check(missingClubs.length === 0, '100% Real Names Pack coverage for all 438 clubs', missingClubs.map(c => c.id).slice(0, 5).join(','));
check(missingDivs.length === 0, '100% Real Names Pack coverage for all 27 divisions', missingDivs.map(d => d.id).join(','));
check(missingComps.length === 0, '100% Real Names Pack coverage for all competitions (' + D.COMPETITIONS.length + ')', missingComps.map(c => c.id).join(','));

// Custom Pack Export / Import / Clear Round-Trip
const tpl = NP.exportTemplatePack('real-names');
check(Object.keys(tpl.clubs).length === 438, 'exportTemplatePack exports all 438 world clubs', Object.keys(tpl.clubs).length);
tpl.clubs['esp-1-01'].name = 'Custom Madrid Test';
const imp = NP.importCustomPack(JSON.stringify(tpl));
check(imp.ok && D.getWorldClub('esp-1-01').name === 'Custom Madrid Test', 'importCustomPack activates custom overrides');
NP.clearCustomPack();
check(NP.getActivePackId() === 'safe-default' && D.getWorldClub('esp-1-01').name === 'Madrid Blancos', 'clearCustomPack reverts cleanly to safe-default');

// 3. Schedule Rules & World State Helpers
const compact = C.getDefaultScheduleRules('compact');
check(compact.domesticLegs === 1 && compact.autoDoubleMaxTeams === 10 && compact.euroLegs === 1 && compact.playoffMode === 'compact' && compact.quickSimPolicy === 'regular_only',
  'Compact Authentic default schedule rules match locked decisions');
const full = C.getDefaultScheduleRules('full');
check(full.domesticLegs === 2 && full.euroLegs === 2 && full.playoffMode === 'real', 'Full Authentic preset configured');
check(Object.keys(C.buildDefaultClubDivisionMap()).length === 426, 'buildDefaultClubDivisionMap populates all 426 domestic clubs');
check(Object.keys(C.buildDefaultClubRatings()).length === 438, 'buildDefaultClubRatings populates all 438 clubs');

// 4. PWA Service Worker Cache Coverage
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
const missingFromSw = scripts.filter(s => !sw.includes('./' + s));
check(missingFromSw.length === 0, 'All ' + scripts.length + ' index.html scripts are cached in sw.js', missingFromSw.join(', '));
check(!html.includes('tools/') && !sw.includes('tools/'), 'Node-only tools/ excluded from index.html and sw.js');

console.log('\n============================================================');
console.log('Stage 2.1 checks passed: ' + passed + ' | failed: ' + failures.length);
if (failures.length) {
  console.error('Failures:\n - ' + failures.join('\n - '));
  process.exit(1);
}
