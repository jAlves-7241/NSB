(function (NSB) {
  'use strict';

  var D = NSB.modules.romanceData;

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  var uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return (prefix || 'r') + '-' + Date.now().toString(36) + '-' + uidCounter + '-' + Math.floor(Math.random() * 9999);
  }

  function getSpectrumTier(spectrum) {
    var val = NSB.core.clamp(Number(spectrum) || 0, 0, 100);
    for (var i = 0; i < D.SPECTRUM_TIERS.length; i++) {
      var t = D.SPECTRUM_TIERS[i];
      if (val >= t.min && val <= t.max) return t;
    }
    return D.SPECTRUM_TIERS[2];
  }

  function fmt(template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, function (_, k) {
      return typeof vars[k] !== 'undefined' ? vars[k] : '';
    });
  }

  function ensureState(state) {
    if (!state) return null;
    if (!state.modules) state.modules = { enabled: { romance: false } };
    if (!state.modules.enabled) state.modules.enabled = { romance: false };
    if (typeof state.modules.enabled.romance === 'undefined') state.modules.enabled.romance = false;

    var isNewRomanceSlice = !state.modules.romance;
    if (isNewRomanceSlice) {
      state.modules.romance = {
        currentGirl: null,
        legacyMigrated: false,
        exes: [],
        pendingDrama: [], // { triggerRound, exId, type: 'blackmail' | 'tabloid_interview' }
        matchPool: [],
        matchPoolMode: 'balanced',
        actedThisRound: false,
        seenNames: [],
        seenSpecialIds: [],
        unlockedLightMoves: [], // deprecated legacy field (kept empty; now per-partner on girl.unlockedLightMoves)
        tempModifiers: [],      // [{ id, kind, emoji, label, effectText, mods, gamesLeft }]
        recentOutcomeKeys: [],  // rolling history so funny consequences don't repeat back-to-back
        stats: {
          dates: 0,
          romanticDates: 0,
          wildNights: 0,
          oneNightStands: 0,
          singleNights: 0,
          videosRecorded: 0,
          threesomes: 0,
          blackmailsSurvived: 0,
          leaks: 0,
          heartbreaks: 0
        }
      };
    }

    var rm = state.modules.romance;
    if (!Array.isArray(rm.exes)) rm.exes = [];
    rm.exes = rm.exes.filter(function (e) { return e && typeof e === 'object' && e.name; });
    // Remove accidental duplicate ex clones by name while preserving most recent record
    var seenExNames = {};
    rm.exes = rm.exes.filter(function (e) {
      if (seenExNames[e.name]) return false;
      seenExNames[e.name] = true;
      return true;
    });
    if (!Array.isArray(rm.pendingDrama)) rm.pendingDrama = [];
    if (!Array.isArray(rm.matchPool)) rm.matchPool = [];
    rm.matchPool = rm.matchPool.filter(function (m) { return m && typeof m === 'object' && m.id && m.name; });
    if (!Array.isArray(rm.seenNames)) rm.seenNames = [];
    if (!Array.isArray(rm.seenSpecialIds)) rm.seenSpecialIds = [];
    if (!Array.isArray(rm.unlockedLightMoves)) rm.unlockedLightMoves = [];
    if (!Array.isArray(rm.tempModifiers)) rm.tempModifiers = [];
    if (!Array.isArray(rm.recentOutcomeKeys)) rm.recentOutcomeKeys = [];
    if (!rm.stats || typeof rm.stats !== 'object') {
      rm.stats = {
        dates: 0, romanticDates: 0, wildNights: 0, oneNightStands: 0, singleNights: 0,
        videosRecorded: 0, threesomes: 0, blackmailsSurvived: 0, leaks: 0, heartbreaks: 0
      };
    }
    ['dates', 'romanticDates', 'wildNights', 'oneNightStands', 'singleNights', 'videosRecorded', 'threesomes', 'blackmailsSurvived', 'leaks', 'heartbreaks'].forEach(function (k) {
      if (!isFinite(Number(rm.stats[k]))) rm.stats[k] = 0;
    });

    if (rm.currentGirl && (typeof rm.currentGirl !== 'object' || !rm.currentGirl.name)) {
      rm.currentGirl = null;
    }
    if (rm.currentGirl) {
      if (!isFinite(Number(rm.currentGirl.spectrum))) rm.currentGirl.spectrum = 50;
      if (!rm.currentGirl.look || typeof rm.currentGirl.look !== 'object') {
        rm.currentGirl.look = { skinHex: '#F1C6A5', hairHex: '#3B2314', hairStyle: 'long_wavy', eyeHex: '#4A2C18', lipHex: '#D97B8A', accessory: 'none', outfitHex: '#EA580C' };
      }
      if (!Array.isArray(rm.currentGirl.secrets)) rm.currentGirl.secrets = [];
      if (!Array.isArray(rm.currentGirl.unlockedLightMoves)) rm.currentGirl.unlockedLightMoves = [];
      // One-time migration: move any old global unlockedLightMoves ONLY to the current partner
      if (rm.unlockedLightMoves && rm.unlockedLightMoves.length > 0) {
        rm.unlockedLightMoves.forEach(function (id) {
          if (rm.currentGirl.unlockedLightMoves.indexOf(id) === -1) {
            rm.currentGirl.unlockedLightMoves.push(id);
          }
        });
        rm.unlockedLightMoves = [];
      }
      ensureGirlProgression(rm.currentGirl);
    } else if (rm.unlockedLightMoves && rm.unlockedLightMoves.length > 0) {
      // Single save: clear legacy global list so the next partner starts fresh
      rm.unlockedLightMoves = [];
    }

    // One-time seamless migration ONLY for older v1 saves that had a plain partner name
    // before the Romance module existed (never resurrects an ex after a breakup!).
    if (!rm.legacyMigrated) {
      if (state.player && state.player.partner && state.player.partner.active && !rm.currentGirl) {
        var legacyName = state.player.partner.name;
        var alreadyEx = legacyName && rm.exes.some(function (e) { return e.name === legacyName; });
        if (!alreadyEx) {
          var upgraded = generateGirl({
            mode: 'balanced',
            forcedName: legacyName || undefined,
            skipRemember: true
          }, state);
          upgraded.metRound = state.player.partner.metRound || 1;
          rm.currentGirl = upgraded;
          if (upgraded.name && rm.seenNames.indexOf(upgraded.name) === -1) {
            rm.seenNames.unshift(upgraded.name);
          }
          state.player.partner.name = upgraded.name;
        } else {
          state.player.partner.active = false;
          state.player.partner.name = null;
          state.player.partner.metRound = 0;
        }
      }
      rm.legacyMigrated = true;
    }

    return rm;
  }

  function collectUsedIdentity(state) {
    var usedNames = {};
    var usedFirsts = {};
    var usedSpecials = {};
    if (!state || !state.modules || !state.modules.romance) {
      return { names: usedNames, firsts: usedFirsts, specials: usedSpecials };
    }
    var rm = state.modules.romance;
    function mark(name, spId, markFirst) {
      if (name) {
        usedNames[name] = true;
        if (markFirst) usedFirsts[String(name).split(' ')[0]] = true;
      }
      if (spId) usedSpecials[spId] = true;
    }
    if (rm.currentGirl) mark(rm.currentGirl.name, rm.currentGirl.specialId, true);
    (rm.exes || []).forEach(function (e) { mark(e.name, e.specialId, false); });
    (rm.matchPool || []).forEach(function (m) { mark(m.name, m.specialId, true); });
    (rm.seenNames || []).forEach(function (n) { usedNames[n] = true; });
    (rm.seenSpecialIds || []).forEach(function (sid) { usedSpecials[sid] = true; });
    return { names: usedNames, firsts: usedFirsts, specials: usedSpecials };
  }

  function rememberGeneratedGirl(state, girl) {
    if (!state || !girl || !state.modules || !state.modules.romance) return;
    var rm = state.modules.romance;
    if (!Array.isArray(rm.seenNames)) rm.seenNames = [];
    if (!Array.isArray(rm.seenSpecialIds)) rm.seenSpecialIds = [];
    if (girl.name && rm.seenNames.indexOf(girl.name) === -1) {
      rm.seenNames.unshift(girl.name);
      if (rm.seenNames.length > 90) rm.seenNames = rm.seenNames.slice(0, 90);
    }
    if (girl.specialId && rm.seenSpecialIds.indexOf(girl.specialId) === -1) {
      rm.seenSpecialIds.push(girl.specialId);
    }
  }

  function syncLegacyPartner(state) {
    if (!state || !state.player) return;
    var rm = (state.modules && state.modules.romance) || ensureState(state);
    if (!state.player.partner) state.player.partner = { active: false, name: null, metRound: 0 };
    if (rm && rm.currentGirl) {
      state.player.partner.active = true;
      state.player.partner.name = rm.currentGirl.name;
      state.player.partner.metRound = rm.currentGirl.metRound || (state.season ? state.season.round + 1 : 1);
    } else {
      state.player.partner.active = false;
      state.player.partner.name = null;
      state.player.partner.metRound = 0;
    }
  }

  function getGlobalRound(state) {
    if (!state || !state.season) return 1;
    var roundsPerSeason = (state.season.totalRounds && state.season.totalRounds > 0)
      ? Math.max(40, state.season.totalRounds)
      : 40;
    return ((state.season.number || 1) - 1) * roundsPerSeason + (state.season.round || 0) + 1;
  }

  /**
   * Generates a complete Girl profile with Good-Girl <-> Bad-Girl spectrum,
   * vivid physical description, profession, and SVG portrait parameters.
   * Guarantees non-repeating names & non-repeating special girls across the career!
   */
  function generateGirl(opts, state) {
    opts = opts || {};
    var mode = opts.mode || 'balanced';
    var used = collectUsedIdentity(state);
    var extraUsedNames = opts.excludeNames || {};
    var extraUsedFirsts = opts.excludeFirsts || {};

    function isSpecialAvailable(g) {
      return !used.specials[g.specialId] && !used.names[g.name] && !extraUsedNames[g.name];
    }

    // Chance to spawn one of the memorable Special Girls (never repeats if already met/seen!)
    if (mode === 'mature_actress') {
      var matures = D.SPECIAL_GIRLS.filter(function (g) { return g.isMatureActress && isSpecialAvailable(g); });
      if (matures.length && Math.random() < 0.72) {
        var spM = cloneSpecialGirl(pick(matures));
        rememberGeneratedGirl(state, spM);
        return spM;
      }
    } else if (!opts.forcedName && !opts.noSpecial) {
      var specialChance = mode === 'vip' ? 0.25 : (mode === 'nightlife' ? 0.14 : 0.07);
      if (Math.random() < specialChance) {
        var poolSp = D.SPECIAL_GIRLS.filter(function (g) {
          if (!isSpecialAvailable(g)) return false;
          if (mode === 'good') return g.spectrum <= 35;
          if (mode === 'nightlife' || mode === 'vip') return g.spectrum >= 65;
          return true;
        });
        if (poolSp.length) {
          var spPicked = cloneSpecialGirl(pick(poolSp));
          rememberGeneratedGirl(state, spPicked);
          return spPicked;
        }
      }
    }

    // Roll spectrum (0 = Pure Good-Girl, 100 = Ultra Bad-Girl / Caos VIP)
    var spectrum;
    if (typeof opts.spectrum === 'number') {
      spectrum = NSB.core.clamp(opts.spectrum, 0, 100);
    } else if (mode === 'good') {
      spectrum = randInt(4, 38);
    } else if (mode === 'nightlife') {
      spectrum = randInt(48, 94);
    } else if (mode === 'vip') {
      spectrum = randInt(62, 99);
    } else if (mode === 'mature_actress') {
      spectrum = randInt(82, 98);
    } else {
      spectrum = randInt(5, 95);
    }

    var tier = getSpectrumTier(spectrum);
    var isBad = spectrum >= 60;
    var isGood = spectrum <= 35;

    var isMatureActress = mode === 'mature_actress' ||
      (tier.id === 'chaos' && Math.random() < 0.35);

    // Pick strictly unique First + Last name (also avoiding repeated first names in current pool!)
    var name = opts.forcedName;
    if (!name) {
      var attempts = 0;
      while (attempts < 40) {
        var fn = pick(D.FIRST_NAMES);
        var ln = pick(D.LAST_NAMES);
        var candidate = fn + ' ' + ln;
        var firstConflict = attempts < 22 && (used.firsts[fn] || extraUsedFirsts[fn]);
        if (!used.names[candidate] && !extraUsedNames[candidate] && !firstConflict) {
          name = candidate;
          break;
        }
        attempts++;
      }
      if (!name) name = pick(D.FIRST_NAMES) + ' ' + pick(D.LAST_NAMES);
    }

    var age = isMatureActress ? randInt(35, 44) : (tier.id === 'chaos' ? randInt(23, 33) : randInt(19, 28));
    var profession = isMatureActress
      ? pick(['Atriz Matura de Cinema Adulto (+18)', 'Atriz Matura & Estrela +18', 'Lenda do Cinema Adulto (+18)'])
      : pick(D.PROFESSIONS_BY_TIER[tier.id] || D.PROFESSIONS_BY_TIER.sweet);

    var skin = pick(D.SKIN_TONES);
    var hairPool = D.HAIR_COLORS.filter(function (h) { return !h.badBias || isBad; });
    var hairColor = pick(hairPool);
    var hairStyle = pick(D.HAIR_STYLES);
    var eyes = pick(D.EYE_COLORS);
    var height = pick(D.HEIGHTS);
    var build = isBad ? pick(D.BUILDS_BAD) : pick(D.BUILDS_GOOD);
    var detail = isGood ? pick(D.DETAILS_GOOD) : (isBad ? pick(D.DETAILS_BAD) : pick(D.DETAILS_MID));

    var outfitColors = isGood
      ? ['#16A34A', '#2563EB', '#0EA5E9', '#D97706']
      : (isBad ? ['#DC2626', '#18181B', '#9333EA', '#BE123C'] : ['#EA580C', '#0D9488', '#7C3AED']);

    var introWord = isMatureActress
      ? 'Mulherão experiente de ' + age + ' anos'
      : (hairColor.id === 'blonde' || hairColor.id === 'platinum'
        ? 'Loira de ' + age + ' anos'
        : (hairColor.id === 'ginger' ? 'Ruiva de ' + age + ' anos' : 'Morena de ' + age + ' anos'));

    var physicalDesc = introWord + ', cabelo ' + hairColor.label + ' ' + hairStyle.label + ', ' +
      eyes.label + ', ' + skin.label + ', ' + height + ', ' + build + ', com ' + detail.text + '.';

    var shortDesc = (hairColor.id === 'blonde' || hairColor.id === 'platinum' ? 'loira' : (hairColor.id === 'ginger' ? 'ruiva' : 'morena')) +
      ' de ' + eyes.label;

    var generated = {
      id: uid('girl'),
      name: name,
      age: age,
      spectrum: spectrum,
      tierId: tier.id,
      profession: profession,
      isMatureActress: isMatureActress,
      height: height,
      physicalDesc: physicalDesc,
      shortDesc: shortDesc,
      quirk: tier.vibe,
      look: {
        skinHex: skin.hex,
        hairHex: hairColor.hex,
        hairStyle: hairStyle.id,
        eyeHex: eyes.hex,
        lipHex: detail.lipHex,
        accessory: detail.accessory,
        outfitHex: pick(outfitColors)
      },
      metRound: 1,
      secrets: [], // [{ type, label, severity, round }]
      unlockedLightMoves: [] // per-partner unlocked light moves!
    };

    if (!opts.skipRemember) {
      rememberGeneratedGirl(state, generated);
    }
    return generated;
  }

  function cloneSpecialGirl(template) {
    var tier = getSpectrumTier(template.spectrum);
    return {
      id: uid('sp'),
      specialId: template.specialId,
      name: template.name,
      age: template.age,
      spectrum: template.spectrum,
      tierId: tier.id,
      profession: template.profession,
      isMatureActress: Boolean(template.isMatureActress),
      height: template.height,
      physicalDesc: template.physicalDesc,
      shortDesc: template.isMatureActress ? 'atriz matura famosa' : 'beldade VIP',
      quirk: template.quirk,
      look: Object.assign({}, template.look),
      metRound: 1,
      secrets: [],
      unlockedLightMoves: []
    };
  }

  function ensureGirlProgression(girl) {
    if (!girl || typeof girl !== 'object') return girl;
    if (!isFinite(Number(girl.intimacy))) {
      girl.intimacy = NSB.core.clamp(Math.round(14 + (Number(girl.spectrum) || 50) * 0.16), 10, 35);
    } else {
      girl.intimacy = NSB.core.clamp(Math.round(girl.intimacy), 0, 100);
    }
    if (!girl.bdsmRole || !D.BDSM_ROLES || !D.BDSM_ROLES[girl.bdsmRole]) {
      girl.bdsmRole = 'vanilla';
    }
    if (!isFinite(Number(girl.bdsmTier))) girl.bdsmTier = 0;
    girl.bdsmTier = NSB.core.clamp(Math.round(girl.bdsmTier), 0, 3);
    if (!isFinite(Number(girl.bdsmSessions))) girl.bdsmSessions = 0;
    if (typeof girl.safeword === 'undefined') girl.safeword = null;
    if (typeof girl.activeBet === 'undefined') girl.activeBet = null;
    if (!Array.isArray(girl.unlockedLightMoves)) girl.unlockedLightMoves = [];

    // Remap legacy unlocked IDs cleanly onto the 5 streamlined seduction pillars
    var validIds = D.BEDROOM_EXPERIMENTS.map(function (e) { return e.id; });
    var remapped = [];
    girl.unlockedLightMoves.forEach(function (id) {
      var mapped = id === 'roleplay-jersey' ? 'roleplay-uniform' : (id === 'kitchen-counter' ? 'steamy-shower' : id);
      if (validIds.indexOf(mapped) !== -1 && remapped.indexOf(mapped) === -1) {
        remapped.push(mapped);
      }
    });
    girl.unlockedLightMoves = remapped;
    return girl;
  }

  function addIntimacy(girl, amount) {
    if (!girl || !amount) return 0;
    ensureGirlProgression(girl);
    var before = girl.intimacy;
    girl.intimacy = NSB.core.clamp(girl.intimacy + amount, 0, 100);
    return girl.intimacy - before;
  }

  function applyMatchModifier(state, modId) {
    if (!modId || !D.MATCH_MODIFIERS || !D.MATCH_MODIFIERS[modId]) return null;
    var rm = ensureState(state);
    var tpl = D.MATCH_MODIFIERS[modId];
    var copy = {
      id: tpl.id,
      kind: tpl.kind,
      emoji: tpl.emoji,
      label: tpl.label,
      effectText: tpl.effectText,
      mods: Object.assign({}, tpl.mods),
      gamesLeft: tpl.gamesLeft || 1
    };
    rm.tempModifiers = rm.tempModifiers.filter(function (m) { return m.id !== copy.id; });
    rm.tempModifiers.unshift(copy);
    if (rm.tempModifiers.length > 4) rm.tempModifiers = rm.tempModifiers.slice(0, 4);
    return copy;
  }

  function pickFreshOutcome(state, list) {
    if (!list || !list.length) return null;
    var rm = ensureState(state);
    var recent = rm.recentOutcomeKeys || [];
    var fresh = list.filter(function (item) {
      return !item.key || recent.indexOf(item.key) === -1;
    });
    var chosen = pick(fresh.length ? fresh : list);
    if (chosen && chosen.key) {
      rm.recentOutcomeKeys.unshift(chosen.key);
      if (rm.recentOutcomeKeys.length > 40) rm.recentOutcomeKeys = rm.recentOutcomeKeys.slice(0, 40);
    }
    return chosen;
  }

  function maybePublishNews(state, outcome) {
    if (!outcome || !outcome.newsText) return false;
    var shouldPublish = outcome.hitPress === true ||
      (outcome.hitPress !== false && typeof outcome.pressChance === 'number' && Math.random() < outcome.pressChance);
    if (shouldPublish) {
      NSB.core.addNews(state, outcome.emoji || '📰', outcome.newsText);
      return true;
    }
    return false;
  }

  function addSecret(girl, type, label, severity, round) {
    if (!girl) return;
    if (!Array.isArray(girl.secrets)) girl.secrets = [];
    girl.secrets.push({
      id: uid('sec'),
      type: type,
      label: label,
      severity: severity || 2,
      round: round || 1
    });
  }

  function refreshDatingPool(state, mode) {
    var rm = ensureState(state);
    var m = mode || rm.matchPoolMode || 'balanced';
    rm.matchPoolMode = m;

    var pool = [];
    var batchNames = {};
    var batchFirsts = {};

    // Ensure nice variety across the Good <-> Bad spectrum in balanced mode
    var modes = m === 'balanced'
      ? ['good', 'balanced', 'nightlife']
      : (m === 'nightlife' ? ['nightlife', 'vip', 'nightlife'] : ['good', 'good', 'balanced']);

    for (var i = 0; i < 3; i++) {
      var g = generateGirl({
        mode: modes[i],
        excludeNames: batchNames,
        excludeFirsts: batchFirsts
      }, state);
      batchNames[g.name] = true;
      batchFirsts[String(g.name).split(' ')[0]] = true;
      pool.push(g);
    }

    rm.matchPool = pool;
    return pool;
  }

  function startDating(state, girl, sourceLabel) {
    var rm = ensureState(state);
    girl.metRound = state.season ? state.season.round + 1 : 1;
    girl.secrets = girl.secrets || [];
    // Always start fresh per partner — tricks, intimacy & BDSM dynamic do NOT carry over!
    girl.unlockedLightMoves = [];
    girl.intimacy = NSB.core.clamp(Math.round(14 + (Number(girl.spectrum) || 50) * 0.16), 10, 35);
    girl.bdsmRole = 'vanilla';
    girl.bdsmTier = 0;
    girl.bdsmSessions = 0;
    girl.safeword = null;
    girl.activeBet = null;
    rm.pendingBetPayoff = null;
    rm.currentGirl = girl;
    syncLegacyPartner(state);

    // Boost personal happiness upon starting a new romance
    state.player.relations.personal = NSB.core.clamp(Math.max(state.player.relations.personal + 16, 62), 0, 100);

    var tier = getSpectrumTier(girl.spectrum);
    var headlines = D.DATING_START_HEADLINES[tier.id] || D.DATING_START_HEADLINES.sweet;
    var newsMsg = fmt(pick(headlines), {
      player: state.player.name,
      name: girl.name,
      profession: girl.profession
    });

    var deltas = [{ label: '+16 Pessoal', good: true }];

    // Instant side effects based on who you're dating!
    if (girl.isMatureActress) {
      state.player.relations.fans = NSB.core.clamp(state.player.relations.fans + 14, 0, 100);
      state.player.relations.team = NSB.core.clamp(state.player.relations.team + 8, 0, 100);
      state.player.relations.coach = NSB.core.clamp(state.player.relations.coach - 8, 0, 100);
      deltas.push({ label: '+14 Adeptos', good: true }, { label: '+8 Equipa', good: true }, { label: '-8 Treinador', good: false });
    } else if (girl.spectrum >= 75) {
      state.player.relations.fans = NSB.core.clamp(state.player.relations.fans + 7, 0, 100);
      state.player.relations.coach = NSB.core.clamp(state.player.relations.coach - 4, 0, 100);
      deltas.push({ label: '+7 Adeptos', good: true }, { label: '-4 Treinador', good: false });
    } else if (girl.spectrum <= 22) {
      state.player.relations.coach = NSB.core.clamp(state.player.relations.coach + 6, 0, 100);
      deltas.push({ label: '+6 Treinador', good: true });
    }

    NSB.core.addNews(state, tier.emoji, newsMsg);
    rm.matchPool = [];

    return {
      ok: true,
      emoji: tier.emoji,
      title: 'Novo Romance: ' + girl.name + '!',
      text: (sourceLabel ? sourceLabel + ' ' : '') + 'Agora estás oficialmente a namorar com ' + girl.name +
        ' (' + girl.profession + ' · ' + tier.label + ' ' + tier.emoji + ')! ' + girl.quirk,
      deltas: deltas,
      girl: girl
    };
  }

  function archiveBreakup(state, reason, customNews) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return null;

    var globalR = getGlobalRound(state);
    var exRecord = {
      id: girl.id,
      name: girl.name,
      age: girl.age,
      spectrum: girl.spectrum,
      tierId: girl.tierId,
      profession: girl.profession,
      isMatureActress: girl.isMatureActress,
      physicalDesc: girl.physicalDesc,
      look: girl.look,
      secrets: (girl.secrets || []).slice(),
      reason: reason, // 'gentle' | 'cold' | 'neglect' | 'cheated'
      endedGlobalRound: globalR,
      dramaTriggered: false
    };

    rm.exes.unshift(exRecord);
    if (rm.exes.length > 12) {
      var removedExIds = rm.exes.slice(12).map(function (e) { return e.id; });
      rm.exes = rm.exes.slice(0, 12);
      if (Array.isArray(rm.pendingDrama) && removedExIds.length) {
        rm.pendingDrama = rm.pendingDrama.filter(function (d) { return removedExIds.indexOf(d.exId) === -1; });
      }
    }
    rm.stats.heartbreaks += 1;
    rm.currentGirl = null;
    if (state.player && state.player.partner) {
      state.player.partner.active = false;
      state.player.partner.name = null;
      state.player.partner.metRound = 0;
    }
    syncLegacyPartner(state);

    rm.pendingBetPayoff = null;
    // Clear any stale pending couple dilemma or BDSM bet payoff for the ex you just broke up with
    if (state.pendingEvent && state.pendingEvent.providerId === 'romance' &&
        state.pendingEvent.event &&
        (state.pendingEvent.event.kind === 'couple_custom' || state.pendingEvent.event.kind === 'bdsm_bet_payoff')) {
      state.pendingEvent = null;
    }

    // Schedule hilarious blackmail / tabloid revenge if there are secrets OR she's spicy & mad!
    var hasSecrets = exRecord.secrets.length > 0;
    var isAngry = reason === 'cold' || reason === 'cheated' || reason === 'neglect';
    var blackmailChance = 0;

    if (hasSecrets) {
      blackmailChance = (reason === 'cheated' ? 0.95 : (reason === 'cold' ? 0.80 : (reason === 'neglect' ? 0.65 : 0.30)));
      if (exRecord.spectrum >= 65) blackmailChance = Math.min(0.98, blackmailChance + 0.18);
    } else if (isAngry && exRecord.spectrum >= 60) {
      blackmailChance = 0.50;
    }

    if (Math.random() < blackmailChance) {
      rm.pendingDrama.push({
        id: uid('drama'),
        exId: exRecord.id,
        type: hasSecrets ? 'blackmail' : 'tabloid_interview',
        triggerRound: globalR + randInt(2, 4)
      });
    }

    if (customNews) {
      NSB.core.addNews(state, '💔', customNews);
    }

    return exRecord;
  }

  // =========================================================================
  // INTERACTIVE ACTIONS (Called from Romance UI)
  // =========================================================================

  function approachCandidate(state, candidateId, intent) {
    var rm = ensureState(state);
    var girl = rm.matchPool.find(function (g) { return g.id === candidateId; });
    if (!girl) return { ok: false, msg: 'Perfil já não está disponível.' };

    var p = state.player;
    var costCash = intent === 'ons' ? 35 : 25;
    if (p.cash < costCash) return { ok: false, msg: 'Saldo insuficiente: precisas de €' + costCash + ' (tens €' + p.cash + ').' };
    if (p.energy < 14) return { ok: false, msg: 'Energia baixa: precisas de pelo menos 14%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };

    p.cash -= costCash;
    rm.actedThisRound = true;

    if (intent === 'ons') {
      var onsOutcome = executeOneNightStand(state, girl);
      rm.matchPool = rm.matchPool.filter(function (g) { return g.id !== girl.id; });
      return onsOutcome;
    }

    // Trying to start a relationship: VIP / Chaos girls check your star power/lifestyle a bit!
    var stars = NSB.core.getStarRating(state);
    var lifestyle = NSB.core.getLifestyleLevel(state);
    var charmScore = 0.72 + (stars * 0.04) + (lifestyle * 0.02) + (p.relations.fans * 0.002);
    if (girl.spectrum >= 85) charmScore -= 0.16;
    var accepted = Math.random() < NSB.core.clamp(charmScore, 0.48, 0.96);

    if (!accepted) {
      p.energy = NSB.core.clamp(p.energy - 6, 5, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal - 4, 0, 100);
      rm.matchPool = rm.matchPool.filter(function (g) { return g.id !== girl.id; });
      var rejMsg = girl.isMatureActress
        ? girl.name + ' sorriu com charme e deu-te uma palmadinha na cara: "És giro, querido, mas volta quando tiveres mais fama ou um carro melhor!"'
        : girl.name + ' disse que o encontro foi simpático, mas que neste momento "está focada nos projetos dela". Levaste tampa com elegância!';
      NSB.core.addNews(state, '😅', 'Tampa romântica: ' + state.player.name + ' tentou a sorte com ' + girl.name + ', mas ficou em "visto".');
      return {
        ok: true,
        emoji: '😅',
        title: 'Levaste Tampa!',
        text: rejMsg,
        deltas: [{ label: '-€' + costCash, good: false }, { label: '-6⚡', good: false }, { label: '-4 Pessoal', good: false }]
      };
    }

    p.energy = NSB.core.clamp(p.energy - 6, 5, 100);
    rm.stats.dates += 1;
    var res = startDating(state, girl, 'O encontro correu às mil maravilhas!');
    res.deltas.unshift({ label: '-€' + costCash, good: false }, { label: '-6⚡', good: false });
    return res;
  }

  function executeOneNightStand(state, girl) {
    var rm = ensureState(state);
    var p = state.player;
    rm.stats.oneNightStands += 1;

    var recent = rm.recentOutcomeKeys || [];
    var freshPool = D.ONE_NIGHT_OUTCOMES.filter(function (o) {
      return !o.key || recent.indexOf(o.key) === -1;
    });
    var chosen = NSB.systems.event.pickWeightedOutcome(freshPool.length ? freshPool : D.ONE_NIGHT_OUTCOMES);
    if (chosen && chosen.key) {
      rm.recentOutcomeKeys.unshift(chosen.key);
      if (rm.recentOutcomeKeys.length > 40) rm.recentOutcomeKeys = rm.recentOutcomeKeys.slice(0, 40);
    }

    var deltas = NSB.systems.event.applyGenericEffects(state, chosen.effects || {});
    if (chosen.modifierId) {
      var appliedOnsMod = applyMatchModifier(state, chosen.modifierId);
      if (appliedOnsMod) {
        deltas.push({
          label: appliedOnsMod.emoji + ' Próx. Jogo: ' + appliedOnsMod.effectText,
          good: appliedOnsMod.kind === 'buff'
        });
      }
    }

    var vars = {
      player: p.name,
      name: girl.name,
      shortDesc: girl.shortDesc || 'misteriosa acompanhante'
    };
    var text = fmt(chosen.text, vars);
    var leakedOns = maybePublishNews(state, {
      emoji: chosen.emoji,
      hitPress: chosen.hitPress,
      pressChance: chosen.pressChance,
      newsText: chosen.newsText ? fmt(chosen.newsText, vars) : null
    });

    return {
      ok: true,
      emoji: chosen.emoji,
      title: chosen.title,
      text: text,
      deltas: deltas,
      pressStatus: leakedOns ? 'press' : 'private',
      offersRelationship: Boolean(chosen.offersRelationship && !rm.currentGirl),
      offeredGirl: chosen.offersRelationship ? girl : null
    };
  }

  function performActivity(state, activityId) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Não tens namorada neste momento!' };

    var act = D.DATE_ACTIVITIES.find(function (a) { return a.id === activityId; });
    if (!act) return { ok: false, msg: 'Atividade inválida.' };

    var p = state.player;
    if (p.cash < act.costCash) return { ok: false, msg: 'Saldo insuficiente: precisas de €' + act.costCash + ' (tens €' + p.cash + ').' };
    if (act.costEnergy > 0 && p.energy < act.costEnergy + 5) return { ok: false, msg: 'Energia baixa: precisas de pelo menos ' + (act.costEnergy + 5) + '%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };

    p.cash -= act.costCash;
    if (act.costEnergy > 0) p.energy = NSB.core.clamp(p.energy - act.costEnergy, 5, 100);
    rm.actedThisRound = true;
    rm.stats.dates += 1;

    var spec = girl.spectrum;
    var gRound = getGlobalRound(state);
    var outcome = resolveCoupleActivity(state, girl, act, spec, gRound);

    var deltas = NSB.systems.event.applyGenericEffects(state, outcome.effects || {});
    if (act.costCash > 0) deltas.unshift({ label: '-€' + act.costCash, good: false });
    if (act.costEnergy > 0) {
      var effEnergy = (outcome.effects && typeof outcome.effects.energy === 'number') ? outcome.effects.energy : 0;
      if (effEnergy === 0) {
        deltas.push({ label: '-' + act.costEnergy + '⚡', good: false });
      } else {
        deltas.unshift({ label: '-' + act.costEnergy + '⚡ custo', good: false });
      }
    }
    if (outcome.intimacyGain) {
      var intGained = addIntimacy(girl, outcome.intimacyGain);
      if (intGained > 0) deltas.push({ label: '+' + intGained + ' Intimidade 🔥', good: true });
    }
    if (outcome.secretAdded) {
      addSecret(girl, outcome.secretAdded.type, outcome.secretAdded.label, outcome.secretAdded.severity, gRound);
      deltas.push({ label: '📹 Segredo Guardado!', good: false });
    }
    if (outcome.modifierId) {
      var appliedModAct = applyMatchModifier(state, outcome.modifierId);
      if (appliedModAct) {
        deltas.push({
          label: appliedModAct.emoji + ' Próx. Jogo: ' + appliedModAct.effectText,
          good: appliedModAct.kind === 'buff'
        });
      }
    }

    var leakedAct = maybePublishNews(state, outcome);
    return {
      ok: true,
      emoji: outcome.emoji,
      title: outcome.title,
      text: outcome.text,
      deltas: deltas,
      pressStatus: leakedAct ? 'press' : 'private'
    };
  }

  function resolveCoupleActivity(state, girl, act, spec, gRound) {
    var rm = ensureState(state);
    var p = state.player;
    var name = girl.name;
    var roll = Math.random();

    // --- 1. JANTAR / ESCAPADINHA ROMÂNTICA ---
    if (act.id === 'candle-dinner') {
      rm.stats.romanticDates += 1;
      if (spec <= 45) {
        return {
          emoji: '🕯️',
          title: 'Jantar & Escapadinha de Sonho!',
          text: 'Vinho tinto, velas e conversa sem pressas com ' + name + '. A confiança entre vocês disparou — ela sussurrou-te à saída que "esta noite não tem hora para acabar".',
          effects: { personal: 18, coach: 2 },
          intimacyGain: 12,
          pressChance: 0.20,
          newsText: '🕯️ Romantismo puro: ' + p.name + ' e ' + name + ' derreteram o restaurante num jantar à luz das velas.'
        };
      }
      return pickFreshOutcome(state, [
        {
          key: 'din-bad-melt',
          emoji: '🍷',
          title: 'Bad-Girl Sem Filtro à Mesa!',
          text: 'Dois copos de vinho tinto chegaram para ' + name + ' largar o telemóvel, deslizar o pé por baixo da toalha e avisar-te que a sobremesa ia ser no quarto!',
          effects: { personal: 18, fans: 3 },
          intimacyGain: 12,
          hitPress: false
        },
        {
          key: 'din-escape-taxi',
          emoji: '🔥',
          title: 'Fuga Antes da Sobremesa!',
          text: name + ' olhou para ti por cima do copo, mordeu o lábio e puxou-te pelo braço para o táxi antes sequer de chegar o café!',
          effects: { personal: 16, energy: -4, fans: 3 },
          intimacyGain: 14,
          pressChance: 0.25,
          newsText: '😏 Empregados juram que ' + p.name + ' e ' + name + ' deixaram a sobremesa intacta antes de desaparecerem de táxi.'
        }
      ]);
    }

    // --- 2. SOFÁ, MIMOS & RECARGA ---
    if (act.id === 'sofa-cuddles') {
      rm.stats.romanticDates += 1;
      if (girl.isMatureActress && roll < 0.5) {
        return {
          emoji: '🎬',
          title: 'Crítica Técnica no Sofá!',
          text: 'Tentaram ver um filme romântico, mas ' + name + ' passou o serão a gozar com a iluminação e a dar-te dicas "de bastidores" enquanto te fazia massagem nas costas. Descansaste a valer!',
          effects: { energy: 16, personal: 12 },
          intimacyGain: 7,
          hitPress: false
        };
      }
      return {
        emoji: '🍿',
        title: 'Sofá, Manta & Recarga!',
        text: 'Zero dramas, manta partilhada e ' + name + ' encostada ao teu peito. Recuperaste as pernas e reforçaste a cumplicidade!',
        effects: { energy: 18, personal: 11, coach: 2 },
        intimacyGain: 6,
        hitPress: false
      };
    }

    // --- 3. NOITE NO QUARTO (NORMAL · 0% SEGREDOS · PRIVADO · EVOLUI COM ESTA NAMORADA!) ---
    if (act.id === 'romantic-bedroom') {
      rm.stats.romanticDates += 1;
      ensureGirlProgression(girl);
      var unlocked = girl.unlockedLightMoves || [];

      if (unlocked.length > 0 && Math.random() < 0.72) {
        var moveId = pick(unlocked);
        if (moveId === 'new-lingerie') {
          return {
            emoji: '👙',
            title: 'Quarto + Lingerie Favorita Dela!',
            text: name + ' apareceu no quarto só de renda preta, ligas e saltos altos — o teu ponto fraco oficial com ela! Paixão sem pressas, zero câmaras e sorriso de campeão até de manhã.',
            effects: { personal: 24 },
            intimacyGain: 10,
            modifierId: Math.random() < 0.45 ? 'post-night-glow' : null,
            hitPress: false
          };
        }
        if (moveId === 'roleplay-uniform') {
          return {
            emoji: '👩‍⚕️',
            title: 'Quarto + Roleplay de Vocês Dois!',
            text: name + ' vestiu a tua camisola do clube (sem nada por baixo) e entrou no jogo de provocações que já é tradição vossa! Divertido, quente e 100% seguro.',
            effects: { personal: 22, coach: 1 },
            intimacyGain: 10,
            hitPress: false
          };
        }
        if (moveId === 'blindfold-senses') {
          return {
            emoji: '🎀',
            title: 'Quarto + Venda de Seda & Gelo!',
            text: 'Entre lençóis quentes, ' + name + ' puxou a venda de seda e brincou contigo sem pressa! Intimidade ao rubro e 0% risco de tabloides.',
            effects: { personal: 23 },
            intimacyGain: 10,
            hitPress: false
          };
        }
        if (moveId === 'tantric-massage') {
          return {
            emoji: '💆‍♀️',
            title: 'Quarto + Massagem Corpo-a-Corpo!',
            text: name + ' espalhou óleo quente devagarinho até transformar a massagem numa noite inesquecível! Corpo solto, mente leve e tudo entre quatro paredes.',
            effects: { personal: 22, energy: 8 },
            intimacyGain: 10,
            modifierId: Math.random() < 0.45 ? 'zen-legs' : null,
            hitPress: false
          };
        }
        if (moveId === 'steamy-shower') {
          return {
            emoji: '🚿',
            title: 'Quarto + Duche Escaldante!',
            text: 'Começaram na cama, passaram para o vapor do chuveiro e acabaram encostados ao balcão da cozinha às gargalhadas! 100% privado.',
            effects: { personal: 22, energy: 3 },
            intimacyGain: 10,
            hitPress: false
          };
        }
      }

      if (girl.bdsmTier >= 2 && girl.bdsmRole === 'girl_dom') {
        return {
          emoji: '🌹',
          title: 'Quarto Romântico (Com Toque de Chefe!)',
          text: 'Mesmo numa noite calma sem chicotes nem segredos, ' + name + ' não resistiu a puxar-te pelo colarinho para a cama com ar mandão antes de se derreter nos teus braços!',
          effects: { personal: 21 },
          intimacyGain: 10,
          hitPress: false
        };
      }
      if (girl && girl.isMatureActress) {
        return {
          emoji: '🌹',
          title: 'Intimidade Sem Câmaras!',
          text: name + ' desligou os telemóveis, tirou o vestido devagar e sussurrou: "Sem holofotes nem guião, és mil vezes melhor." Noite intensa e 100% segura!',
          effects: { personal: 21, coach: 2 },
          intimacyGain: 10,
          hitPress: false
        };
      }
      return {
        emoji: '🌹',
        title: 'Noite Quente & Segura a Dois!',
        text: 'Porta trancada, luz baixa e química pura com ' + name + '. Sem câmaras, sem escândalos e com a relação e a intimidade a subir em flecha!',
        effects: { personal: 20, coach: 1 },
        intimacyGain: 9,
        hitPress: false
      };
    }

    // --- 4. FILA VIP DO PAVILHÃO ---
    if (act.id === 'vip-court-seat') {
      rm.stats.romanticDates += 1;
      if (girl.bdsmRole === 'girl_dom' && girl.bdsmTier >= 2) {
        return {
          emoji: '👠',
          title: 'Aviso da Dominatrix na Fila VIP!',
          text: name + ' sentou-se de perna cruzada e salto alto na 1.ª fila e mandou-te SMS ao intervalo: "Se falhares mais um lance livre, hoje à noite vais saber o que é disciplina!" Jogaste com o coração a mil!',
          effects: { personal: 18, fans: 12, coach: -2 },
          intimacyGain: 8,
          modifierId: 'adrenaline-rush',
          pressChance: 0.65,
          newsText: '🔥 ' + name + ' deu nas vistas na fila VIP a olhar fixamente para ' + p.name + ' o jogo inteiro!'
        };
      }
      if (girl && girl.isMatureActress) {
        return {
          emoji: '📺',
          title: 'Câmaras em Pânico na Bancada!',
          text: 'Assim que ' + name + ' se sentou na fila VIP, o realizador da TV deixou a câmara nela 40 segundos seguidos! O comentador engasgou-se em direto e metade do pavilhão pediu selfies.',
          effects: { personal: 15, fans: 15, team: 6, coach: -7 },
          intimacyGain: 6,
          hitPress: true,
          newsText: '📺 VIRAL! Presença da estrela ' + name + ' na fila VIP roubou o protagonismo ao aquecimento de ' + p.name + '!'
        };
      }
      if (spec >= 65) {
        return {
          emoji: '📣',
          title: 'Show Provocador na Bancada!',
          text: name + ' apareceu com a tua camisola recortada e atirou beijos provocadores para a câmara gigante. O balneário ficou em delírio!',
          effects: { personal: 14, fans: 12, coach: -3 },
          intimacyGain: 6,
          hitPress: true,
          newsText: '🔥 ' + name + ' incendiou a bancada VIP a apoiar ' + p.name + '!'
        };
      }
      return {
        emoji: '👏',
        title: 'Apoio Incondicional!',
        text: name + ' levou um cartaz feito à mão com o teu número e aplaudiu cada cesto de pé. O treinador e os adeptos adoraram!',
        effects: { personal: 14, fans: 8, team: 5, coach: 4 },
        intimacyGain: 6,
        pressChance: 0.55,
        newsText: '❤️ Momento fofo: ' + name + ' apoiou ' + p.name + ' da primeira fila com um cartaz artesanal!'
      };
    }

    // --- 5. GRAVAR VÍDEO +18 CASEIRO ---
    if (act.id === 'record-adult-video') {
      rm.stats.wildNights += 1;
      if (spec < 30 && (girl.intimacy || 0) < 55 && p.relations.personal < 82) {
        return {
          emoji: '🙅‍♀️',
          title: '"Ainda Não Tens Essa Confiança!"',
          text: name + ' tapou a lente do telemóvel e riu-se: "Primeiro aumenta a intimidade comigo, campeão — não vou fazer filmes +18 com um desconhecido!"',
          effects: { personal: -8 },
          hitPress: false
        };
      }

      rm.stats.videosRecorded += 1;
      return pickFreshOutcome(state, [
        {
          key: 'vid-pro-shot',
          emoji: '🎬',
          title: girl.isMatureActress ? 'Realização Nível Óscar +18!' : 'Luz Vermelha, Lingerie & Ação!',
          text: name + ' vestiu lingerie transparente, alinhou o tripé e deu um espetáculo proibido digno de cinema adulto! Guardaste o ficheiro numa pasta chamada "Defesa_Zona_2-3.mp4".',
          effects: { personal: 22 },
          intimacyGain: 12,
          secretAdded: { type: 'tape', label: 'Vídeo +18 escaldante gravado com ' + name, severity: 3 },
          hitPress: false
        },
        {
          key: 'vid-cloud-scare',
          emoji: '☁️',
          title: 'Susto na Nuvem do Clube!',
          text: 'O vídeo com ' + name + ' estava escaldante até reparares que o telemóvel ia fazer backup automático para a conta partilhada do tablet tático! Cancelaste aos 98% com batimentos a 200 bpm!',
          effects: { personal: 15, energy: -6, coach: -3 },
          intimacyGain: 8,
          secretAdded: { type: 'tape', label: 'Vídeo +18 quase enviado para a cloud do clube', severity: 3 },
          pressChance: 0.40,
          newsText: '💻 O técnico de vídeo do clube ficou confuso ao ver um ficheiro "NAO_ABRIR_URGENTE.mp4" cancelado a 98%.'
        },
        {
          key: 'vid-ceiling-fail',
          emoji: '🎞️',
          title: '11 Minutos de Áudio Proibido + Teto!',
          text: 'A meio da cena mais intensa, o tripé tombou para trás — ficaram com 11 minutos de planos do candeeiro acompanhados por gemidos e comentários embaraçosos! Choraram a rir a rever!',
          effects: { personal: 19 },
          intimacyGain: 10,
          secretAdded: { type: 'tape', label: 'Áudio comprometedor da gravação caseira', severity: 2 },
          hitPress: false
        }
      ]);
    }

    // --- 6. NOITE A TRÊS (MÉNAGE) ---
    if (act.id === 'invite-third-person') {
      rm.stats.wildNights += 1;

      if (spec < 35 && (girl.intimacy || 0) < 65) {
        return {
          emoji: '🥶',
          title: 'Direto Para o Sofá!',
          text: 'Sugeriste trazer uma 3.ª pessoa e ' + name + ' gelou-te com o olhar: "Queres jogar 2 contra 1? Vai treinar para o pavilhão — hoje dormes no sofá!"',
          effects: { personal: -16, energy: 4 },
          hitPress: false
        };
      }

      rm.stats.threesomes += 1;
      var thirdFriend = generateGirl({ mode: 'nightlife', noSpecial: true }, state);

      return pickFreshOutcome(state, [
        {
          key: 'thr-hotel-legend',
          emoji: '🥂',
          title: 'Suite Presidencial Sem Travões!',
          text: name + ' ligou à amiga ' + thirdFriend.name + ' (' + thirdFriend.shortDesc + ')! Champanhe, lingerie por todo o quarto e três rounds seguidos — acordaste com sorriso de rei mas mal consegues andar direito!',
          effects: { personal: 24, energy: -8, team: 5 },
          intimacyGain: 14,
          modifierId: 'cant-walk',
          secretAdded: { type: 'third_party', label: 'Noite a três sem travões com ' + name + ' e ' + thirdFriend.name, severity: 3 },
          pressChance: 0.25,
          newsText: '🥂 Rumor VIP: ' + p.name + ' foi visto numa suite de hotel com ' + name + ' e uma misteriosa ' + thirdFriend.shortDesc + '!'
        },
        {
          key: 'thr-elevator-paparazzi',
          emoji: '📸',
          title: 'Apanhados no Elevador do Hotel!',
          text: 'A noite a três com ' + name + ' e ' + thirdFriend.name + ' foi épica — até se cruzarem às 6h no elevador com um jornalista desportivo de queixo caído!',
          effects: { personal: 16, fans: 16, coach: -12, team: 8 },
          intimacyGain: 10,
          secretAdded: { type: 'third_party', label: 'Fotos no elevador após noite a três', severity: 3 },
          hitPress: true,
          newsText: '🚨 CAPA DE REVISTA! ' + p.name + ' apanhado de madrugada num hotel de luxo com ' + name + ' e uma 3.ª acompanhante!'
        },
        {
          key: 'thr-accidental-live',
          emoji: '📱',
          title: '3 Segundos de Direto por Acidente!',
          text: 'No meio da confusão na cama com ' + name + ' e ' + thirdFriend.name + ', alguém encostou o cotovelo ao botão "LIVE" durante 3 segundos! A internet entrou em combustão instantânea!',
          effects: { personal: 14, fans: 20, coach: -14 },
          intimacyGain: 10,
          secretAdded: { type: 'third_party', label: 'Clip viral da noite a três', severity: 3 },
          hitPress: true,
          newsText: '🔥 INTERNET EM CHAMAS! 3 segundos de direto acidental no quarto de ' + p.name + ' geraram 50 mil memes!'
        }
      ]);
    }

    // --- 7. LOUCURA FORA DE CASA (PÚBLICO / RISCO DE FLAGRANTE!) ---
    if (act.id === 'public-risk' || act.id === 'secret-jacuzzi') {
      rm.stats.wildNights += 1;
      return pickFreshOutcome(state, [
        {
          key: 'pub-remote-dinner',
          emoji: '📳',
          title: 'Brinquedo Remoto no Restaurante!',
          text: 'Levaram um brinquedo de controlo remoto para o restaurante! Justo quando o empregado perguntou "Como está o bife?", carregaste no modo Turbo — ' + name + ' entornou o vinho, mordeu o lábio e arrastou-te para o táxi!',
          effects: { personal: 24, fans: 4 },
          intimacyGain: 14,
          modifierId: 'adrenaline-rush',
          secretAdded: { type: 'bedroom_stunt', label: 'Escapada do brinquedo remoto no restaurante', severity: 3 },
          pressChance: 0.35,
          newsText: '🍷 Estranho: ' + p.name + ' e ' + name + ' abandonaram um restaurante a correr a meio do prato principal!'
        },
        {
          key: 'pub-arena-lights',
          emoji: '🔦',
          title: 'Invasão ao Pavilhão às 2h da Manhã!',
          text: 'Entraram no pavilhão vazio para "estrear" a fila VIP com ' + name + ' quando o roupeiro acendeu os holofotes todos! Fugiram pelo túnel de roupa na mão a bater recordes de sprint!',
          effects: { personal: 18, fans: 11, team: 10, coach: -11, skillBoost: { key: 'speed', amount: 1 } },
          intimacyGain: 12,
          secretAdded: { type: 'photos', label: 'Câmaras de segurança do pavilhão às 2h da manhã', severity: 3 },
          hitPress: true,
          newsText: '🚨 ESCÂNDALO NO PAVILHÃO! Câmaras captaram vultos muito parecidos com ' + p.name + ' e ' + name + ' na bancada VIP de madrugada!'
        },
        {
          key: 'pub-car-patrol',
          emoji: '🚓',
          title: 'Banco de Trás + Lanterna da Patrulha!',
          text: 'Vidros completamente embaciados no miradouro com ' + name + ' até ouvirem "toc-toc" no vidro... era o agente da polícia, que ao reconhecer-te pediu um autógrafo para o filho e disse "Boa sorte no domingo!"',
          effects: { personal: 19, fans: 9, coach: -4 },
          intimacyGain: 10,
          secretAdded: { type: 'bedroom_stunt', label: 'Flagrante no banco de trás com a patrulha', severity: 2 },
          pressChance: 0.45,
          newsText: '🚓 Insólito: agente da autoridade elogia simpatia de ' + p.name + ' ao dar autógrafo "durante pausa panorâmica no miradouro".'
        },
        {
          key: 'pub-jacuzzi-spa',
          emoji: '🫧',
          title: 'Jacuzzi Clandestino & Fuga de Roupão!',
          text: 'Saltaram o portão do spa do hotel às 3h com ' + name + ' — espuma, champanhe e fuga de roupão quando o segurança apareceu de lanterna!',
          effects: { cash: -40, personal: 18, fans: 7, coach: -5 },
          intimacyGain: 11,
          secretAdded: { type: 'photos', label: 'Fuga de roupão do spa às 3h', severity: 2 },
          pressChance: 0.50,
          newsText: '🚨 INSÓLITO: ' + p.name + ' e ' + name + ' fugiram de roupão de um spa de hotel às 3h da manhã!'
        }
      ]);
    }

    return {
      emoji: '❤️',
      title: 'Momento a Dois',
      text: 'Passaste um bom bocado com ' + name + '.',
      effects: { personal: 10 },
      intimacyGain: 5,
      hitPress: false
    };
  }

  // =========================================================================
  // 5 FOCUSED LIGHT SEDUCTION MOVES (Per-Partner Unlocks into Safe Normal!)
  // =========================================================================

  function performBedroomExperiment(state, expId) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Não tens namorada neste momento!' };
    ensureGirlProgression(girl);

    var p = state.player;
    var exp;
    if (!expId || expId === 'random') {
      var affordableAll = D.BEDROOM_EXPERIMENTS.filter(function (e) {
        return p.cash >= e.costCash && (e.costEnergy <= 0 || p.energy >= e.costEnergy + 5);
      });
      if (!affordableAll.length) {
        return { ok: false, msg: 'Precisas de pelo menos €15 e 11%⚡ para experimentar algo novo!' };
      }
      var unowned = affordableAll.filter(function (e) { return girl.unlockedLightMoves.indexOf(e.id) === -1; });
      exp = pick(unowned.length ? unowned : affordableAll);
    } else {
      exp = D.BEDROOM_EXPERIMENTS.find(function (e) { return e.id === expId; });
    }
    if (!exp) return { ok: false, msg: 'Experiência inválida.' };

    if (p.cash < exp.costCash) return { ok: false, msg: 'Saldo insuficiente: precisas de €' + exp.costCash + ' (tens €' + p.cash + ').' };
    if (exp.costEnergy > 0 && p.energy < exp.costEnergy + 5) return { ok: false, msg: 'Energia baixa: precisas de pelo menos ' + (exp.costEnergy + 5) + '%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };

    var expBeforeEnergy = p.energy;
    p.cash -= exp.costCash;
    if (exp.costEnergy > 0) p.energy = NSB.core.clamp(p.energy - exp.costEnergy, 5, 100);
    rm.actedThisRound = true;
    rm.stats.dates += 1;

    var gRound = getGlobalRound(state);
    var outcome = resolveBedroomExperimentOutcome(state, girl, exp, girl.spectrum);
    var deltas = NSB.systems.event.applyGenericEffects(state, outcome.effects || {});
    if (exp.costCash > 0) deltas.unshift({ label: '-€' + exp.costCash, good: false });
    if (exp.costEnergy > 0) {
      if (outcome.effects && outcome.effects.energy) {
        deltas = deltas.filter(function (d) { return !/^[+-]?\d+⚡$/.test(d.label); });
      }
      var expEnergyDiff = Math.round(p.energy - expBeforeEnergy);
      if (expEnergyDiff !== 0) {
        deltas.push({ label: (expEnergyDiff > 0 ? '+' : '') + expEnergyDiff + '⚡', good: expEnergyDiff > 0 });
      }
    }

    if (outcome.intimacyGain) {
      var intG = addIntimacy(girl, outcome.intimacyGain);
      if (intG > 0) deltas.push({ label: '+' + intG + ' Intimidade 🔥', good: true });
    }

    if (outcome.unlockedLightId && girl.unlockedLightMoves.indexOf(outcome.unlockedLightId) === -1) {
      girl.unlockedLightMoves.push(outcome.unlockedLightId);
      deltas.push({ label: '✨ Desbloqueado p/ ' + girl.name.split(' ')[0] + '!', good: true });
    }

    if (outcome.modifierId) {
      var appliedMod = applyMatchModifier(state, outcome.modifierId);
      if (appliedMod) {
        deltas.push({
          label: appliedMod.emoji + ' Próx. Jogo: ' + appliedMod.effectText,
          good: appliedMod.kind === 'buff'
        });
      }
    }

    if (outcome.secretAdded) {
      addSecret(girl, outcome.secretAdded.type, outcome.secretAdded.label, outcome.secretAdded.severity, gRound);
      deltas.push({ label: '📹 Segredo Guardado!', good: false });
    }

    var leakedExp = maybePublishNews(state, outcome);
    return {
      ok: true,
      emoji: outcome.emoji,
      title: outcome.title,
      text: outcome.text,
      deltas: deltas,
      pressStatus: leakedExp ? 'press' : 'private'
    };
  }

  function resolveBedroomExperimentOutcome(state, girl, exp, spec) {
    var rm = ensureState(state);
    var p = state.player;
    var name = girl.name;
    rm.stats.wildNights += 1;

    if (exp.id === 'new-lingerie') {
      return pickFreshOutcome(state, [
        {
          key: 'sed-ling-runway',
          emoji: '👙',
          title: 'Lingerie Transparente, Ligas & Saltos!',
          text: name + ' estreou o conjunto de renda preta com meias de liga e saltos altos só para ti! Fez-te esperar de propósito antes de te deixar tocar — a tua confiança disparou em flecha!',
          effects: { personal: 23 },
          intimacyGain: 12,
          modifierId: 'post-night-glow',
          unlockedLightId: 'new-lingerie',
          hitPress: false
        },
        {
          key: 'sed-ling-torn',
          emoji: '🔥',
          title: 'A Renda Não Sobreviveu 5 Minutos!',
          text: 'Mal ' + name + ' apareceu no quarto com a lingerie nova, arrancaste-lhe quase tudo no entusiasmo! Ela riu-se sem fôlego: "Vais ter de comprar outro conjunto para a semana!"',
          effects: { personal: 22, energy: -3 },
          intimacyGain: 12,
          unlockedLightId: 'new-lingerie',
          hitPress: false
        }
      ]);
    }

    if (exp.id === 'roleplay-uniform') {
      return pickFreshOutcome(state, [
        {
          key: 'sed-uni-nurse',
          emoji: '👩‍⚕️',
          title: 'Consulta "Sem Filtros" da Enfermeira!',
          text: name + ' vestiu o fato de enfermeira com ligas brancas e estetoscópio: "Despe-te que tens a tensão demasiado alta, menino!" Melhor tratamento médico da época!',
          effects: { personal: 22, energy: 3 },
          intimacyGain: 12,
          modifierId: 'post-night-glow',
          unlockedLightId: 'roleplay-uniform',
          hitPress: false
        },
        {
          key: 'sed-uni-jersey',
          emoji: '🏀',
          title: 'Só a Tua Camisola & Um Apito!',
          text: name + ' apareceu só com a tua camisola do clube, um apito na boca e zero pudor — deixou uma marca de batom enorme na gola que os colegas gozaram no dia seguinte!',
          effects: { personal: 20, team: 5 },
          intimacyGain: 11,
          unlockedLightId: 'roleplay-uniform',
          hitPress: false
        },
        {
          key: 'sed-uni-pizza',
          emoji: '📦',
          title: 'Estafeta Apanhou o Fato!',
          text: 'Enquanto ' + name + ' fazia de secretária atrevida a dar ordens, abriste a porta ao estafeta da pizza distraído — o rapaz quase deixou cair as caixas todas!',
          effects: { personal: 19, fans: 4 },
          intimacyGain: 10,
          unlockedLightId: 'roleplay-uniform',
          pressChance: 0.30,
          newsText: '🍕 Estafeta jura ter visto uma "reunião muito pouco corporativa" em casa de ' + p.name + '!'
        }
      ]);
    }

    if (exp.id === 'blindfold-senses') {
      return pickFreshOutcome(state, [
        {
          key: 'sed-bf-tease',
          emoji: '🎀',
          title: 'Venda de Seda & Provocação Sem Pressa!',
          text: 'Vendaste os olhos a ' + name + ' e brincaste com cubos de gelo e morangos até ela suplicar para parares de provocar! Ficou desbloqueado para as vossas noites normais!',
          effects: { personal: 22 },
          intimacyGain: 12,
          unlockedLightId: 'blindfold-senses',
          hitPress: false
        },
        {
          key: 'sed-bf-flip',
          emoji: '😈',
          title: 'Ela Vendou-te a Ti e Deixou Marcas!',
          text: name + ' virou o jogo, vendou-te os olhos e mordiscou-te o pescoço todo sem dó! No treino seguinte os colegas chamaram-te "Vampiro" durante uma hora!',
          effects: { personal: 23, team: 5 },
          intimacyGain: 13,
          modifierId: 'bruised-ego',
          unlockedLightId: 'blindfold-senses',
          hitPress: false
        }
      ]);
    }

    if (exp.id === 'tantric-massage') {
      return pickFreshOutcome(state, [
        {
          key: 'sed-tm-body',
          emoji: '💆‍♀️',
          title: 'Óleo Quente Corpo-a-Corpo!',
          text: 'Começou como massagem nas costas e acabou com óleo por todo o lado e mãos sem vergonha! Corpo solto, pernas frescas e cumplicidade no teto!',
          effects: { personal: 21, energy: 8 },
          intimacyGain: 11,
          modifierId: 'zen-legs',
          unlockedLightId: 'tantric-massage',
          hitPress: false
        },
        {
          key: 'sed-tm-slide',
          emoji: '🛝',
          title: 'Escorregaram os Dois da Cama!',
          text: 'Despejaram demasiado óleo e escorregaram os dois do colchão até ao tapete a meio do momento mais quente! Acabaram lá mesmo no chão às gargalhadas!',
          effects: { personal: 19, energy: 2 },
          intimacyGain: 10,
          unlockedLightId: 'tantric-massage',
          hitPress: false
        }
      ]);
    }

    // steamy-shower (Duche & Balcão da Cozinha)
    return pickFreshOutcome(state, [
      {
        key: 'sed-shw-kitchen',
        emoji: '🍓',
        title: 'Duche Escaldante + Balcão da Cozinha!',
        text: 'Vapor até ao teto no chuveiro e depois sobremesa bem porca com chocolate no mármore da cozinha com ' + name + '! Limpeza terrível, noite brutal!',
        effects: { personal: 22, energy: 1 },
        intimacyGain: 12,
        unlockedLightId: 'steamy-shower',
        hitPress: false
      },
      {
        key: 'sed-shw-slip',
        emoji: '🛁',
        title: 'Nódoa Negra na Torneira!',
        text: 'No calor do duche com ' + name + ', escorregaste no sabonete e levaste com a torneira no quadril! Ficaste manco durante um dia e o fisio desconfiou logo!',
        effects: { personal: 18, energy: -5 },
        intimacyGain: 10,
        modifierId: 'slippery-bruise',
        unlockedLightId: 'steamy-shower',
        hitPress: false
      }
    ]);
  }

  // =========================================================================
  // REAL BDSM PROGRESSION ENGINE (ANY DIRECTION: PLAYER DOM / GIRL DOM / SWITCH)
  // =========================================================================

  function performBdsmSession(state, roleChoice) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Não tens namorada neste momento!' };
    ensureGirlProgression(girl);

    var role = (roleChoice === 'player_dom' || roleChoice === 'girl_dom' || roleChoice === 'switch')
      ? roleChoice
      : (girl.bdsmRole !== 'vanilla' ? girl.bdsmRole : 'switch');

    var tier = girl.bdsmTier; // current tier 0..3
    var costCash = tier === 0 ? 30 : (tier === 1 ? 40 : (tier === 2 ? 50 : 55));
    var costEnergy = tier === 0 ? 10 : (tier === 1 ? 12 : (tier === 2 ? 14 : 16));

    var p = state.player;
    if (p.cash < costCash) return { ok: false, msg: 'Saldo insuficiente: precisas de €' + costCash + ' (tens €' + p.cash + ').' };
    if (p.energy < costEnergy + 5) return { ok: false, msg: 'Energia baixa: precisas de pelo menos ' + (costEnergy + 5) + '%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };

    // Good-Girls need a bit of Intimacy before jumping straight into Tier 2+ BDSM!
    if (girl.spectrum < 28 && girl.intimacy < 32 && tier === 0 && Math.random() < 0.40) {
      p.cash -= 15;
      p.energy = NSB.core.clamp(p.energy - 5, 5, 100);
      var intTiny = addIntimacy(girl, 8);
      return {
        ok: true,
        emoji: '😳',
        title: 'Calma, Ainda Está a Ganhar Confiança!',
        text: girl.name + ' (Good-Girl) corou até à raiz do cabelo quando falaste em algemas e jogos de poder: "Gosto da ideia, mas ainda preciso de mais intimidade contigo primeiro..." (+Intimidade!)',
        deltas: [{ label: '-€15', good: false }, { label: '-5⚡', good: false }, { label: '+' + intTiny + ' Intimidade 🔥', good: true }],
        pressStatus: 'private'
      };
    }

    var bdsmBeforeEnergy = p.energy;
    p.cash -= costCash;
    p.energy = NSB.core.clamp(p.energy - costEnergy, 5, 100);
    rm.actedThisRound = true;
    rm.stats.dates += 1;
    rm.stats.wildNights += 1;

    girl.bdsmRole = role;
    girl.bdsmSessions = (girl.bdsmSessions || 0) + 1;

    var gRound = getGlobalRound(state);
    var outcome = buildBdsmOutcome(state, girl, role, tier);

    // Level up BDSM Tier naturally with real relationship progression!
    var leveledUp = false;
    var intGain = addIntimacy(girl, outcome.intimacyGain || 14);
    if (girl.bdsmTier === 0) {
      girl.bdsmTier = 1;
      girl.safeword = pick(['"TEMPO MORTO!"', '"BANCO!"', '"FALTA TÉCNICA!"', '"ARBITRAGEM!"']);
      leveledUp = true;
    } else if (girl.bdsmTier === 1 && (girl.bdsmSessions >= 2 || girl.intimacy >= 45)) {
      girl.bdsmTier = 2;
      leveledUp = true;
    } else if (girl.bdsmTier === 2 && (girl.bdsmSessions >= 4 || girl.intimacy >= 75)) {
      girl.bdsmTier = 3;
      leveledUp = true;
    }

    var deltas = NSB.systems.event.applyGenericEffects(state, outcome.effects || {});
    deltas.unshift({ label: '-€' + costCash, good: false });
    if (outcome.effects && outcome.effects.energy) {
      deltas = deltas.filter(function (d) { return !/^[+-]?\d+⚡$/.test(d.label); });
    }
    var bdsmEnergyDiff = Math.round(p.energy - bdsmBeforeEnergy);
    if (bdsmEnergyDiff !== 0) {
      deltas.push({ label: (bdsmEnergyDiff > 0 ? '+' : '') + bdsmEnergyDiff + '⚡', good: bdsmEnergyDiff > 0 });
    }
    if (intGain > 0) deltas.push({ label: '+' + intGain + ' Intimidade 🔥', good: true });
    if (leveledUp) {
      var newTierObj = D.BDSM_TIERS[girl.bdsmTier];
      deltas.push({ label: '🖤 Evoluiu: ' + newTierObj.name + '!', good: true });
    }
    if (outcome.modifierId) {
      var appliedBMod = applyMatchModifier(state, outcome.modifierId);
      if (appliedBMod) {
        deltas.push({
          label: appliedBMod.emoji + ' Próx. Jogo: ' + appliedBMod.effectText,
          good: appliedBMod.kind === 'buff'
        });
      }
    }
    if (outcome.secretAdded) {
      addSecret(girl, outcome.secretAdded.type, outcome.secretAdded.label, outcome.secretAdded.severity, gRound);
      deltas.push({ label: '📹 Segredo Guardado!', good: false });
    }

    var textOut = outcome.text;
    if (leveledUp && girl.bdsmTier === 1) {
      textOut += ' Combinaram a vossa safeword oficial: ' + girl.safeword + '!';
    }

    var leakedB = maybePublishNews(state, outcome);
    return {
      ok: true,
      emoji: outcome.emoji,
      title: outcome.title,
      text: textOut,
      deltas: deltas,
      pressStatus: leakedB ? 'press' : 'private'
    };
  }

  function buildBdsmOutcome(state, girl, role, currentTier) {
    var p = state.player;
    var safeRole = (role === 'player_dom' || role === 'girl_dom' || role === 'switch') ? role : 'switch';
    var tierKey = currentTier <= 0 ? 'tier0' : (currentTier === 1 ? 'tier1' : 'tier2');
    var catalog = D.BDSM_SESSION_SCENES || {};
    var tierBucket = catalog[tierKey] || catalog.tier0 || {};
    var list = tierBucket[safeRole] || tierBucket.switch || [];

    var vars = {
      name: girl.name,
      firstName: String(girl.name || '').split(' ')[0],
      player: p.name,
      safeword: girl.safeword || '"TEMPO MORTO!"'
    };

    var tpl = pickFreshOutcome(state, list);
    if (!tpl) {
      return {
        emoji: '🖤',
        title: 'Sessão de Jogos de Poder!',
        text: 'Noite intensa e sem filtros com ' + girl.name + '.',
        effects: { personal: 22 },
        intimacyGain: 15,
        modifierId: null,
        secretAdded: { type: 'bedroom_stunt', label: 'Sessão BDSM com ' + girl.name, severity: 2 },
        hitPress: false
      };
    }

    return {
      key: tpl.key,
      emoji: tpl.emoji || '🖤',
      title: fmt(tpl.title, vars),
      text: fmt(tpl.text, vars),
      effects: tpl.effects ? Object.assign({}, tpl.effects) : { personal: 22 },
      intimacyGain: typeof tpl.intimacyGain === 'number' ? tpl.intimacyGain : 15,
      modifierId: tpl.modifierId || null,
      secretAdded: tpl.secretLabel ? {
        type: tpl.secretType || 'bedroom_stunt',
        label: fmt(tpl.secretLabel, vars),
        severity: tpl.secretSeverity || (tierKey === 'tier2' ? 3 : 2)
      } : null,
      hitPress: tpl.hitPress,
      pressChance: tpl.pressChance,
      newsText: tpl.newsText ? fmt(tpl.newsText, vars) : null
    };
  }

  function setMatchBet(state, roleChoice) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Precisas de ter namorada para fazer uma aposta picante!' };
    ensureGirlProgression(girl);

    if (girl.bdsmTier === 0 && girl.intimacy < 28 && girl.spectrum < 50) {
      return { ok: false, msg: 'Faz primeiro uma Sessão BDSM (ou sobe a Intimidade para 28+) com ' + girl.name + '!' };
    }

    var role = (roleChoice === 'player_dom' || roleChoice === 'girl_dom' || roleChoice === 'switch')
      ? roleChoice
      : (girl.bdsmRole !== 'vanilla' ? girl.bdsmRole : 'switch');

    var vars = {
      name: girl.name,
      firstName: String(girl.name || '').split(' ')[0],
      player: state.player.name,
      safeword: girl.safeword || '"TEMPO MORTO!"'
    };

    var betTemplates = (D.BDSM_BET_TEMPLATES && D.BDSM_BET_TEMPLATES[role]) || [];
    var chosenTpl = betTemplates.length ? pickFreshOutcome(state, betTemplates) : null;
    var target = chosenTpl && typeof chosenTpl.targetRating === 'number'
      ? chosenTpl.targetRating
      : (role === 'player_dom' ? 7.0 : 7.2);
    var desc = chosenTpl
      ? fmt(chosenTpl.desc, vars)
      : ('🔄 Duelo pelo Comando: Nota ≥ ' + target.toFixed(1) + ' mandas tu no quarto; abaixo disso entregas a coleira a ' + vars.firstName + '!');

    girl.activeBet = {
      role: role,
      targetRating: target,
      desc: desc,
      createdRound: getGlobalRound(state)
    };

    return {
      ok: true,
      msg: '🎯 Aposta picante fechada para o próximo jogo!'
    };
  }

  // =========================================================================
  // SINGLE LIFE ACTIVITIES (Enjoy being single!)
  // =========================================================================

  function performSingleActivity(state, actId) {
    var rm = ensureState(state);
    if (rm.currentGirl) return { ok: false, msg: 'Estás numa relação! Esta ação é só para solteiros.' };

    var act = D.SINGLE_ACTIVITIES.find(function (a) { return a.id === actId; });
    if (!act) return { ok: false, msg: 'Atividade inválida.' };

    var p = state.player;
    if (p.cash < act.costCash) return { ok: false, msg: 'Saldo insuficiente: precisas de €' + act.costCash + ' (tens €' + p.cash + ').' };
    if (act.costEnergy > 0 && p.energy < act.costEnergy + 5) return { ok: false, msg: 'Energia baixa: precisas de pelo menos ' + (act.costEnergy + 5) + '%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };

    p.cash -= act.costCash;
    if (act.costEnergy > 0) p.energy = NSB.core.clamp(p.energy - act.costEnergy, 5, 100);
    rm.actedThisRound = true;
    rm.stats.singleNights += 1;

    var outcome;
    var r = Math.random();

    if (act.id === 'single-bros-night') {
      outcome = r < 0.55
        ? {
          emoji: '🎮',
          title: 'Rei da Consola & Pizza!',
          text: 'Chamas três colegas para jogar até à meia-noite, comer pizza e rir sem ninguém a reclamar de horários! Vida de solteiro tem as suas vantagens!',
          effects: { team: 11, personal: 12 },
          hitPress: false
        }
        : {
          emoji: '🍕',
          title: 'Torneio Lendário no Sofá!',
          text: 'Deste 5-0 ao capitão da equipa na consola e ainda riram das histórias de namoradas dos outros enquanto celebravas a tua liberdade total!',
          effects: { team: 9, personal: 14, fans: 3 },
          pressChance: 0.25,
          newsText: '🍕 Clima top no plantel após noite de solteiro organizada em casa de ' + p.name + '!'
        };
    } else if (act.id === 'single-zen-spa') {
      outcome = {
        emoji: '🧘',
        title: 'Solteiro Zen & Imbatível!',
        text: 'Sauna, massagem, silêncio absoluto e 10 horas de sono sem ninguém a roubar o edredão! Chegaste ao treino a flutuar!',
        effects: { energy: 22, coach: 6, personal: 10 },
        modifierId: Math.random() < 0.40 ? 'zen-legs' : null,
        hitPress: false
      };
    } else if (act.id === 'single-charm-bar') {
      outcome = r < 0.55
        ? {
          emoji: '🍸',
          title: 'Charme Sem Algemas!',
          text: 'Foste a um bar estiloso, meteste conversa com meio mundo, pagaste dois cocktails, colecionaste sorrisos... e foste para casa dormir livre como um passarinho!',
          effects: { fans: 8, personal: 13 },
          pressChance: 0.35,
          newsText: '🍸 "O Solteiro Mais Cobiçado da Liga": ' + p.name + ' brilhou num bar da cidade mas saiu sozinho como um lorde!'
        }
        : {
          emoji: '😎',
          title: 'Barman Ofereceu a Conta!',
          text: 'O barman era teu fã, ofereceu-te a rodada e ainda espantou um paparazzo chato! Moral lá em cima sem dramas sentimentais.',
          effects: { cash: 25, fans: 10, personal: 11 },
          hitPress: false
        };
    } else {
      // single-house-party
      outcome = r < 0.58
        ? {
          emoji: '🎉',
          title: 'Festa de Solteiro Épica!',
          text: 'Música a bombar, piscina/varanda cheia, colegas e convidados VIP — e zero ciúmes! Toda a cidade falou da festa na manhã seguinte!',
          effects: { fans: 13, team: 10, personal: 14, coach: -5 },
          hitPress: true,
          newsText: '🎉 ' + p.name + ' deu a festa de solteiro do mês! Adeptos adoram o estilo de estrela; o mister pediu juízo.'
        }
        : {
          emoji: '🎸',
          title: 'Vizinho Entrou na Festa!',
          text: 'Achavas que o vizinho idoso vinha chamar a polícia por causa da música... mas apareceu de roupão, pediu um gin tónico e ficou a dar dicas de basquetebol até à 1h!',
          effects: { fans: 11, team: 8, personal: 15 },
          pressChance: 0.45,
          newsText: '😂 Insólito: festa de solteiro de ' + p.name + ' acabou com o vizinho do 3.º andar a jogar ping-pong na sala!'
        };
    }

    var deltas = NSB.systems.event.applyGenericEffects(state, outcome.effects || {});
    if (act.costCash > 0) deltas.unshift({ label: '-€' + act.costCash, good: false });
    if (act.costEnergy > 0) {
      var effEnergy = (outcome.effects && typeof outcome.effects.energy === 'number') ? outcome.effects.energy : 0;
      if (effEnergy === 0) {
        deltas.push({ label: '-' + act.costEnergy + '⚡', good: false });
      } else {
        deltas.unshift({ label: '-' + act.costEnergy + '⚡ custo', good: false });
      }
    }
    if (outcome.modifierId) {
      var appliedSMod = applyMatchModifier(state, outcome.modifierId);
      if (appliedSMod) {
        deltas.push({
          label: appliedSMod.emoji + ' Próx. Jogo: ' + appliedSMod.effectText,
          good: appliedSMod.kind === 'buff'
        });
      }
    }
    var leakedSingle = maybePublishNews(state, outcome);
    return {
      ok: true,
      emoji: outcome.emoji,
      title: outcome.title,
      text: outcome.text,
      deltas: deltas,
      pressStatus: leakedSingle ? 'press' : 'private'
    };
  }

  function breakUp(state, style) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Não estás numa relação.' };

    var p = state.player;
    var name = girl.name;
    var isCold = style === 'cold';
    var hadSecrets = girl.secrets && girl.secrets.length > 0;

    if (isCold) {
      p.relations.personal = NSB.core.clamp(p.relations.personal - 8, 0, 100);
      p.relations.fans = NSB.core.clamp(p.relations.fans - 5, 0, 100);
      archiveBreakup(
        state,
        'cold',
        '📱 DRAMA! ' + p.name + ' terminou com ' + name + ' por SMS de duas linhas! Ela respondeu apenas: "Vais arrepender-te..."'
      );
      return {
        ok: true,
        emoji: '📱',
        title: 'Fim Por Mensagem Seca!',
        text: 'Mandaste "Preciso de focar no basquetebol, adeus" a ' + name + '. Ela visualizou e não respondeu...' +
          (hadSecrets ? ' (Cuidado: ela ainda tem ' + girl.secrets.length + ' segredo(s) comprometor(es) teus! 😱)' : ''),
        deltas: [{ label: '-8 Pessoal', good: false }, { label: '-5 Adeptos', good: false }]
      };
    }

    p.relations.personal = NSB.core.clamp(p.relations.personal - 4, 0, 100);
    archiveBreakup(
      state,
      'gentle',
      '💔 Separação amigável: ' + p.name + ' e ' + name + ' decidiram seguir caminhos separados com respeito.'
    );
    return {
      ok: true,
      emoji: '🤝',
      title: 'Término Civilizado',
      text: 'Conversaste frente a frente com ' + name + ' e terminaram a bem. O risco de drama futuro é muito menor' +
        (hadSecrets && girl.spectrum >= 70 ? ', embora com uma ' + getSpectrumTier(girl.spectrum).label + ' nunca se saiba...' : '!'),
      deltas: [{ label: '-4 Pessoal', good: false }]
    };
  }

  function cheatOneNightStand(state) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl) return { ok: false, msg: 'Não tens namorada — usa um One Night Stand normal!' };

    var p = state.player;
    if (p.cash < 40) return { ok: false, msg: 'Saldo insuficiente: precisas de €40 (tens €' + p.cash + ').' };
    if (p.energy < 17) return { ok: false, msg: 'Energia baixa: precisas de pelo menos 17%⚡ (tens ' + Math.round(p.energy) + '%⚡).' };
    p.cash -= 40;
    rm.actedThisRound = true;
    rm.stats.oneNightStands += 1;

    var temptress = generateGirl({ mode: 'nightlife', noSpecial: true }, state);
    // High risk of getting caught (55%, higher if famous!)
    var caughtChance = NSB.core.clamp(0.48 + (p.relations.fans * 0.0025), 0.45, 0.80);

    if (Math.random() < caughtChance) {
      var exName = girl.name;
      var hadSecrets = girl.secrets && girl.secrets.length > 0;
      p.relations.personal = NSB.core.clamp(p.relations.personal - 28, 0, 100);
      p.relations.fans = NSB.core.clamp(p.relations.fans - 10, 0, 100);
      p.relations.coach = NSB.core.clamp(p.relations.coach - 8, 0, 100);
      p.energy = NSB.core.clamp(p.energy - 12, 5, 100);

      archiveBreakup(
        state,
        'cheated',
        '🚨 ESCÂNDALO TOTAL!! ' + p.name + ' foi apanhado a trair ' + exName + ' com ' + temptress.name + '! As malas já estão à porta!'
      );

      return {
        ok: true,
        emoji: '🚨',
        title: 'APANHADO EM FLAGRANTE!',
        text: 'Saíste às escondidas com ' + temptress.name + ' (' + temptress.shortDesc + '), mas uma amiga de ' + exName +
          ' filmou tudo e mandou-lhe na hora! ' + exName + ' atirou as tuas sapatilhas pela janela e acabou tudo!' +
          (hadSecrets ? ' E pior: ela jurou usar os vossos segredos para se vingar! 😱' : ''),
        deltas: [
          { label: '-€40', good: false },
          { label: '-28 Pessoal', good: false },
          { label: '-10 Adeptos', good: false },
          { label: '-8 Treinador', good: false }
        ]
      };
    }

    p.energy = NSB.core.clamp(p.energy - 12, 5, 100);
    p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
    NSB.core.addNews(state, '🤫', 'A noite de ' + p.name + ' durou até às 5h da manhã — "jantar de negócios", explicou a ' + girl.name + '.');
    return {
      ok: true,
      emoji: '😈',
      title: 'Escapaste Por Um Fio!',
      text: 'Tiveste uma aventura secreta com ' + temptress.name + ' (' + temptress.shortDesc + ') e conseguiste chegar a casa antes de ' + girl.name + ' dar por falta de ti. Que nervos de aço!',
      deltas: [{ label: '-€40', good: false }, { label: '-12⚡', good: false }, { label: '+6 Pessoal', good: true }]
    };
  }

  // =========================================================================
  // DYNAMIC POST-MATCH DILEMMAS (Event Provider 'romance')
  // =========================================================================

  function findDueDrama(state) {
    var rm = ensureState(state);
    var gRound = getGlobalRound(state);
    var pruned = [];
    var found = null;
    for (var i = 0; i < rm.pendingDrama.length; i++) {
      var d = rm.pendingDrama[i];
      var exExists = d && rm.exes.some(function (e) { return e.id === d.exId; });
      if (!exExists) continue;
      pruned.push(d);
      if (!found && d.triggerRound <= gRound) {
        found = d;
      }
    }
    rm.pendingDrama = pruned;
    return found;
  }

  function buildDramaDilemma(state, drama) {
    var rm = ensureState(state);
    var ex = rm.exes.find(function (e) { return e.id === drama.exId; });
    if (!ex) {
      rm.pendingDrama = rm.pendingDrama.filter(function (d) { return d.id !== drama.id; });
      return null;
    }

    var p = state.player;
    var agent = NSB.core.getActiveAgent(state);
    var tier = getSpectrumTier(ex.spectrum);

    if (drama.type === 'blackmail' && ex.secrets && ex.secrets.length) {
      var secret = ex.secrets[ex.secrets.length - 1];
      var demand = Math.min(Math.max(120, Math.round(p.wage * 2.4)), 650);
      var agentFee = Math.round(demand * 0.45);

      var choices = [
        {
          id: 'pay',
          label: '💸 Pagar o silêncio (-€' + demand + ')'
        },
        {
          id: 'bluff',
          label: '😎 Fazer bluff: "Publica! Só me dá fama!" (Arriscado!)'
        },
        {
          id: 'reconcile',
          label: '🍷 Tentar acalmá-la num jantar de emergência (-€40)'
        }
      ];

      if (agent) {
        choices.splice(1, 0, {
          id: 'agent',
          label: '💼 Mandar o Agente ' + agent.name.split(' ')[0] + ' tratar do NDA (-€' + agentFee + ')'
        });
      }

      return {
        id: 'rom-blackmail-' + drama.id,
        kind: 'blackmail',
        dramaId: drama.id,
        exId: ex.id,
        demand: demand,
        agentFee: agentFee,
        secretLabel: secret.label,
        category: 'CHANTAGEM EX',
        emoji: '📹',
        title: 'Chantagem de ' + ex.name + '!',
        text: 'Às 2h da manhã recebes um áudio da tua ex ' + ex.name + ' (' + tier.label + ' ' + tier.emoji + '): ' +
          '"Lembras-te disto: \'' + secret.label + '\'? Uma revista cor-de-rosa ofereceu-me €' + demand + '... ou cobres a oferta até amanhã, ou vai tudo parar à capa!"',
        girlSnapshot: ex,
        choices: choices
      };
    }

    // Tabloid Interview Revenge
    return {
      id: 'rom-interview-' + drama.id,
      kind: 'tabloid_interview',
      dramaId: drama.id,
      exId: ex.id,
      category: 'ESCÂNDALO EX',
      emoji: '📰',
      title: ex.name + ' Foi à Revista Cor-de-Rosa!',
      text: 'A tua ex ' + ex.name + ' deu uma entrevista bombástica de 4 páginas a revelar as tuas manias embaraçosas no quarto e a dizer que "só pensavas em triplos"!',
      girlSnapshot: ex,
      choices: [
        { id: 'laugh', label: '😂 Rir-te na conferência de imprensa e fazer piada' },
        { id: 'deny', label: '😤 Emitir comunicado sério a negar tudo' },
        { id: 'flower', label: '💐 Enviar flores e pedir tréguas (-€45)' }
      ]
    };
  }

  function buildSingleDilemma(state) {
    var r = Math.random();

    // ~48% chance: Dedicated funny SINGLE-LIFE dilemmas (no pressure to get a girlfriend!)
    if (r < 0.48) {
      var singleScenarios = [
        {
          id: 'rom-single-couples-dinner',
          kind: 'single_custom',
          scenario: 'couples_dinner',
          category: 'VIDA DE SOLTEIRO',
          emoji: '🕯️',
          title: 'O Único Solteiro no Jantar de Casais!',
          text: 'Os colegas da equipa organizaram um jantar onde TODOS levaram as namoradas... e tu ficaste na ponta da mesa a "segurar a vela" com o menu na mão!',
          choices: [
            { id: 'joke', label: '😂 Fazer piadas e roubar o protagonismo da mesa' },
            { id: 'escape', label: '🎮 Comer a entrada e fugir para jogar consola (+8⚡)' },
            { id: 'bill', label: '🥂 Pedir o prato mais caro só para chatear (-€35)' }
          ]
        },
        {
          id: 'rom-single-interview',
          kind: 'single_custom',
          scenario: 'single_interview',
          category: 'IMPRENSA',
          emoji: '🎙️',
          title: '"Quando é que Arranjas Namorada?"',
          text: 'Numa entrevista de revista, a repórter insiste em perguntar porque é que continuas solteiro com tanto sucesso em campo!',
          choices: [
            { id: 'proud', label: '😎 "Sou casado com o cesto e estou ótimo solteiro!"' },
            { id: 'flirt', label: '😉 "Ainda estou à espera de alguém que aguente o meu ritmo!"' },
            { id: 'focus', label: '🏀 "Sem comentários — foco 100% no próximo jogo."' }
          ]
        },
        {
          id: 'rom-single-bench-notes',
          kind: 'single_custom',
          scenario: 'bench_notes',
          category: 'ADEPTOS',
          emoji: '💌',
          title: 'Chuva de Números de Telefone no Banco!',
          text: 'Durante o aquecimento, três fãs diferentes atiraram papéis dobrados com os números de telemóvel e corações para o teu lugar no banco!',
          choices: [
            { id: 'frame', label: '🏆 Guardar como troféu de solteiro feliz (sem ligar!)' },
            { id: 'wingman', label: '🤝 Passar os papéis ao colega tímido do banco' },
            { id: 'call', label: '🔥 Ligar a uma delas depois do jogo! (Encontro Surpresa!)' }
          ]
        },
        {
          id: 'rom-single-blind-date',
          kind: 'single_custom',
          scenario: 'blind_date',
          category: 'SOLTEIRO',
          emoji: '🍽️',
          title: 'O Capitão Arranjou-te um Encontro às Cegas!',
          text: 'A namorada do capitão insiste em apresentar-te a prima dela num jantar hoje à noite: "Já chega de estares sozinho!"',
          choices: [
            { id: 'decline', label: '😎 "Obrigado, mas adoro a minha paz de solteiro!" (+8⚡)' },
            { id: 'go', label: '🍷 Ir ao encontro por curiosidade (-€25)' },
            { id: 'fake', label: '🤡 Fingir que tens uma namorada "no estrangeiro"' }
          ]
        }
      ];
      var recentS = (state && state.eventHistory) || [];
      var freshS = singleScenarios.filter(function (o) { return recentS.indexOf(o.id) === -1; });
      return pick(freshS.length ? freshS : singleScenarios);
    }

    // Rare Legendary Encounter: Atriz Matura backstage!
    if (r < 0.62) {
      var mature = generateGirl({ mode: 'mature_actress' }, state);
      return {
        id: 'rom-single-mature',
        kind: 'meet_girl',
        girlSnapshot: mature,
        category: 'ENCONTRO VIP',
        emoji: '💋',
        title: 'Atriz Matura nos Bastidores!',
        text: 'À saída do pavilhão, ' + mature.name + ' (' + mature.profession + ') pára junto a ti e pisca-te o olho. ' +
          mature.physicalDesc + ' Ela pergunta: "Belo jogo, craque... vamos beber um copo ou tens hora de recolher?"',
        dateCost: 45,
        onsCost: 35,
        passEnergy: 8,
        passCoach: 0,
        choices: [
          { id: 'date', label: '💘 Convidá-la para jantar e tentar namorar (-€45)' },
          { id: 'ons', label: '🔥 Ir direto para o hotel (One Night Stand, -€35)' },
          { id: 'pass', label: '😎 Agradecer com charme e continuar solteiro (+8⚡)' }
        ]
      };
    }

    if (r < 0.84) {
      var mode = Math.random() < 0.5 ? 'nightlife' : 'good';
      var girl = generateGirl({ mode: mode }, state);
      var tier = getSpectrumTier(girl.spectrum);
      var place = mode === 'good'
        ? 'numa livraria/café perto do pavilhão'
        : 'na zona VIP de um bar da cidade';

      return {
        id: 'rom-single-meet-' + mode,
        kind: 'meet_girl',
        girlSnapshot: girl,
        category: 'NOVO ENCONTRO',
        emoji: tier.emoji,
        title: 'Olhar Trocado: ' + girl.name,
        text: 'Depois do jogo, metes conversa com ' + girl.name + ' (' + girl.profession + ') ' + place + '. ' +
          girl.physicalDesc + ' A química está no ar!',
        dateCost: 25,
        onsCost: 30,
        passEnergy: 6,
        passCoach: 0,
        choices: [
          { id: 'date', label: '❤️ Pedir o número e começar a sair (-€25)' },
          { id: 'ons', label: '⚡ Propor uma aventura de uma noite (-€30)' },
          { id: 'pass', label: '😎 Sorrir e curtir a liberdade de solteiro (+6⚡)' }
        ]
      };
    }

    // Spicy Instagram DM
    var dmGirl = generateGirl({ mode: 'vip' }, state);
    return {
      id: 'rom-single-dm',
      kind: 'meet_girl',
      girlSnapshot: dmGirl,
      category: 'REDES SOCIAIS',
      emoji: '📱',
      title: 'DM Picante de ' + dmGirl.name + '!',
      text: 'Recebeste uma mensagem privada cheia de foguinhos 🔥 de ' + dmGirl.name + ' (' + dmGirl.profession + '). ' +
        dmGirl.physicalDesc + ' "Vi o teu jogo hoje... queres celebrar comigo esta noite?"',
      dateCost: 30,
      onsCost: 35,
      passEnergy: 7,
      passCoach: 4,
      choices: [
        { id: 'date', label: '💘 Combinar um encontro a sério (-€30)' },
        { id: 'ons', label: '😈 Aceitar o convite para esta noite (One Night Stand, -€35)' },
        { id: 'pass', label: '😎 Deixar em "visto" — paz de solteiro! (+7⚡, +4 Treinador)' }
      ]
    };
  }

  function buildCoupleDilemma(state) {
    var rm = ensureState(state);
    var p = state.player;
    var girl = rm.currentGirl;
    ensureGirlProgression(girl);
    var spec = girl.spectrum;
    var tier = getSpectrumTier(spec);
    var options = [];

    // 1. Meet your mom (hilarious contrast across spectrum!)
    options.push({
      id: 'rom-meet-mom',
      kind: 'couple_custom',
      scenario: 'meet_mom',
      girlSnapshot: girl,
      category: 'FAMÍLIA',
      emoji: '🍲',
      title: 'Almoço com a Tua Mãe!',
      text: 'A tua mãe convidou ' + girl.name + ' (' + girl.profession + ') para almoçar bacalhau no domingo!' +
        (girl.isMatureActress
          ? ' O teu tio já disse que "a reconhece de algum filme antigo" e tu estás a suar em bica!'
          : (spec >= 65
            ? ' Ela quer ir de minissaia de cabedal e a dizer piadas sem filtro!'
            : ' Ela até fez um bolo caseiro para levar!')),
      choices: [
        { id: 'go', label: '🍲 Ir ao almoço e deixar rolar (-5⚡)' },
        { id: 'coach_her', label: '🤫 Dar-lhe um "briefing" rápido antes de entrar' },
        { id: 'skip', label: '🏃 Inventar um treino extra para fugir!' }
      ]
    });

    // 2. Teammate sliding into her DMs
    options.push({
      id: 'rom-teammate-dm',
      kind: 'couple_custom',
      scenario: 'teammate_dm',
      girlSnapshot: girl,
      category: 'BALNEÁRIO',
      emoji: '🔥',
      title: 'Colega Mandou Foguinhos à Tua Namorada!',
      text: girl.name + ' mostra-te o telemóvel a rir: o poste suplente da tua equipa respondeu a três stories dela com emojis "🔥🔥😍"!',
      choices: [
        { id: 'confront', label: '😤 Confrontá-lo no balneário à frente de todos' },
        { id: 'chill', label: '😎 Rir com ela e mostrar confiança total' },
        { id: 'prank', label: '😂 Responder do telemóvel dela a marcá-lo para o treino das 6h' }
      ]
    });

    // 3. Mature Actress Red Carpet OR Bad-Girl Wild Night Proposal
    if (girl.isMatureActress) {
      options.push({
        id: 'rom-mature-premiere',
        kind: 'couple_custom',
        scenario: 'mature_premiere',
        girlSnapshot: girl,
        category: 'TAPETE VERMELHO',
        emoji: '🎬',
        title: 'Estreia do Novo Filme de ' + girl.name + '!',
        text: girl.name + ' convidou-te para o tapete vermelho da gala internacional de prémios +18 onde está nomeada! Vão lá estar 50 fotógrafos e o teu treinador já mandou mensagem a perguntar se vais mesmo.',
        choices: [
          { id: 'attend', label: '🤵 Ir de smoking ao lado dela! (Glamour & Caos)' },
          { id: 'secret', label: '🕶️ Ir disfarçado de boné e óculos escuros' },
          { id: 'skip', label: '🏀 Ficar em casa — "O mister mata-me!"' }
        ]
      });
    }

    if (spec >= 45) {
      var friend = generateGirl({ mode: 'nightlife', noSpecial: true }, state);
      options.push({
        id: 'rom-girl-proposes-wild',
        kind: 'couple_custom',
        scenario: 'proposes_wild',
        girlSnapshot: girl,
        extraGirl: friend,
        category: 'NOITE PICANTE',
        emoji: '🔥',
        title: girl.name + ' Tem Uma Ideia Maluca!',
        text: 'Depois do jogo, ' + girl.name + ' (' + tier.label + ') sussurra-te ao ouvido: "Estou com vontade de fazer algo inesquecível hoje... ou gravamos um vídeo só nosso, ou chamo a minha amiga ' + friend.name + ' (' + friend.shortDesc + ') ao hotel!"',
        choices: [
          { id: 'video', label: '📹 Gravar o vídeo adulto caseiro (Gera segredo!)' },
          { id: 'threesome', label: '🥂 Chamar ' + friend.name + ' para o hotel! (-€60, -14⚡)' },
          { id: 'romantic', label: '🕯️ "Hoje prefiro só mimos e um bom vinho contigo"' }
        ]
      });

      options.push({
        id: 'rom-balcony-paparazzi',
        kind: 'couple_custom',
        scenario: 'paparazzi_balcony',
        girlSnapshot: girl,
        category: 'TABLOIDES',
        emoji: '📸',
        title: 'Paparazzo na Varanda!',
        text: 'Um fotógrafo de tabloide garante que tirou fotos "muito criativas" tuas e de ' + girl.name + ' na varanda do hotel e ameaça publicar amanhã!',
        choices: [
          { id: 'buy', label: '💶 Comprar o cartão de memória (-€85)' },
          { id: 'own', label: '😎 "Publica! Somos lindos e apaixonados!"' },
          { id: 'excuse', label: '🤡 Dizer à imprensa que estavam a fazer alongamentos' }
        ]
      });
    }

    if (spec <= 55) {
      options.push({
        id: 'rom-cute-gesture',
        kind: 'couple_custom',
        scenario: 'cute_gesture',
        girlSnapshot: girl,
        category: 'ROMANCE',
        emoji: '💝',
        title: 'Surpresa Fofa de ' + girl.name,
        text: girl.name + ' preparou-te um jantar surpresa caseiro e quer planear uma viagem romântica juntos no próximo fim de semana livre.',
        choices: [
          { id: 'embrace', label: '❤️ Aproveitar a noite inteira e mimá-la (-€25)' },
          { id: 'gift', label: '💍 Retribuir com um presente especial (-€60)' },
          { id: 'tired', label: '😴 Comer rápido e ir dormir cedo (+10⚡)' }
        ]
      });
    }

    // Ex texting at 3am while you're dating someone else!
    if (rm.exes.length > 0 && Math.random() < 0.35) {
      var randomEx = pick(rm.exes);
      options.push({
        id: 'rom-ex-3am',
        kind: 'couple_custom',
        scenario: 'ex_3am',
        girlSnapshot: randomEx,
        exId: randomEx.id,
        category: 'TENTAÇÃO EX',
        emoji: '🌙',
        title: 'A Tua Ex ' + randomEx.name + ' às 3h da Manhã!',
        text: 'O telemóvel vibra ao lado da cama enquanto ' + girl.name + ' dorme. Mensagem da tua ex ' + randomEx.name + ': "Acordado? Tenho saudades daquelas nossas noites... 👀"',
        choices: [
          { id: 'block', label: '😇 Bloquear na hora e dormir de consciência limpa' },
          { id: 'show', label: '📱 Mostrar a ' + girl.name + ' de manhã para ganhar pontos' },
          { id: 'sneak', label: '😈 Responder "Já vou aí 1 horinha..." (PERIGO MÁXIMO!)' }
        ]
      });
    }

    // New Irreverent BDSM & +18 Couple Dilemmas tied to actual progression!
    if (girl.bdsmTier >= 1 || spec >= 45) {
      options.push({
        id: 'rom-drawer-caught',
        kind: 'couple_custom',
        scenario: 'drawer_caught',
        girlSnapshot: girl,
        category: 'CAOS EM CASA',
        emoji: '⛓️',
        title: 'Abriram a Gaveta Errada do Quarto!',
        text: 'A tua mãe foi deixar-te roupa lavada no quarto enquanto estavas no treino... e abriu a gaveta onde guardas as algemas, a coleira e o chicote que usas com ' + girl.name + '! Mandou-te um áudio de 2 minutos em silêncio absoluto.',
        choices: [
          { id: 'own', label: '😎 "Mãe, somos adultos e felizes — não mexas nas gavetas!"' },
          { id: 'lie', label: '🤡 "É equipamento de crossfit e elásticos de recuperação!"' },
          { id: 'blame', label: '😅 "Isso é tudo adereço de teatro da ' + girl.name.split(' ')[0] + '!"' }
        ]
      });

      options.push({
        id: 'rom-locker-marks',
        kind: 'couple_custom',
        scenario: 'locker_marks',
        girlSnapshot: girl,
        category: 'BALNEÁRIO',
        emoji: '🐾',
        title: 'Marcas no Duche do Balneário!',
        text: 'Quando tiraste a camisola no balneário, o capitão apontou para as marcas de unhas e chupões no teu pescoço e costas: "Eh lá, ' + p.name + ', a ' + girl.name.split(' ')[0] + ' levou-te para uma jaula ontem?!" O plantel inteiro desatou às gargalhadas!',
        choices: [
          { id: 'proud', label: '😏 "Inveja é feia, rapazes — ela é outro nível!"' },
          { id: 'excuse', label: '🤥 "Foi... uma alergia forte ao amaciador novo!"' },
          { id: 'roast', label: '😂 "Ao menos eu não durmo no sofá como vocês!"' }
        ]
      });

      options.push({
        id: 'rom-pregame-tease',
        kind: 'couple_custom',
        scenario: 'pregame_tease',
        girlSnapshot: girl,
        category: 'PROVOCAÇÃO +18',
        emoji: '👙',
        title: 'Foto Sem Filtros 15 Min Antes do Jogo!',
        text: 'No balneário, abres o telemóvel e aparece uma foto escaldante de ' + girl.name + ' só de lingerie transparente e coleira com a legenda: "Marca 15 pontos hoje e logo à noite podes fazer o que quiseres comigo!"',
        choices: [
          { id: 'fire', label: '🔥 Guardar o telemóvel em modo FERA para o jogo!' },
          { id: 'reply', label: '😈 Mandar resposta ainda mais porca já do balneário' },
          { id: 'oops', label: '📱 Mostrar sem querer ao colega do lado ao guardar' }
        ]
      });
    }

    if (girl.bdsmTier >= 2 || spec >= 65) {
      options.push({
        id: 'rom-club-dinner-remote',
        kind: 'couple_custom',
        scenario: 'club_dinner_remote',
        girlSnapshot: girl,
        category: 'JANTAR DO CLUBE',
        emoji: '📳',
        title: 'Controlo Remoto no Jantar Oficial do Clube!',
        text: 'À entrada do jantar anual com o Presidente e o Treinador, ' + girl.name + ' desliza-te um pequeno comando preto para o bolso do casaco e pisca o olho: "Se tiveres coragem, carrega durante o discurso do mister!"',
        choices: [
          { id: 'press', label: '😈 Carregar no botão mesmo a meio do discurso do Treinador!' },
          { id: 'reverse', label: '🔥 "Só se depois formos direitos para a casa de banho VIP!"' },
          { id: 'pocket', label: '😇 Guardar desligado — "O presidente está mesmo à nossa frente!"' }
        ]
      });
    }

    var recent = (state && state.eventHistory) || [];
    var fresh = options.filter(function (o) { return recent.indexOf(o.id) === -1; });
    return pick(fresh.length ? fresh : options);
  }

  function resolveRomanceDilemma(state, ev, choiceIndex) {
    var rm = ensureState(state);
    var p = state.player;
    var choice = ev.choices && ev.choices[choiceIndex];
    if (!choice) return null;

    // --- 0. SPICY MATCH BET PAYOFF (PRIORITY AFTER MATCH!) ---
    if (ev.kind === 'bdsm_bet_payoff') {
      rm.pendingBetPayoff = null;
      var betGirl = rm.currentGirl || ev.girlSnapshot;
      var bgName = betGirl ? betGirl.name : 'a tua namorada';
      var betRole = ev.role || (betGirl && betGirl.bdsmRole && betGirl.bdsmRole !== 'vanilla' ? betGirl.bdsmRole : 'switch');
      var wonBet = Boolean(ev.wonBet);
      var betVars = {
        name: bgName,
        firstName: String(bgName || '').split(' ')[0],
        player: p.name,
        safeword: (betGirl && betGirl.safeword) || '"TEMPO MORTO!"'
      };
      var betBank = D.BDSM_BET_OUTCOMES || {};

      function pickBetOutcome(pool) {
        if (!Array.isArray(pool) || !pool.length) return null;
        var roleMatched = pool.filter(function (item) {
          return !Array.isArray(item.roles) || item.roles.indexOf(betRole) !== -1;
        });
        return pickFreshOutcome(state, roleMatched.length ? roleMatched : pool);
      }

      function applyBetOutcome(tpl, isPunishment) {
        var deltas = NSB.systems.event.applyGenericEffects(state, (tpl && tpl.effects) || {});
        var intAmt = (tpl && typeof tpl.intimacyGain === 'number') ? tpl.intimacyGain : 0;
        if (betGirl && intAmt > 0) {
          var gainedInt = addIntimacy(betGirl, intAmt);
          if (gainedInt > 0) deltas.push({ label: '+' + gainedInt + ' Intimidade 🔥', good: true });
        }
        if (isPunishment && betGirl) {
          betGirl.bdsmSessions = (betGirl.bdsmSessions || 0) + 1;
          if (!betGirl.safeword) {
            betGirl.safeword = D.SAFEWORDS[Math.floor(Math.random() * D.SAFEWORDS.length)];
          }
          if (!betGirl.bdsmRole || betGirl.bdsmRole === 'vanilla') {
            betGirl.bdsmRole = betRole || 'switch';
          }
          if (betGirl.bdsmTier < 2) {
            betGirl.bdsmTier = Math.min(2, betGirl.bdsmTier + 1);
            var tierInfo = D.BDSM_TIERS[betGirl.bdsmTier];
            if (tierInfo) deltas.push({ label: '🖤 Evoluiu: ' + tierInfo.name + '!', good: true });
          }
        }
        if (tpl && tpl.modifierId) {
          var appliedBetMod = applyMatchModifier(state, tpl.modifierId);
          if (appliedBetMod) {
            deltas.push({
              label: appliedBetMod.emoji + ' Próx. Jogo: ' + appliedBetMod.effectText,
              good: appliedBetMod.kind === 'buff'
            });
          }
        }
        if (tpl && tpl.newsText) {
          maybePublishNews(state, {
            emoji: tpl.emoji,
            hitPress: tpl.hitPress,
            pressChance: tpl.pressChance,
            newsText: fmt(tpl.newsText, betVars)
          });
        }
        return {
          title: fmt((tpl && tpl.title) || 'Aposta Resolvida!', betVars),
          emoji: (tpl && tpl.emoji) || '🔥',
          text: fmt((tpl && tpl.text) || ('Aposta resolvida com ' + bgName + '!'), betVars),
          deltas: deltas,
          newsAdded: true
        };
      }

      if (wonBet) {
        if (choice.id === 'claim_full') {
          return applyBetOutcome(pickBetOutcome(betBank.won), false);
        }
        return applyBetOutcome(pickBetOutcome(betBank.wonChill), false);
      }

      // Lost the bet -> PUNISHMENT TIME!
      if (choice.id === 'accept_punishment') {
        return applyBetOutcome(pickBetOutcome(betBank.lost), true);
      }

      return applyBetOutcome(pickBetOutcome(betBank.chicken), false);
    }

    // --- 1. BLACKMAIL FROM EX ---
    if (ev.kind === 'blackmail') {
      rm.pendingDrama = rm.pendingDrama.filter(function (d) { return d.id !== ev.dramaId; });
      var ex = rm.exes.find(function (e) { return e.id === ev.exId; }) || ev.girlSnapshot;
      var exName = ex ? ex.name : 'a tua ex';

      if (choice.id === 'pay') {
        var paid = Math.min(p.cash, ev.demand);
        p.cash -= paid;
        rm.stats.blackmailsSurvived += 1;
        if (ex) ex.secrets = [];
        return {
          title: 'Silêncio Comprado',
          emoji: '💸',
          text: 'Transferiste €' + paid + ' a ' + exName + '. Ela apagou o ficheiro à tua frente e piscou-te o olho: "Foi um prazer fazer negócios contigo, campeão!"',
          deltas: [{ label: '-€' + paid, good: false }],
          newsText: '💸 ' + p.name + ' fez uma "doação misteriosa" de €' + paid + ' para encerrar rumores sobre a ex ' + exName + '.'
        };
      }

      if (choice.id === 'agent') {
        var fee = Math.min(p.cash, ev.agentFee);
        p.cash -= fee;
        rm.stats.blackmailsSurvived += 1;
        if (ex) ex.secrets = [];
        return {
          title: 'Agente Salvou o Dia!',
          emoji: '💼',
          text: 'O teu agente entrou em cena com um advogado de fato cinzento e um contrato de confidencialidade à prova de bala. ' + exName + ' entregou tudo por apenas €' + fee + '!',
          deltas: [{ label: '-€' + fee, good: false }, { label: '+4 Treinador', good: true }],
          newsText: '💼 O agente de ' + p.name + ' abafou um escândalo iminente antes sequer de chegar às redações!'
        };
      }

      if (choice.id === 'bluff') {
        if (Math.random() < 0.35) {
          rm.stats.blackmailsSurvived += 1;
          if (ex) ex.secrets = [];
          p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
          return {
            title: 'Bluff de Mestre!',
            emoji: '😎',
            text: exName + ' ficou chocada com a tua lata e percebeu que não ias pagar um cêntimo! Desistiu e bloqueou-te!',
            deltas: [{ label: '+8 Pessoal', good: true }],
            newsText: '😎 ' + p.name + ' ignorou tentativas de drama da ex ' + exName + ' com sangue-frio total!'
          };
        }

        // VIRAL LEAK COMEDY!
        rm.stats.leaks += 1;
        if (ex) ex.secrets = [];
        p.relations.coach = NSB.core.clamp(p.relations.coach - 16, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans + 18, 0, 100);
        p.relations.team = NSB.core.clamp(p.relations.team + 7, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal - 12, 0, 100);
        return {
          title: 'VAZOU NA INTERNET!!',
          emoji: '🔥',
          text: exName + ' cumpriu a ameaça e "' + ev.secretLabel + '" virou o assunto #1 do país! O treinador quase teve um ataque cardíaco, mas os adeptos apareceram no pavilhão com cartazes hilariantes e o teu nome disparou nas pesquisas!',
          deltas: [
            { label: '+18 Adeptos', good: true },
            { label: '+7 Equipa', good: true },
            { label: '-16 Treinador', good: false },
            { label: '-12 Pessoal', good: false }
          ],
          newsText: '🚨 ESCÂNDALO VIRAL!! "' + ev.secretLabel + '" vazou online! Internet em delírio com ' + p.name + '; treinador exige explicações!'
        };
      }

      // Reconcile dinner
      var cost = Math.min(p.cash, 40);
      p.cash -= cost;
      if (Math.random() < 0.55) {
        rm.stats.blackmailsSurvived += 1;
        if (ex) ex.secrets = [];
        return {
          title: 'Tréguas ao Jantar!',
          emoji: '🍷',
          text: 'Pediste desculpa com charme, pagaste o jantar e ' + exName + ' acabou a rir-se e apagou tudo do telemóvel. Perigo resolvido!',
          deltas: [{ label: '-€' + cost, good: false }, { label: '+5 Pessoal', good: true }],
          newsText: '🍷 ' + p.name + ' e a ex ' + exName + ' fizeram as pazes num jantar discreto.'
        };
      }
      p.relations.fans = NSB.core.clamp(p.relations.fans + 6, 0, 100);
      p.relations.coach = NSB.core.clamp(p.relations.coach - 7, 0, 100);
      return {
        title: 'Copo de Vinho na Cara!',
        emoji: '💦',
        text: 'A conversa correu mal, ' + exName + ' atirou-te um copo de vinho tinto à camisa e saiu a bater a porta! Pelo menos esqueceu-se da chantagem...',
        deltas: [{ label: '-€' + cost, good: false }, { label: '+6 Adeptos', good: true }, { label: '-7 Treinador', good: false }],
        newsText: '🍷 Cena de novela: ' + exName + ' atirou vinho tinto a ' + p.name + ' num restaurante movimentado!'
      };
    }

    // --- 2. TABLOID INTERVIEW ---
    if (ev.kind === 'tabloid_interview') {
      rm.pendingDrama = rm.pendingDrama.filter(function (d) { return d.id !== ev.dramaId; });
      if (choice.id === 'laugh') {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 11, 0, 100);
        p.relations.team = NSB.core.clamp(p.relations.team + 5, 0, 100);
        return {
          title: 'Ganhaste a Internet!',
          emoji: '😂',
          text: 'Respondeste na conferência de imprensa: "Pelo menos ela admitiu que eu tenho boa resistência!" A sala de imprensa desatou às gargalhadas!',
          deltas: [{ label: '+11 Adeptos', good: true }, { label: '+5 Equipa', good: true }],
          newsText: '😂 ' + p.name + ' deu resposta épica às revelações picantes da ex e conquistou os adeptos!'
        };
      }
      if (choice.id === 'flower') {
        var fc = Math.min(p.cash, 45);
        p.cash -= fc;
        p.relations.coach = NSB.core.clamp(p.relations.coach + 4, 0, 100);
        return {
          title: 'Paz Assinada',
          emoji: '💐',
          text: 'Mandaste um ramo enorme com um pedido de desculpas elegante. A história morreu no dia seguinte.',
          deltas: [{ label: '-€' + fc, good: false }, { label: '+4 Treinador', good: true }],
          newsText: '💐 ' + p.name + ' acalmou a polémica da revista cor-de-rosa com um gesto cavalheiro.'
        };
      }
      p.relations.coach = NSB.core.clamp(p.relations.coach + 3, 0, 100);
      p.relations.fans = NSB.core.clamp(p.relations.fans - 4, 0, 100);
      return {
        title: 'Comunicado Oficial',
        emoji: '📄',
        text: 'Negaste tudo num comunicado sério. O treinador gostou da postura, mas a internet achou aborrecido.',
        deltas: [{ label: '+3 Treinador', good: true }, { label: '-4 Adeptos', good: false }],
        newsText: '📄 ' + p.name + ' recusou comentar a entrevista da ex: "Foco total na próxima jornada."'
      };
    }

    // --- 3. MEET A NEW GIRL (SINGLE DILEMMA) ---
    if (ev.kind === 'meet_girl' && ev.girlSnapshot) {
      var girl = ev.girlSnapshot;
      if (choice.id === 'pass') {
        var passE = (typeof ev.passEnergy === 'number') ? ev.passEnergy : 7;
        var passC = (typeof ev.passCoach === 'number') ? ev.passCoach : 5;
        var passDeltas = [];
        p.energy = NSB.core.clamp(p.energy + passE, 5, 100);
        if (passE > 0) passDeltas.push({ label: '+' + passE + '⚡', good: true });
        if (passC > 0) {
          p.relations.coach = NSB.core.clamp(p.relations.coach + passC, 0, 100);
          passDeltas.push({ label: '+' + passC + ' Treinador', good: true });
        }
        return {
          title: 'Disciplina de Ferro!',
          emoji: '😇',
          text: 'Despediste-te de ' + girl.name + ' com um sorriso educado e foste dormir 9 horas seguidas. O mister ficaria orgulhoso!',
          deltas: passDeltas,
          newsText: '😴 ' + p.name + ' recusou distrações fora de campo para descansar antes do próximo jogo.'
        };
      }
      if (choice.id === 'ons') {
        var onsFee = (typeof ev.onsCost === 'number') ? ev.onsCost : 35;
        var onsCost = Math.min(p.cash, onsFee);
        p.cash -= onsCost;
        var onsRes = executeOneNightStand(state, girl);
        onsRes.deltas.unshift({ label: '-€' + onsCost, good: false });
        onsRes.newsAdded = true;
        return onsRes;
      }
      // Start dating!
      var dateFee = (typeof ev.dateCost === 'number') ? ev.dateCost : 30;
      var dCost = Math.min(p.cash, dateFee);
      p.cash -= dCost;
      var startRes = startDating(state, girl, 'A conversa fluiu como magia!');
      startRes.deltas.unshift({ label: '-€' + dCost, good: false });
      startRes.newsAdded = true;
      return startRes;
    }

    // --- 3.5. DEDICATED SINGLE-LIFE DILEMMAS ---
    if (ev.kind === 'single_custom') {
      return resolveSingleScenario(state, ev, choice);
    }

    // --- 4. COUPLE DILEMMAS ---
    if (ev.kind === 'couple_custom') {
      return resolveCoupleScenario(state, ev, choice);
    }

    return null;
  }

  function resolveSingleScenario(state, ev, choice) {
    var p = state.player;
    var rm = ensureState(state);

    if (ev.scenario === 'couples_dinner') {
      if (choice.id === 'joke') {
        p.relations.team = NSB.core.clamp(p.relations.team + 10, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
        return {
          title: 'Alma da Festa!',
          emoji: '😂',
          text: 'Fizeste piadas sobre "ser o único com a carteira inteira à mesa" e até as namoradas dos colegas choraram a rir! O solteiro ganhou a noite!',
          deltas: [{ label: '+10 Equipa', good: true }, { label: '+8 Pessoal', good: true }],
          newsText: '😂 ' + p.name + ' foi o único solteiro no jantar de casais da equipa e acabou ovacionado pela mesa inteira!'
        };
      }
      if (choice.id === 'escape') {
        p.energy = NSB.core.clamp(p.energy + 8, 5, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
        return {
          title: 'Fuga Tática para a Consola!',
          emoji: '🎮',
          text: 'Desapareceste após o pão com manteiga e foste jogar descansado de pijama. Zero drama, máxima paz!',
          deltas: [{ label: '+8⚡', good: true }, { label: '+6 Pessoal', good: true }],
          newsText: '🎮 ' + p.name + ' trocou o jantar de casais por uma noite sossegada em casa.'
        };
      }
      var bc = Math.min(p.cash, 35);
      p.cash -= bc;
      p.relations.team = NSB.core.clamp(p.relations.team + 5, 0, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
      return {
        title: 'Lagosta do Solteiro Feliz!',
        emoji: '🥂',
        text: 'Pediste o prato mais caro e um brinde à liberdade enquanto os colegas dividiam saladas. Inveja pura na mesa!',
        deltas: [{ label: '-€' + bc, good: false }, { label: '+10 Pessoal', good: true }, { label: '+5 Equipa', good: true }],
        newsText: '🥂 ' + p.name + ' celebrou a vida de solteiro em grande estilo no jantar do plantel!'
      };
    }

    if (ev.scenario === 'single_interview') {
      if (choice.id === 'proud') {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 12, 0, 100);
        p.relations.coach = NSB.core.clamp(p.relations.coach + 6, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
        return {
          title: 'Ícone dos Solteiros!',
          emoji: '😎',
          text: 'A frase "Sou casado com o cesto!" virou t-shirt nas bancadas e o treinador aplaudiu a tua maturidade!',
          deltas: [{ label: '+12 Adeptos', good: true }, { label: '+6 Treinador', good: true }, { label: '+6 Pessoal', good: true }],
          newsText: '😎 FRASES DO ANO: "' + p.name + ': Sou casado com o cesto e estou ótimo solteiro!" Adeptos adoraram!'
        };
      }
      if (choice.id === 'flirt') {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 14, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
        return {
          title: 'Caixa de Mensagens a Explodir!',
          emoji: '😉',
          text: 'A tua piscadela de olho em direto derreteu as redes sociais! Passaste a semana no topo das tendências.',
          deltas: [{ label: '+14 Adeptos', good: true }, { label: '+8 Pessoal', good: true }],
          newsText: '🔥 Solteiro mais cobiçado da liga: ' + p.name + ' incendiou as redes com resposta marota em entrevista!'
        };
      }
      p.relations.coach = NSB.core.clamp(p.relations.coach + 9, 0, 100);
      return {
        title: 'Profissionalismo Puro',
        emoji: '🏀',
        text: 'Cortaste o tema com classe. O mister sorriu satisfeito no banco!',
        deltas: [{ label: '+9 Treinador', good: true }],
        newsText: '🏀 ' + p.name + ' mantém vida pessoal blindada e foco absoluto nas quadras.'
      };
    }

    if (ev.scenario === 'bench_notes') {
      if (choice.id === 'frame') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans + 6, 0, 100);
        return {
          title: 'Ego nas Nuvens, Zero Drama!',
          emoji: '🏆',
          text: 'Guardaste os bilhetes como recordação divertida e continuaste livre e leve!',
          deltas: [{ label: '+10 Pessoal', good: true }, { label: '+6 Adeptos', good: true }],
          newsText: '💌 ' + p.name + ' recebeu chuva de bilhetes no pavilhão mas mantém-se fiel à vida de solteiro!'
        };
      }
      if (choice.id === 'wingman') {
        p.relations.team = NSB.core.clamp(p.relations.team + 14, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
        return {
          title: 'Assistência Fora de Campo!',
          emoji: '🤝',
          text: 'O colega tímido ficou emocionado e prometeu passar-te a bola sempre que estiveres livre no canto!',
          deltas: [{ label: '+14 Equipa', good: true }, { label: '+6 Pessoal', good: true }],
          newsText: '🤝 Melhor colega de equipa do ano: ' + p.name + ' fez "assistência amorosa" a um companheiro de plantel!'
        };
      }
      // Call one -> instant fun ONS!
      var fanGirl = generateGirl({ mode: 'balanced' }, state);
      var onsRes = executeOneNightStand(state, fanGirl);
      onsRes.newsAdded = true;
      return onsRes;
    }

    if (ev.scenario === 'blind_date') {
      if (choice.id === 'decline') {
        p.energy = NSB.core.clamp(p.energy + 8, 5, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
        return {
          title: 'Liberdade Preservada!',
          emoji: '😎',
          text: 'Agradeceste ao capitão, explicaste que estás a adorar ser solteiro e aproveitaste o serão só para ti!',
          deltas: [{ label: '+8⚡', good: true }, { label: '+8 Pessoal', good: true }],
          newsText: '😎 ' + p.name + ' recusou encontro às cegas arranjado pelo capitão: "Solteiro por convicção!"'
        };
      }
      if (choice.id === 'fake') {
        p.relations.team = NSB.core.clamp(p.relations.team + 6, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 5, 0, 100);
        return {
          title: '"Namorada no Canadá"!',
          emoji: '🤡',
          text: 'Inventaste uma namorada modelo "que vive no estrangeiro". Ninguém acreditou durante 2 segundos e gozaram contigo o treino inteiro!',
          deltas: [{ label: '+6 Equipa', good: true }, { label: '+5 Pessoal', good: true }],
          newsText: '🤡 Colegas de ' + p.name + ' brincam com a sua misteriosa "namorada invisível no estrangeiro"!'
        };
      }
      var cCost = Math.min(p.cash, 25);
      p.cash -= cCost;
      p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
      var blindGirl = generateGirl({ mode: 'balanced' }, state);
      rm.stats.dates += 1;
      return {
        title: 'Encontro às Cegas: ' + blindGirl.name + '!',
        emoji: '🍷',
        text: 'Conheceste ' + blindGirl.name + ' (' + blindGirl.profession + '). ' + blindGirl.physicalDesc +
          ' O jantar foi super divertido e ela pediu para repetir — queres oficializar ou ficar solteiro?',
        deltas: [{ label: '-€' + cCost, good: false }, { label: '+8 Pessoal', good: true }],
        offersRelationship: true,
        offeredGirl: blindGirl,
        newsText: '🍷 ' + p.name + ' aceitou um encontro às cegas arranjado pelo capitão da equipa!'
      };
    }

    return null;
  }

  function resolveCoupleScenario(state, ev, choice) {
    var rm = ensureState(state);
    var p = state.player;
    var girl = rm.currentGirl || ev.girlSnapshot;
    var gName = girl ? girl.name : 'a tua namorada';
    var spec = girl ? girl.spectrum : 50;
    var gRound = getGlobalRound(state);

    if (ev.scenario === 'meet_mom') {
      if (choice.id === 'skip') {
        p.relations.personal = NSB.core.clamp(p.relations.personal - 12, 0, 100);
        return {
          title: 'Desculpa Esfarrapada!',
          emoji: '🏃',
          text: 'Inventaste um treino secreto ao domingo. Nem a tua mãe nem ' + gName + ' acreditaram!',
          deltas: [{ label: '-12 Pessoal', good: false }],
          newsText: '😅 ' + p.name + ' faltou ao almoço de família e levou raspanete duplo!'
        };
      }
      if (choice.id === 'coach_her') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
        p.relations.coach = NSB.core.clamp(p.relations.coach + 2, 0, 100);
        return {
          title: 'Briefing Tático Antes do Bacalhau!',
          emoji: '🤫',
          text: 'Deste-lhe as regras de ouro à porta: "Elogia o bacalhau e não fales de sexta-feira!" ' + gName + ' seguiu o plano tático quase na perfeição — só escorregou numa piada ao café, mas a tua mãe adorou!',
          deltas: [{ label: '+10 Pessoal', good: true }, { label: '+2 Treinador', good: true }],
          newsText: '🤫 ' + p.name + ' preparou ' + gName + ' para o almoço de família como se fosse uma final da Taça!'
        };
      }
      p.energy = NSB.core.clamp(p.energy - 5, 5, 100);
      if (girl && girl.isMatureActress) {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 14, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans + 8, 0, 100);
        return {
          title: 'O Tio Não Parou de Suar!',
          emoji: '🍲',
          text: gName + ' foi tão charmosa que conquistou a tua mãe a elogiar o bacalhau... enquanto o teu tio engasgou-se três vezes a tentar fingir que não sabia quem ela era! Almoço histórico!',
          deltas: [{ label: '+14 Pessoal', good: true }, { label: '+8 Adeptos', good: true }, { label: '-5⚡', good: false }],
          newsText: '🍲 ' + gName + ' já almoça bacalhau em casa da família de ' + p.name + ' — a relação está séria!'
        };
      }
      if (spec <= 35) {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 16, 0, 100);
        p.relations.coach = NSB.core.clamp(p.relations.coach + 4, 0, 100);
        return {
          title: 'Sogra Apaixonada!',
          emoji: '😇',
          text: 'A tua mãe e ' + gName + ' ficaram melhores amigas em 10 minutos e já trocaram receitas! Ganhaste o campeonato lá em casa.',
          deltas: [{ label: '+16 Pessoal', good: true }, { label: '+4 Treinador', good: true }, { label: '-5⚡', good: false }],
          newsText: '❤️ ' + gName + ' já conquistou a família de ' + p.name + ' num almoço de domingo!'
        };
      }
      p.relations.personal = NSB.core.clamp(p.relations.personal + 11, 0, 100);
      return {
        title: 'Caos Divertido à Mesa!',
        emoji: '😂',
        text: gName + ' soltou duas piadas picantes à sobremesa que deixaram a tua avó a rir às gargalhadas! Acabou por ser o almoço mais animado do ano!',
        deltas: [{ label: '+11 Pessoal', good: true }, { label: '-5⚡', good: false }],
        newsText: '😂 Almoço de domingo com ' + gName + ' rendeu histórias para o ano inteiro na família de ' + p.name + '.'
      };
    }

    if (ev.scenario === 'teammate_dm') {
      if (choice.id === 'confront') {
        p.relations.team = NSB.core.clamp(p.relations.team - 9, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
        return {
          title: 'Tensão no Balneário!',
          emoji: '😤',
          text: 'Encostaste o colega ao cacifo e avisaste-o para apagar o Instagram. ' + gName + ' gostou da atitude, mas o balneário ficou dividido!',
          deltas: [{ label: '+10 Pessoal', good: true }, { label: '-9 Equipa', good: false }],
          newsText: '⚡ Rumores de faíscas no balneário de ' + p.name + ' por causa de mensagens nas redes sociais!'
        };
      }
      if (choice.id === 'prank') {
        p.relations.team = NSB.core.clamp(p.relations.team + 9, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 12, 0, 100);
        return {
          title: 'Partida Lendária!',
          emoji: '😂',
          text: 'Responderam do telemóvel dela a convidá-lo para um café... onde apareceu o preparador físico às 6h da manhã! A equipa inteira chorou a rir!',
          deltas: [{ label: '+12 Pessoal', good: true }, { label: '+9 Equipa', good: true }],
          newsText: '😂 Partida épica de ' + p.name + ' e ' + gName + ' deixou um colega vermelho de vergonha no treino!'
        };
      }
      p.relations.personal = NSB.core.clamp(p.relations.personal + 7, 0, 100);
      p.relations.team = NSB.core.clamp(p.relations.team + 3, 0, 100);
      return {
        title: 'Confiança de Craque',
        emoji: '😎',
        text: 'Riste-te com ' + gName + ' e nem ligaste. Confiança total dentro e fora de campo!',
        deltas: [{ label: '+7 Pessoal', good: true }, { label: '+3 Equipa', good: true }],
        newsText: '😎 ' + p.name + ' ignorou provocações digitais e segue firme com ' + gName + '.'
      };
    }

    if (ev.scenario === 'mature_premiere') {
      if (choice.id === 'attend') {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 22, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 20, 0, 100);
        p.relations.coach = NSB.core.clamp(p.relations.coach - 14, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 10, 5, 100);
        addSecret(rm.currentGirl, 'photos', 'Fotos escandalosas no after-party da gala +18', 2, gRound);
        return {
          title: 'Rei do Tapete Vermelho!',
          emoji: '🎬',
          text: 'Foste de smoking ao lado de ' + gName + '! Ela ganhou o prémio, agradeceu-te no discurso em direto e os teus seguidores triplicaram! O treinador, por outro lado, quase engoliu o apito!',
          deltas: [
            { label: '+22 Adeptos', good: true },
            { label: '+20 Pessoal', good: true },
            { label: '-14 Treinador', good: false },
            { label: '-10⚡', good: false },
            { label: '📹 Segredo!', good: false }
          ],
          newsText: '🎬 BOMBA! ' + p.name + ' desfilou no tapete vermelho de gala +18 ao lado de ' + gName + ' e incendiou as redes!'
        };
      }
      if (choice.id === 'secret') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans + 6, 0, 100);
        return {
          title: 'Disfarce Nível Espião!',
          emoji: '🕶️',
          text: 'Foste de boné, óculos escuros e bigode falso. Ninguém te reconheceu... exceto um fã que pediu autógrafo na casa de banho!',
          deltas: [{ label: '+10 Pessoal', good: true }, { label: '+6 Adeptos', good: true }],
          newsText: '🕶️ Avistamento misterioso: será que o homem de bigode falso na gala de ' + gName + ' era ' + p.name + '?'
        };
      }
      p.relations.personal = NSB.core.clamp(p.relations.personal - 14, 0, 100);
      p.relations.coach = NSB.core.clamp(p.relations.coach + 8, 0, 100);
      return {
        title: 'Ficaste em Casa',
        emoji: '🏀',
        text: 'O mister elogiou o teu profissionalismo, mas ' + gName + ' ficou chateada por ter ido sozinha à estreia!',
        deltas: [{ label: '+8 Treinador', good: true }, { label: '-14 Pessoal', good: false }],
        newsText: '🏀 ' + p.name + ' recusou convite para gala mediática de ' + gName + ' para se focar na época.'
      };
    }

    if (ev.scenario === 'proposes_wild') {
      if (choice.id === 'video') {
        rm.stats.wildNights += 1;
        rm.stats.videosRecorded += 1;
        p.relations.personal = NSB.core.clamp(p.relations.personal + 20, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 10, 5, 100);
        addSecret(rm.currentGirl, 'tape', 'Vídeo adulto caseiro gravado com ' + gName, 3, gRound);
        return {
          title: 'Câmara, Luzes... Segredo!',
          emoji: '📹',
          text: 'Alinhaste na ideia de ' + gName + '! Noite inesquecível — agora há um vídeo muito comprometedor guardado no telemóvel dela...',
          deltas: [{ label: '+20 Pessoal', good: true }, { label: '-10⚡', good: false }, { label: '📹 Segredo!', good: false }],
          newsText: '🔥 ' + p.name + ' apareceu no treino com olheiras mas um sorriso de campeão após noite com ' + gName + '.'
        };
      }
      if (choice.id === 'threesome') {
        var costT = Math.min(p.cash, 60);
        p.cash -= costT;
        p.energy = NSB.core.clamp(p.energy - 14, 5, 100);
        rm.stats.wildNights += 1;
        rm.stats.threesomes += 1;
        var fName = (ev.extraGirl && ev.extraGirl.name) || 'a amiga dela';
        addSecret(rm.currentGirl, 'third_party', 'Noite a três com ' + gName + ' e ' + fName, 3, gRound);
        if (Math.random() < 0.45) {
          p.relations.personal = NSB.core.clamp(p.relations.personal + 16, 0, 100);
          p.relations.fans = NSB.core.clamp(p.relations.fans + 14, 0, 100);
          p.relations.coach = NSB.core.clamp(p.relations.coach - 10, 0, 100);
          return {
            title: 'Apanhados no Room Service!',
            emoji: '🥂',
            text: 'Noite de loucos com ' + gName + ' e ' + fName + '! Só que o empregado do pequeno-almoço tirou uma foto indiscreta no corredor e vendeu o rumor aos jornais!',
            deltas: [{ label: '-€' + costT, good: false }, { label: '-14⚡', good: false }, { label: '+16 Pessoal', good: true }, { label: '+14 Adeptos', good: true }, { label: '-10 Treinador', good: false }, { label: '📹 Segredo!', good: false }],
            newsText: '🥂 ESCÂNDALO VIP: ' + p.name + ', ' + gName + ' e ' + fName + ' protagonizam noite agitada em hotel de 5 estrelas!'
          };
        }
        p.relations.personal = NSB.core.clamp(p.relations.personal + 22, 0, 100);
        return {
          title: 'Lenda Secreta!',
          emoji: '😈',
          text: 'Champanhe, risota e uma noite inesquecível com ' + gName + ' e ' + fName + ' sem ninguém da imprensa descobrir!',
          deltas: [{ label: '-€' + costT, good: false }, { label: '-14⚡', good: false }, { label: '+22 Pessoal', good: true }, { label: '📹 Segredo!', good: false }],
          newsText: '🤫 ' + p.name + ' garante que passou a noite a "rever jogadas de ataque em triângulo" com ' + gName + '.'
        };
      }
      p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
      p.energy = NSB.core.clamp(p.energy + 6, 5, 100);
      return {
        title: 'Modo Romântico Ativado',
        emoji: '🕯️',
        text: gName + ' gozou um bocado contigo por seres "menino certinho", mas acabou a adorar a noite tranquila de vinho e mimos!',
        deltas: [{ label: '+8 Pessoal', good: true }, { label: '+6⚡', good: true }],
        newsText: '🍷 ' + p.name + ' trocou as loucuras por uma noite tranquila com ' + gName + '.'
      };
    }

    if (ev.scenario === 'paparazzi_balcony') {
      if (choice.id === 'buy') {
        var bCost = Math.min(p.cash, 85);
        p.cash -= bCost;
        return {
          title: 'Fotos Destruídas!',
          emoji: '💶',
          text: 'Pagaste €' + bCost + ' e partiste o cartão de memória ao meio. Ninguém vai ver aquelas poses acrobáticas!',
          deltas: [{ label: '-€' + bCost, good: false }],
          newsText: '🤐 Um paparazzo saiu misteriosamente sorridente de perto do pavilhão de ' + p.name + '.'
        };
      }
      if (choice.id === 'excuse') {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 10, 0, 100);
        p.relations.coach = NSB.core.clamp(p.relations.coach - 4, 0, 100);
        return {
          title: '"Alongamentos de Flexibilidade!"',
          emoji: '🤡',
          text: 'A tua desculpa oficial ("estávamos a testar uma nova rotina de mobilidade lombar") virou o melhor meme desportivo do mês!',
          deltas: [{ label: '+10 Adeptos', good: true }, { label: '-4 Treinador', good: false }],
          newsText: '🤡 MEME DO MÊS: ' + p.name + ' garante que fotos picantes na varanda com ' + gName + ' eram "exercícios de alongamento"!'
        };
      }
      p.relations.fans = NSB.core.clamp(p.relations.fans + 15, 0, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
      p.relations.coach = NSB.core.clamp(p.relations.coach - 10, 0, 100);
      return {
        title: 'Capa de Revista!',
        emoji: '📸',
        text: 'Assumiste sem vergonha! As fotos explodiram, ' + gName + ' adorou o teu descaramento e os adeptos aplaudiram — só o treinador é que torceu o nariz!',
        deltas: [{ label: '+15 Adeptos', good: true }, { label: '+10 Pessoal', good: true }, { label: '-10 Treinador', good: false }],
        newsText: '📸 SEM FILTROS! ' + p.name + ' e ' + gName + ' assumem fotos escaldantes na varanda: "Somos jovens e felizes!"'
      };
    }

    if (ev.scenario === 'cute_gesture') {
      if (choice.id === 'gift') {
        var gc = Math.min(p.cash, 60);
        p.cash -= gc;
        p.relations.personal = NSB.core.clamp(p.relations.personal + 24, 0, 100);
        return {
          title: 'Amor no Ponto Máximo!',
          emoji: '💍',
          text: gName + ' quase saltou para o teu colo de felicidade! Relação mais forte do que nunca.',
          deltas: [{ label: '-€' + gc, good: false }, { label: '+24 Pessoal', good: true }],
          newsText: '💝 ' + p.name + ' surpreendeu ' + gName + ' com um presente especial após jantar romântico.'
        };
      }
      if (choice.id === 'embrace') {
        var ec = Math.min(p.cash, 25);
        p.cash -= ec;
        p.relations.personal = NSB.core.clamp(p.relations.personal + 15, 0, 100);
        return {
          title: 'Serão Romântico',
          emoji: '❤️',
          text: 'O jantar caseiro estava delicioso e passaram horas a planear férias juntos!',
          deltas: [{ label: '-€' + ec, good: false }, { label: '+15 Pessoal', good: true }],
          newsText: '❤️ ' + p.name + ' e ' + gName + ' vivem fase de pura sintonia fora das quadras.'
        };
      }
      p.energy = NSB.core.clamp(p.energy + 10, 5, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal - 7, 0, 100);
      return {
        title: 'Dormiste Cedo',
        emoji: '😴',
        text: 'Recuperaste bem o sono, mas ' + gName + ' ficou um pouco desiludida por saíres a correr da mesa.',
        deltas: [{ label: '+10⚡', good: true }, { label: '-7 Pessoal', good: false }],
        newsText: '😴 ' + p.name + ' privilegiou o descanso físico, deixando o jantar romântico mais curto.'
      };
    }

    if (ev.scenario === 'ex_3am') {
      var exObj = ev.girlSnapshot;
      var exName3 = exObj ? exObj.name : 'a tua ex';
      if (choice.id === 'block') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
        return {
          title: 'Fidelidade Exemplar!',
          emoji: '😇',
          text: 'Bloqueaste ' + exName3 + ' sem hesitar e viraste-te para o outro lado. Zero dramas!',
          deltas: [{ label: '+6 Pessoal', good: true }],
          newsText: '😇 ' + p.name + ' manteve-se fiel e focado na relação atual.'
        };
      }
      if (choice.id === 'show') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 14, 0, 100);
        return {
          title: 'Transparência Total!',
          emoji: '📱',
          text: 'Mostraste a mensagem a ' + gName + ' ao pequeno-almoço. Ela riu-se, deu-te um beijo e respondeu ela própria com um emoji de troféu 🏆!',
          deltas: [{ label: '+14 Pessoal', good: true }],
          newsText: '🏆 Relação de aço: ' + p.name + ' e ' + gName + ' riram juntos de uma tentativa de aproximação do passado.'
        };
      }
      // Sneak out to ex!
      if (Math.random() < 0.6) {
        p.relations.personal = NSB.core.clamp(p.relations.personal - 26, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans - 8, 0, 100);
        archiveBreakup(
          state,
          'cheated',
          '🚨 ESCÂNDALO DA MADRUGADA! ' + gName + ' acordou às 4h e apanhou a fuga de ' + p.name + ' para casa da ex ' + exName3 + '!'
        );
        return {
          title: 'Apanhado na Fuga às 4h!',
          emoji: '🚨',
          text: gName + ' acordou com o barulho das chaves, viu a mensagem no ecrã e acabou contigo na hora! ' + exName3 + ' também trancou a porta ao ouvir a confusão!',
          deltas: [{ label: '-26 Pessoal', good: false }, { label: '-8 Adeptos', good: false }],
          newsAdded: true
        };
      }
      p.energy = NSB.core.clamp(p.energy - 14, 5, 100);
      return {
        title: 'Recaída Secreta...',
        emoji: '😈',
        text: 'Escapaste e voltaste antes do amanhecer sem ' + gName + ' acordar. Chegaste ao treino a bocejar mas com o segredo intacto!',
        deltas: [{ label: '-14⚡', good: false }],
        newsAdded: true
      };
    }

    if (ev.scenario === 'drawer_caught') {
      if (choice.id === 'own') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 14, 0, 100);
        if (rm.currentGirl) addIntimacy(rm.currentGirl, 10);
        return {
          title: 'Sem Vergonha Nenhuma!',
          emoji: '😎',
          text: 'A tua mãe desligou em choque e nunca mais tocou nas tuas gavetas — e ' + gName + ' riu-se tanto da tua frontalidade que te prometeu estrear o chicote outra vez à noite!',
          deltas: [{ label: '+14 Pessoal', good: true }, { label: '+10 Intimidade 🔥', good: true }],
          newsAdded: true
        };
      }
      if (choice.id === 'lie') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 6, 0, 100);
        return {
          title: '"Equipamento de Crossfit"!',
          emoji: '🤡',
          text: 'A tua mãe respondeu: "Desde quando é que o crossfit precisa de coleira com sininho e chicote cor-de-rosa?!" Ao menos morreste a rir com ' + gName + '!',
          deltas: [{ label: '+6 Pessoal', good: true }],
          newsAdded: true
        };
      }
      p.relations.personal = NSB.core.clamp(p.relations.personal - 8, 0, 100);
      return {
        title: 'Sacudiste a Água do Capote!',
        emoji: '😅',
        text: gName + ' ficou vermelha quando a tua mãe lhe perguntou pela "peça de teatro"! Levaste um sermão dela em casa!',
        deltas: [{ label: '-8 Pessoal', good: false }],
        newsAdded: true
      };
    }

    if (ev.scenario === 'locker_marks') {
      if (choice.id === 'proud') {
        p.relations.team = NSB.core.clamp(p.relations.team + 10, 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal + 8, 0, 100);
        return {
          title: 'Respeito Total no Balneário!',
          emoji: '😏',
          text: 'Assumiste de peito aberto e metade da equipa bateu palmas em inveja! "Ensina-nos, mestre!", gritou o base suplente!',
          deltas: [{ label: '+10 Equipa', good: true }, { label: '+8 Pessoal', good: true }],
          newsAdded: true
        };
      }
      if (choice.id === 'roast') {
        p.relations.team = NSB.core.clamp(p.relations.team + 8, 0, 100);
        p.relations.fans = NSB.core.clamp(p.relations.fans + 4, 0, 100);
        return {
          title: 'Contra-Ataque Letal!',
          emoji: '😂',
          text: 'Calaste o balneário inteiro com a resposta e acabaram todos a rir-se do capitão!',
          deltas: [{ label: '+8 Equipa', good: true }, { label: '+4 Adeptos', good: true }],
          newsAdded: true
        };
      }
      p.relations.team = NSB.core.clamp(p.relations.team + 3, 0, 100);
      return {
        title: '"Alergia ao Amaciador"!',
        emoji: '🤥',
        text: 'Ninguém acreditou durante meio segundo e colaram-te um autocolante "Cuidado: Morde" no cacifo!',
        deltas: [{ label: '+3 Equipa', good: true }],
        newsAdded: true
      };
    }

    if (ev.scenario === 'pregame_tease') {
      if (choice.id === 'fire') {
        var modF = applyMatchModifier(state, 'adrenaline-rush');
        p.relations.personal = NSB.core.clamp(p.relations.personal + 10, 0, 100);
        return {
          title: 'Entraste em Modo Fera!',
          emoji: '🔥',
          text: 'Ficaste com a cabeça a mil e uma motivação absurda para destruir o adversário e voar para casa depois do apito final!',
          deltas: [{ label: '+10 Pessoal', good: true }, { label: modF.emoji + ' Próx. Jogo: ' + modF.effectText, good: true }],
          newsAdded: true
        };
      }
      if (choice.id === 'reply') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 15, 0, 100);
        if (rm.currentGirl) addIntimacy(rm.currentGirl, 10);
        return {
          title: 'Clima a Ferver Antes do Tip-Off!',
          emoji: '😈',
          text: 'Mandaste-lhe uma promessa bem suja em resposta e ela respondeu com três emojis de algemas e foguinhos! A noite hoje promete!',
          deltas: [{ label: '+15 Pessoal', good: true }, { label: '+10 Intimidade 🔥', good: true }],
          newsAdded: true
        };
      }
      p.relations.team = NSB.core.clamp(p.relations.team + 9, 0, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal - 6, 0, 100);
      return {
        title: 'O Colega Ficou de Olhos Esbugalhados!',
        emoji: '📱',
        text: 'O poste da equipa espreitou o ecrã sem querer, engasgou-se com a bebida energética e quase deixou cair a garrafa! "Cuidado, mano!"',
        deltas: [{ label: '+9 Equipa', good: true }, { label: '-6 Pessoal', good: false }],
        newsAdded: true
      };
    }

    if (ev.scenario === 'club_dinner_remote') {
      if (choice.id === 'press') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 22, 0, 100);
        if (rm.currentGirl) {
          addIntimacy(rm.currentGirl, 14);
          addSecret(rm.currentGirl, 'bedroom_stunt', 'Escândalo do controlo remoto no jantar do clube', 3, gRound);
        }
        p.relations.coach = NSB.core.clamp(p.relations.coach - 6, 0, 100);
        return {
          title: 'Turbo Durante o Discurso do Mister!!',
          emoji: '📳',
          text: 'Carregaste no máximo justo quando o treinador dizia "Precisamos de concentração máxima!" — ' + gName + ' deixou cair o garfo, soltou um suspiro alto e puxou-te para fora do salão!',
          deltas: [{ label: '+22 Pessoal', good: true }, { label: '+14 Intimidade 🔥', good: true }, { label: '-6 Treinador', good: false }, { label: '📹 Segredo!', good: false }],
          newsText: '🍷 Mistério no jantar de gala: ' + p.name + ' e ' + gName + ' desapareceram subitamente a meio do discurso do treinador!'
        };
      }
      if (choice.id === 'reverse') {
        p.relations.personal = NSB.core.clamp(p.relations.personal + 20, 0, 100);
        if (rm.currentGirl) addIntimacy(rm.currentGirl, 12);
        return {
          title: 'Escapadinha na Casa de Banho VIP!',
          emoji: '🔥',
          text: 'Desapareceram os dois durante 15 minutos entre o prato de peixe e a sobremesa e voltaram despenteados — os colegas perceberam logo tudo e ergueram os copos!',
          deltas: [{ label: '+20 Pessoal', good: true }, { label: '+12 Intimidade 🔥', good: true }],
          newsAdded: true
        };
      }
      p.relations.coach = NSB.core.clamp(p.relations.coach + 6, 0, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal - 5, 0, 100);
      return {
        title: 'Contenção Heróica!',
        emoji: '😇',
        text: 'Mantiveste o comando desligado até ao fim do jantar, mas ' + gName + ' sussurrou-te ao ouvido: "Em casa vais pagar pela cobardia!"',
        deltas: [{ label: '+6 Treinador', good: true }, { label: '-5 Pessoal', good: false }],
        newsAdded: true
      };
    }

    return null;
  }

  function buildBetPayoffDilemma(state, payoff) {
    var rm = ensureState(state);
    var girl = rm.currentGirl;
    if (!girl || !payoff) return null;
    var ratingTxt = typeof payoff.rating === 'number' ? payoff.rating.toFixed(1) : '6.0';
    var betRole = payoff.role || (girl.bdsmRole !== 'vanilla' ? girl.bdsmRole : 'switch');

    if (payoff.wonBet) {
      var winPrompt = betRole === 'girl_dom'
        ? ('Cumpriste a meta exigida (≥ ' + payoff.targetRating.toFixed(1) + ')! ' + girl.name + ' mandou-te SMS mal saíste do duche: "Bom menino... hoje escapaste ao chicote e tens direito ao prémio máximo!"')
        : ('Cumpriste a meta (≥ ' + payoff.targetRating.toFixed(1) + ')! ' + girl.name + ' já te mandou mensagem mal saíste do duche: "Promessa é dívida, campeão — escolhe o que queres de mim hoje à noite!"');
      return {
        id: 'rom-bet-won-' + Date.now(),
        kind: 'bdsm_bet_payoff',
        role: betRole,
        wonBet: true,
        girlSnapshot: girl,
        category: 'APOSTA GANHA',
        emoji: '👑',
        title: 'Aposta Ganha (Nota ' + ratingTxt + ') — Cobra o Prémio!',
        text: winPrompt,
        choices: [
          { id: 'claim_full', label: '🔥 Cobrar tudo: lingerie nova + sessão picante sem travões (-10⚡)' },
          { id: 'claim_chill', label: '🌹 Celebrar com calma e intimidade sem gastar energia extra' }
        ]
      };
    }

    return {
      id: 'rom-bet-lost-' + Date.now(),
      kind: 'bdsm_bet_payoff',
      role: betRole,
      wonBet: false,
      girlSnapshot: girl,
      category: 'HORA DO CASTIGO',
      emoji: '👠',
      title: 'Perdeste a Aposta (Nota ' + ratingTxt + ') — Castigo!',
      text: 'Ficaste abaixo da meta (' + payoff.targetRating.toFixed(1) + ')! ' + girl.name + ' já te espera em casa de salto alto, coleira na mão e sorriso malicioso: "Jogaste mal... agora ajoelha-te e paga a aposta!"',
      choices: [
        { id: 'accept_punishment', label: '⛓️ Aceitar o castigo completo (Alto +Intimidade · Risco Debuff!)' },
        { id: 'chicken', label: '🐔 Tentar fugir à aposta e inventar desculpas' }
      ]
    };
  }

  // =========================================================================
  // POST-MATCH LIFECYCLE HOOK
  // =========================================================================
  function onPostMatch(state, summary) {
    var rm = ensureState(state);
    rm.actedThisRound = false;

    // Tick down & expire temporary next-match romance buffs/debuffs
    if (Array.isArray(rm.tempModifiers) && rm.tempModifiers.length) {
      rm.tempModifiers = rm.tempModifiers
        .map(function (m) {
          var copy = Object.assign({}, m);
          copy.gamesLeft = (copy.gamesLeft || 1) - 1;
          return copy;
        })
        .filter(function (m) { return m.gamesLeft > 0; });
    }

    // Evaluate active spicy BDSM match bet (if any!)
    if (rm.currentGirl && rm.currentGirl.activeBet && summary && !summary.didNotPlay) {
      var bet = rm.currentGirl.activeBet;
      var rating = typeof summary.rating === 'number' ? summary.rating : 6.0;
      rm.pendingBetPayoff = {
        girlId: rm.currentGirl.id,
        role: bet.role,
        targetRating: bet.targetRating || 7.0,
        rating: rating,
        wonBet: rating >= (bet.targetRating || 7.0)
      };
      rm.currentGirl.activeBet = null;
    }

    // Refresh dating pool passively when single
    if (!rm.currentGirl) {
      refreshDatingPool(state, rm.matchPoolMode || 'balanced');
    } else if (state.player.relations.personal <= 15) {
      var exName = rm.currentGirl.name;
      archiveBreakup(
        state,
        'neglect',
        '💔 ' + exName + ' terminou contigo por falta de atenção! "Só tens olhos para o cesto!", disse antes de bater a porta.'
      );
    }
  }

  function getSkillModifiers(state) {
    var rm = state && state.modules && state.modules.romance;
    if (!rm || !Array.isArray(rm.tempModifiers) || !rm.tempModifiers.length) return null;
    var total = {};
    rm.tempModifiers.forEach(function (m) {
      if (!m || !m.mods) return;
      Object.keys(m.mods).forEach(function (k) {
        total[k] = (total[k] || 0) + m.mods[k];
      });
    });
    return total;
  }

  function getModifierSummaries(state) {
    var rm = state && state.modules && state.modules.romance;
    if (!rm) return [];
    var out = Array.isArray(rm.tempModifiers) ? rm.tempModifiers.slice() : [];
    if (rm.currentGirl && rm.currentGirl.activeBet) {
      out.push({
        id: 'active-bet',
        kind: 'buff',
        emoji: '🎯',
        label: 'Aposta Picante Ativa',
        effectText: rm.currentGirl.activeBet.desc,
        gamesLeft: 1
      });
    }
    return out;
  }

  // =========================================================================
  // PUBLIC API & CLEAN REGISTRATION INTO CORE ENGINE
  // =========================================================================
  NSB.modules.romance = {
    ensureState: ensureState,
    ensureGirlProgression: ensureGirlProgression,
    getSpectrumTier: getSpectrumTier,
    generateGirl: generateGirl,
    refreshDatingPool: refreshDatingPool,
    startDating: startDating,
    approachCandidate: approachCandidate,
    performActivity: performActivity,
    performBedroomExperiment: performBedroomExperiment,
    performBdsmSession: performBdsmSession,
    setMatchBet: setMatchBet,
    performSingleActivity: performSingleActivity,
    breakUp: breakUp,
    cheatOneNightStand: cheatOneNightStand,
    syncLegacyPartner: syncLegacyPartner
  };

  // Register as an optional Event Provider in NSB.systems.event
  NSB.systems.event.registerProvider({
    id: 'romance',
    name: 'Romance & Tabloides',
    isEnabled: function (state) {
      return NSB.core.isModuleEnabled(state, 'romance');
    },
    weight: function (state) {
      var rm = ensureState(state);
      // Higher weight when dating or when ex drama is spicy, balanced with core basketball dilemmas
      return rm && rm.currentGirl ? 50 : 40;
    },
    hasPriorityEvent: function (state) {
      var rm = ensureState(state);
      return Boolean((rm && rm.pendingBetPayoff && rm.currentGirl) || findDueDrama(state));
    },
    pickEvent: function (state, opts) {
      var rm = ensureState(state);
      if (rm && rm.pendingBetPayoff && rm.currentGirl) {
        var betEv = buildBetPayoffDilemma(state, rm.pendingBetPayoff);
        if (betEv) return betEv;
      }
      var due = findDueDrama(state);
      if (due) {
        var dramaEv = buildDramaDilemma(state, due);
        if (dramaEv) return dramaEv;
      }
      if (opts && opts.priorityOnly) return null;

      if (rm.currentGirl) {
        return buildCoupleDilemma(state);
      }
      return buildSingleDilemma(state);
    },
    hydrateEvent: function (state, ev) {
      if (!ev) return ev;
      if (ev.girlSnapshot && NSB.modules.romanceUI) {
        var copy = Object.assign({}, ev);
        copy.customHeaderHtml = NSB.modules.romanceUI.renderEventGirlBanner(ev.girlSnapshot);
        return copy;
      }
      return ev;
    },
    resolveEvent: function (state, ev, choiceIndex) {
      return resolveRomanceDilemma(state, ev, choiceIndex);
    },
    onPostMatch: onPostMatch
  });

  // Register metadata as an optional pluggable module in NSB.core
  NSB.core.registerModule({
    id: 'romance',
    defaultEnabled: false,
    name: 'Romance & Tabloides',
    emoji: '💘',
    description: 'Namoradas (Good-Girl ↔ Bad-Girl), descrições físicas, Atriz Matura, One Night Stands e chantagens cómicas.',
    lifeTabId: 'romance',
    lifeTabLabel: 'Romance',
    onMigrate: function (state) {
      if (!NSB.core.isModuleEnabled(state, 'romance')) return;
      ensureState(state);
      syncLegacyPartner(state);
    },
    renderLifeTab: function (container, state) {
      if (NSB.modules.romanceUI) {
        NSB.modules.romanceUI.renderLifeTab(container, state);
      }
    },
    getHubChip: function (state) {
      if (!NSB.core.isModuleEnabled(state, 'romance')) return null;
      var rm = ensureState(state);
      if (rm && rm.currentGirl) {
        var tier = getSpectrumTier(rm.currentGirl.spectrum);
        var label = rm.currentGirl.isMatureActress
          ? ('💋 ' + rm.currentGirl.name.split(' ')[0] + ' (Atriz Matura)')
          : (tier.emoji + ' ' + rm.currentGirl.name.split(' ')[0] + ' (' + tier.label + ')');
        return label;
      }
      return null;
    },
    getSkillModifiers: getSkillModifiers,
    getModifierSummaries: getModifierSummaries
  });
})(window.NSB);
