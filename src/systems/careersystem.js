(function (NSB) {
  'use strict';

  var LIFE_ACTIONS = [
    {
      id: 'coach-talk',
      title: 'Reunião Tática',
      target: 'Treinador',
      emoji: '📋',
      costCash: 0,
      costEnergy: 8,
      desc: 'Fala com o mister sobre o teu papel e jogadas ensaiadas.',
      effectText: '+8 Treinador · -8⚡',
      apply: function (p) {
        p.relations.coach = NSB.core.clamp(p.relations.coach + 8, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 8, 5, 100);
      }
    },
    {
      id: 'team-hangout',
      title: 'Almoço com Colegas',
      target: 'Equipa',
      emoji: '🍔',
      costCash: 25,
      costEnergy: 6,
      desc: 'Paga uns hambúrgueres à equipa depois do treino matinal.',
      effectText: '+10 Equipa · -€25 · -6⚡',
      apply: function (p) {
        p.cash -= 25;
        p.relations.team = NSB.core.clamp(p.relations.team + 10, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 6, 5, 100);
      }
    },
    {
      id: 'fans-autographs',
      title: 'Sessão de Autógrafos',
      target: 'Adeptos',
      emoji: '📸',
      costCash: 0,
      costEnergy: 10,
      desc: 'Tira fotos com os adeptos na praça junto ao pavilhão.',
      effectText: '+10 Adeptos · -10⚡',
      apply: function (p) {
        p.relations.fans = NSB.core.clamp(p.relations.fans + 10, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 10, 5, 100);
      }
    },
    {
      id: 'personal-date',
      title: 'Jantar Romântico / Amigos',
      target: 'Vida Pessoal',
      emoji: '❤️',
      costCash: 30,
      costEnergy: 6,
      desc: 'Tempo de qualidade fora do pavilhão. Pode gerar romance!',
      effectText: '+14 Vida Pessoal · -€30 · -6⚡',
      apply: function (p, state) {
        p.cash -= 30;
        p.relations.personal = NSB.core.clamp(p.relations.personal + 14, 0, 100);
        p.energy = NSB.core.clamp(p.energy - 6, 5, 100);
        // Classic NSS fallback partner creation ONLY when optional Romance module is not enabled
        var romanceActive = Boolean(NSB.modules && NSB.modules.romance && NSB.core.isModuleEnabled(state, 'romance'));
        if (!romanceActive && !p.partner.active && p.relations.personal >= 68 && Math.random() < 0.55) {
          var names = NSB.data.PARTNER_NAMES;
          p.partner.active = true;
          p.partner.name = names[Math.floor(Math.random() * names.length)];
          p.partner.metRound = state.season.round + 1;
          NSB.core.addNews(state, '💘', 'Novo romance! Começaste a namorar com ' + p.partner.name + '!');
        }
      }
    },
    {
      id: 'partner-gift',
      title: 'Oferecer Presente Especial',
      target: 'Cara-Metade',
      emoji: '💐',
      costCash: 55,
      costEnergy: 0,
      desc: 'Flores, joia ou escapadinha sem gastar energia física!',
      effectText: '+22 Vida Pessoal · -€55 · 0⚡',
      apply: function (p) {
        p.cash -= 55;
        p.relations.personal = NSB.core.clamp(p.relations.personal + 22, 0, 100);
      }
    },
    {
      id: 'rest-recovery',
      title: 'Descanso Total',
      target: 'Energia & Carga',
      emoji: '🛋️',
      costCash: 0,
      costEnergy: 0,
      desc: 'Ficas em casa a dormir cedo, alongas e recuperas as pernas.',
      effectText: '+32⚡ · -28 Carga · -2 Vida Pessoal',
      apply: function (p, state) {
        var passiveBonus = NSB.core.getPassiveEnergyRecovery ? Math.round(NSB.core.getPassiveEnergyRecovery(state) * 0.35) : 0;
        var loadBonus = NSB.core.getPassiveFatigueClear ? Math.round(NSB.core.getPassiveFatigueClear(state) * 0.35) : 0;
        p.energy = NSB.core.clamp(p.energy + 32 + passiveBonus, 0, 100);
        p.fatigueLoad = NSB.core.clamp((p.fatigueLoad || 0) - (28 + loadBonus), 0, 100);
        p.relations.personal = NSB.core.clamp(p.relations.personal - 2, 0, 100);
      }
    }
  ];

  NSB.systems.career = {
    LIFE_ACTIONS: LIFE_ACTIONS,

    drinkConsumable: function (state, itemId) {
      var item = NSB.data.CONSUMABLES.find(function (c) { return c.id === itemId; });
      if (!item) return { ok: false, msg: 'Item inválido.' };

      var curEnergy = Math.round(state.player.energy || 0);
      var curLoad = Math.round(state.player.fatigueLoad || 0);
      var needsEnergy = curEnergy < 100;
      var needsLoad = Boolean(item.fatigueClear && curLoad > 0);
      var needsFresh = Boolean(item.grantsFreshBoost && !state.player.freshBoost);
      if (!needsEnergy && !needsLoad && !needsFresh) {
        return { ok: false, msg: 'Energia já está no máximo!' };
      }

      var inv = state.player.inventory.consumables;
      var count = inv[itemId] || 0;

      if (count > 0) {
        inv[itemId] = count - 1;
      } else {
        if (state.player.cash < item.price) {
          return { ok: false, msg: 'Saldo insuficiente (€' + item.price + ').' };
        }
        state.player.cash -= item.price;
      }

      var before = state.player.energy;
      state.player.energy = NSB.core.clamp(state.player.energy + item.energyGain, 0, 100);
      var gained = Math.round(state.player.energy - before);
      var loadBefore = state.player.fatigueLoad || 0;
      var loadCleared = 0;
      if (item.fatigueClear) {
        state.player.fatigueLoad = NSB.core.clamp(loadBefore - item.fatigueClear, 0, 100);
        loadCleared = Math.round(loadBefore - state.player.fatigueLoad);
      }
      if (item.grantsFreshBoost) {
        state.player.freshBoost = true;
      }
      if (NSB.core.audio) NSB.core.audio.cash();
      var extra = [];
      if (loadCleared > 0) extra.push('-' + loadCleared + ' Carga');
      if (item.grantsFreshBoost) extra.push('🧊 -40% desgaste próx. jogo!');
      return {
        ok: true,
        energyGain: item.energyGain,
        fatigueClear: item.fatigueClear || 0,
        loadCleared: loadCleared,
        msg: item.emoji + ' +' + gained + '% Energia!' + (extra.length ? ' (' + extra.join(' · ') + ')' : '')
      };
    },

    drinkQuickEnergy: function (state) {
      var inv = state.player.inventory.consumables || {};
      // Never auto-burn an expensive Physio mid-match; prefer NRG, then Massage, then Shake
      var order = ['nrg-can', 'recovery-massage', 'protein-shake'];
      for (var i = 0; i < order.length; i++) {
        if ((inv[order[i]] || 0) > 0) {
          return this.drinkConsumable(state, order[i]);
        }
      }
      return this.drinkConsumable(state, 'nrg-can');
    },

    buyConsumablePack: function (state, itemId) {
      var item = NSB.data.CONSUMABLES.find(function (c) { return c.id === itemId; });
      if (!item || !item.packPrice) return { ok: false, msg: 'Pack indisponível.' };
      if (state.player.cash < item.packPrice) {
        return { ok: false, msg: 'Precisas de €' + item.packPrice + '.' };
      }
      state.player.cash -= item.packPrice;
      state.player.inventory.consumables[itemId] = (state.player.inventory.consumables[itemId] || 0) + item.packQty;
      if (NSB.core.audio) NSB.core.audio.cash();
      return { ok: true, msg: 'Compraste Pack ' + item.packQty + 'x ' + item.name + '!' };
    },

    buyConsumableToBag: function (state, itemId) {
      var item = NSB.data.CONSUMABLES.find(function (c) { return c.id === itemId; });
      if (!item) return { ok: false, msg: 'Item inválido.' };
      if (state.player.cash < item.price) {
        return { ok: false, msg: 'Precisas de €' + item.price + '.' };
      }
      state.player.cash -= item.price;
      state.player.inventory.consumables[itemId] = (state.player.inventory.consumables[itemId] || 0) + 1;
      if (NSB.core.audio) NSB.core.audio.cash();
      return { ok: true, msg: 'Compraste ' + item.name + '!' };
    },

    buyGear: function (state, gearId) {
      var item = NSB.data.GEAR.find(function (g) { return g.id === gearId; });
      if (!item) return { ok: false, msg: 'Equipamento inválido.' };
      if (state.player.inventory.gearOwned.indexOf(gearId) !== -1) {
        state.player.inventory.gearEquipped[item.slot] = gearId;
        if (NSB.core.audio) NSB.core.audio.click();
        return { ok: true, msg: item.name + ' equipado!' };
      }
      if (state.player.cash < item.price) {
        return { ok: false, msg: 'Precisas de €' + item.price + '.' };
      }
      state.player.cash -= item.price;
      state.player.inventory.gearOwned.push(gearId);
      state.player.inventory.gearEquipped[item.slot] = gearId;
      if (NSB.core.audio) NSB.core.audio.cash();
      NSB.core.addNews(state, item.emoji, 'Novo equipamento: ' + item.name + ' (' + item.effectText + ').');
      return { ok: true, msg: 'Compraste e equipaste ' + item.name + '!' };
    },

    buyLifestyle: function (state, lifeId) {
      var item = NSB.data.LIFESTYLE.find(function (l) { return l.id === lifeId; });
      if (!item) return { ok: false, msg: 'Artigo inválido.' };
      if (state.player.inventory.lifestyleOwned.indexOf(lifeId) !== -1) {
        return { ok: false, msg: 'Já tens este artigo!' };
      }
      if (state.player.cash < item.price) {
        return { ok: false, msg: 'Precisas de €' + item.price + '.' };
      }
      state.player.cash -= item.price;
      state.player.inventory.lifestyleOwned.push(lifeId);

      if (item.instantEffects) {
        Object.keys(item.instantEffects).forEach(function (relKey) {
          state.player.relations[relKey] = NSB.core.clamp(
            state.player.relations[relKey] + item.instantEffects[relKey], 0, 100
          );
        });
      }

      if (NSB.core.audio) NSB.core.audio.cash();
      NSB.core.addNews(state, item.emoji, 'Upgrade de estilo de vida: compraste ' + item.name + '!');
      return { ok: true, msg: 'Compraste ' + item.name + '!' };
    },

    // Classic NSS: Sell owned lifestyle property for 60% cash!
    sellLifestyle: function (state, lifeId) {
      var idx = state.player.inventory.lifestyleOwned.indexOf(lifeId);
      if (idx === -1) return { ok: false, msg: 'Não tens este artigo.' };
      var item = NSB.data.LIFESTYLE.find(function (l) { return l.id === lifeId; });
      if (!item) return { ok: false, msg: 'Artigo inválido.' };
      var refund = Math.round(item.price * 0.6);
      state.player.inventory.lifestyleOwned.splice(idx, 1);
      state.player.cash += refund;
      state.player.relations.fans = NSB.core.clamp(state.player.relations.fans - 3, 0, 100);
      if (NSB.core.audio) NSB.core.audio.cash();
      NSB.core.addNews(state, '💶', 'Vendeste ' + item.name + ' por €' + refund + '.');
      return { ok: true, msg: 'Vendeste ' + item.name + ' (+€' + refund + ')!' };
    },

    hireStaff: function (state, role, staffId) {
      var list = role === 'agent' ? NSB.data.AGENTS : NSB.data.TRAINERS;
      var person = list.find(function (x) { return x.id === staffId; });
      if (!person) return { ok: false, msg: 'Staff inválido.' };
      var key = role === 'agent' ? 'agentId' : 'trainerId';

      if (state.player.staff[key] === staffId) {
        return { ok: false, msg: 'Já está na tua equipa!' };
      }
      if (state.player.cash < person.hireFee) {
        return { ok: false, msg: 'Precisas de €' + person.hireFee + ' de taxa de contratação.' };
      }
      state.player.cash -= person.hireFee;
      state.player.staff[key] = staffId;
      if (NSB.core.audio) NSB.core.audio.cash();
      NSB.core.addNews(state, person.emoji, 'Novo Staff contratado: ' + person.name + '!');
      return { ok: true, msg: 'Contrataste ' + person.name + '!' };
    },

    fireStaff: function (state, role) {
      var key = role === 'agent' ? 'agentId' : 'trainerId';
      if (!state.player.staff[key]) return { ok: false, msg: 'Sem contrato ativo.' };
      state.player.staff[key] = null;
      return { ok: true, msg: 'Contrato rescindido.' };
    },

    signSponsor: function (state, sponsorId) {
      var sp = NSB.data.SPONSORS.find(function (s) { return s.id === sponsorId; });
      if (!sp) return { ok: false, msg: 'Patrocinador inválido.' };
      var stars = NSB.core.getStarRating(state);
      var agent = NSB.core.getActiveAgent(state);
      var fanDiscount = agent ? (agent.tier === 3 ? 10 : (agent.tier === 2 ? 5 : 0)) : 0;
      var reqFans = Math.max(5, sp.minFans - fanDiscount);

      if (state.player.relations.fans < reqFans) {
        return { ok: false, msg: 'Precisas de ' + reqFans + '% de Adeptos.' };
      }
      if (stars < sp.minStars) {
        return { ok: false, msg: 'Precisas de ' + sp.minStars.toFixed(1) + '★ de reputação.' };
      }
      state.player.sponsor = { id: sp.id, gamesLeft: sp.duration };
      if (NSB.core.audio) NSB.core.audio.cash();
      NSB.core.addNews(state, sp.emoji, 'Novo patrocínio assinado com ' + sp.name + ' (€' + sp.perMatch + '/jogo)!');
      return { ok: true, msg: 'Contrato assinado com ' + sp.name + '!' };
    },

    performLifeAction: function (state, actionId) {
      var action = LIFE_ACTIONS.find(function (a) { return a.id === actionId; });
      if (!action) return { ok: false, msg: 'Ação inválida.' };
      if (actionId === 'rest-recovery' && state.player.restedThisRound) {
        return { ok: false, msg: 'Já fizeste o teu Descanso Total antes deste jogo!' };
      }
      if (state.player.cash < action.costCash) {
        return { ok: false, msg: 'Precisas de €' + action.costCash + '.' };
      }
      if (state.player.energy < action.costEnergy + 5 && action.costEnergy > 0) {
        return { ok: false, msg: 'Energia demasiado baixa!' };
      }

      action.apply(state.player, state);
      state.player.interactedThisRound = true;
      if (actionId === 'rest-recovery') {
        state.player.restedThisRound = true;
      }
      if (NSB.core.audio) NSB.core.audio.click();
      return { ok: true, msg: action.emoji + ' ' + action.title + ' concluído!' };
    },

    applyPostMatchCareer: function (state, result) {
      var p = state.player;
      var preservedFibaClause = p.contract && p.contract.fibaReleaseClause;
      var div = NSB.data.getDivision(p.divisionId);
      var comp = result.competition || 'league';
      var won = result.won;
      var didNotPlay = Boolean(result.didNotPlay);
      var rating = didNotPlay ? 6.0 : result.rating;
      var mvp = !didNotPlay && won && (rating >= 8.2 || result.tripleDouble || (result.doubleDouble && rating >= 7.7));

      // Wages, Contract Bonuses (now rewards Assists too for PGs!), Cup/Intl/Euro Bonuses & Staff Fees
      var isSummerFiba = comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
      var isIntlComp = comp === 'intl' || comp === 'fiba_windows' || isSummerFiba;
      var baseWage = isIntlComp ? Math.round(p.wage * 1.35) : p.wage;
      var contractWinBonus = (p.contract && typeof p.contract.winBonus === 'number' && isFinite(p.contract.winBonus))
        ? p.contract.winBonus
        : div.winBonus;
      var winBonus = won ? contractWinBonus : 0;
      var isWorldState = NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state);
      if (comp === 'cup' && won) {
        var cupIsFinal = Boolean(result.fixture && (result.fixture.isFinal ||
          (result.fixture.stageIndex === 2 && !isWorldState)));
        winBonus += (cupIsFinal ? 250 : 65);
      }
      if (isIntlComp && won) winBonus += 120;
      if (comp === 'euroleague' && won) {
        var euroFinalWin = Boolean(result.fixture && (result.fixture.isFinal ||
          result.fixture.stageKey === 'final' ||
          String(result.fixture.stageName || '').toLowerCase() === 'final'));
        winBonus += (euroFinalWin ? 350 : 180);
      }
      if ((comp === 'eurocup' || comp === 'fiba_bcl') && won) winBonus += 110;
      if (comp === 'fiba_europe_cup' && won) winBonus += 70;
      if (comp === 'supercup' && won) winBonus += 150;
      if (comp === 'playoffs' && won) winBonus += (result.fixture && result.fixture.isFinal ? 120 : 50);

      var perUnitBonus = (p.contract && p.contract.pointBonus) || 0;
      var pointBonusPay = perUnitBonus * (result.stats.points + Math.round(result.stats.assists * 1.25));
      var sponsorPay = 0;
      var sponsorExpired = false;

      if (p.sponsor) {
        var sp = NSB.data.SPONSORS.find(function (s) { return s.id === p.sponsor.id; });
        if (sp) {
          sponsorPay = sp.perMatch + (result.stats.points + result.stats.assists) * sp.perPoint + (won ? sp.winBonus : 0);
          p.sponsor.gamesLeft -= 1;
          if (p.sponsor.gamesLeft <= 0) {
            p.sponsor = null;
            sponsorExpired = true;
            NSB.core.addNews(state, '📄', 'O teu contrato de patrocínio com ' + sp.name + ' terminou.');
          }
        }
      }

      var grossCash = baseWage + winBonus + pointBonusPay + sponsorPay;
      var staffFee = 0;
      var agent = NSB.core.getActiveAgent(state);
      var trainer = NSB.core.getActiveTrainer(state);
      if (agent) staffFee += Math.round(grossCash * (agent.commissionPct / 100));
      if (trainer) staffFee += trainer.perMatchFee;

      var netCash = Math.max(0, grossCash - staffFee);
      p.cash += netCash;

      // Relations delta (fair to PGs, Defenders, Load Management & DNP!)
      var coachDelta, teamDelta, fansDelta;
      if (didNotPlay) {
        coachDelta = 0;
        teamDelta = won ? 1 : 0;
        fansDelta = -1;
      } else {
        var pmBonus = (result.stats.plusMinus || 0) >= 10 ? 2 : ((result.stats.plusMinus || 0) <= -12 ? -1 : 0);
        coachDelta = Math.round((rating - 6.0) * 3) + (won ? 2 : -1) + (result.loadManagement ? 3 : 0) + (result.fouledOut ? -3 : 0);
        teamDelta = Math.round((rating - 6.0) * 2) + Math.min(8, Math.round(result.stats.assists * 1.4)) + (won ? 2 : -2) + pmBonus;
        if (result.posture === 'star' && rating < 5.4) teamDelta -= 3; // Hero-ball penalty!
        var fansCompBonus = 0;
        if (isIntlComp) {
          fansCompBonus = isSummerFiba ? 12 : 8;
        } else if (comp === 'euroleague' && won) {
          fansCompBonus = 7;
        } else if ((comp === 'eurocup' || comp === 'fiba_bcl') && won) {
          fansCompBonus = 5;
        } else if (comp === 'fiba_europe_cup' && won) {
          fansCompBonus = 4;
        } else if (comp === 'cup' && won) {
          fansCompBonus = 5;
        } else if (comp === 'supercup' && won) {
          fansCompBonus = 6;
        } else if (comp === 'playoffs' && won) {
          fansCompBonus = (result.fixture && result.fixture.isFinal) ? 10 : 6;
        }
        fansDelta = Math.round((rating - 6.1) * 3) +
          (mvp ? 6 : 0) +
          (result.tripleDouble ? 8 : (result.doubleDouble ? 4 : 0)) +
          (result.stats.points >= 18 || result.stats.assists >= 8 ? 3 : 0) +
          fansCompBonus;
      }
      var personalDelta = p.partner && p.partner.active ? -3 : -2;

      p.relations.coach = NSB.core.clamp(p.relations.coach + coachDelta, 0, 100);
      p.relations.team = NSB.core.clamp(p.relations.team + teamDelta, 0, 100);
      p.relations.fans = NSB.core.clamp(p.relations.fans + fansDelta, 0, 100);
      p.relations.personal = NSB.core.clamp(p.relations.personal + personalDelta, 0, 100);

      // Partner breakup check (Classic NSS fallback when Romance module is off; Romance handles its own rich breakups!)
      var romanceHandlesBreakup = Boolean(NSB.modules && NSB.modules.romance && NSB.core.isModuleEnabled(state, 'romance'));
      if (!romanceHandlesBreakup && p.partner && p.partner.active && p.relations.personal <= 15) {
        var exName = p.partner.name;
        p.partner.active = false;
        p.partner.name = null;
        NSB.core.addNews(state, '💔', exName + ' terminou contigo por falta de atenção! Cuida melhor da tua Vida Pessoal.');
      }

      // Update Recent Form (rolling last 5 matches played) & consecutive DNP tracker
      if (!Array.isArray(p.recentForm)) p.recentForm = [];
      if (didNotPlay) {
        p.consecutiveDnps = (p.consecutiveDnps || 0) + 1;
      } else {
        p.consecutiveDnps = 0;
        p.recentForm.unshift({
          rating: rating,
          efficiency: typeof result.efficiency === 'number' ? result.efficiency : 0.55,
          points: result.stats.points,
          assists: result.stats.assists,
          minutes: result.stats.minutes || 0,
          plusMinus: result.stats.plusMinus || 0
        });
        if (p.recentForm.length > 5) p.recentForm.length = 5;
      }

      // Accumulated Fatigue Load from the match itself (Load Management & low mins clear load; heavy hard mins spike it!)
      var minsPlayed = result.stats.minutes || 0;
      var loadBeforeMatch = Math.round(p.fatigueLoad || 0);
      var loadDelta;
      if (typeof result.endFatigueLoad === 'number' && isFinite(result.endFatigueLoad)) {
        var targetLoad = NSB.core.clamp(Math.round(result.endFatigueLoad), 0, 100);
        loadDelta = targetLoad - loadBeforeMatch;
        p.fatigueLoad = targetLoad;
      } else {
        loadDelta = didNotPlay
          ? -18
          : (result.loadManagement
            ? -12
            : (minsPlayed >= 33 && result.workRate === 'hard'
              ? 24
              : (minsPlayed >= 30 && result.workRate === 'hard'
                ? 18
                : (minsPlayed >= 32
                  ? 14
                  : (minsPlayed >= 24
                    ? (result.workRate === 'easy' ? 2 : 9)
                    : (minsPlayed <= 14 ? -6 : 2))))));
        if (result.wentToOvertime && !didNotPlay) loadDelta += 8;
        p.fatigueLoad = NSB.core.clamp((p.fatigueLoad || 0) + loadDelta, 0, 100);
      }

      // Capture exact end-of-match energy (NO hidden +5% freebie — rest days handle recovery transparently!)
      var beforeEnergy = Math.round(p.energy);
      var endEnergy = didNotPlay
        ? Math.round(p.energy)
        : (typeof result.endEnergy === 'number' ? Math.round(result.endEnergy) : Math.max(8, Math.round(p.energy - 35)));
      p.energy = NSB.core.clamp(endEnergy, 5, 100);
      var matchEnergyDelta = Math.round(p.energy - beforeEnergy);

      // Consume freshBoost after match ends
      p.freshBoost = false;

      // Track the day this match was played BEFORE advancing fixtures
      var playedDay = NSB.systems.calendar ? NSB.systems.calendar.getNextFixtureDay(state) : 1;

      // Career & Season Stats update (DNP doesn't dilute per-game averages!)
      if (!didNotPlay) {
        var sTargets = isIntlComp ? [p.careerStats] : [p.careerStats, p.seasonStats];
        sTargets.forEach(function (st) {
          st.games += 1;
          st.minutes = (st.minutes || 0) + minsPlayed;
          st.points += result.stats.points;
          st.assists += result.stats.assists;
          st.steals += result.stats.steals;
          st.rebounds += result.stats.rebounds;
          st.ratingSum += rating;
          if (mvp) st.mvps += 1;
        });
        p.careerStats.made3 += result.stats.made3 || 0;
        if (result.doubleDouble) p.careerStats.doubleDoubles = (p.careerStats.doubleDoubles || 0) + 1;
        if (result.tripleDouble) p.careerStats.tripleDoubles = (p.careerStats.tripleDoubles || 0) + 1;
        if (isIntlComp) {
          p.careerStats.intlCaps += 1;
          p.careerStats.intlPoints += result.stats.points;
        }
        if (result.stats.points > p.careerStats.bestMatchPoints) {
          p.careerStats.bestMatchPoints = result.stats.points;
        }
        if (result.stats.assists > (p.careerStats.bestMatchAssists || 0)) {
          p.careerStats.bestMatchAssists = result.stats.assists;
        }
        if (rating > p.careerStats.bestMatchRating) {
          p.careerStats.bestMatchRating = rating;
        }
        if (won) {
          p.careerStats.wins += 1;
          p.careerStats.winStreak += 1;
          if (p.careerStats.winStreak > p.careerStats.bestWinStreak) {
            p.careerStats.bestWinStreak = p.careerStats.winStreak;
          }
        } else {
          p.careerStats.winStreak = 0;
        }
      }

      // Skill XP from match performance (minimal XP on DNP)
      var isQuickSim = Boolean(result.isQuickSim);
      var xpMultiplier = 1;
      var worldXpScale = 1;
      var decayThreshold = 6;
      if (isWorldState) {
        var scheduleRules = (NSB.core && typeof NSB.core.getScheduleRules === 'function')
          ? NSB.core.getScheduleRules(state)
          : null;
        worldXpScale = (scheduleRules && scheduleRules.domesticLegs >= 2) ? 0.34 : 0.52;
        xpMultiplier *= worldXpScale;
        decayThreshold = (scheduleRules && scheduleRules.domesticLegs >= 2) ? 10 : 7;
      }
      if (isQuickSim) xpMultiplier *= 0.60;

      var skillGains = [];
      var xpMap = didNotPlay
        ? { speed: 4 }
        : {
          shooting2: result.stats.made2 * 22 + 5,
          shooting3: result.stats.made3 * 28 + 4,
          passing: result.stats.assists * 22 + 5,
          dribbling: result.stats.drives * 24 + 4,
          defense: (result.stats.steals + (result.stats.blocks || 0) + Math.round(result.stats.rebounds * 0.5)) * 22 + 5,
          speed: Math.max(6, Math.round(minsPlayed * 0.42 + (result.stats.drives + result.stats.steals) * 8))
        };
      Object.keys(xpMap).forEach(function (k) {
        var xp = xpMap[k];
        if (isWorldState) {
          xp = Math.round(xp * worldXpScale);
          if (p.skills && p.skills[k] >= 78) xp = Math.round(xp * 0.80);
        }
        if (isQuickSim) {
          xp = Math.floor(xp * 0.60);
          if (xpMap[k] > 0 && xp < 1) xp = 1;
        }
        if (xpMap[k] > 10 && p.skillLastUsed) {
          p.skillLastUsed[k] = p.careerStats.games;
        }
        var ups = NSB.systems.training.addSkillXp(state, k, xp, { touchLastUsed: false });
        if (ups > 0) skillGains.push({ key: k, delta: ups });
      });

      // Classic NSS Skill Decay check (World v3 uses scaled threshold)
      if (isWorldState) {
        NSB.systems.training.applySkillDecayCheck(state, decayThreshold);
      } else {
        NSB.systems.training.applySkillDecayCheck(state);
      }

      // Record Competition Result
      var roundLog;
      if (comp !== 'league') {
        roundLog = NSB.systems.league.recordSpecialMatchResult(
          state, result.fixture, result.homeScore, result.awayScore, won
        );
      } else {
        roundLog = NSB.systems.league.recordRoundResults(
          state, result.fixture, result.homeScore, result.awayScore
        );
      }

      // Advance Calendar to Next Fixture & Apply Transparent Rest-Day Recovery!
      var restReport = NSB.systems.calendar
        ? NSB.systems.calendar.advanceToNextMatch(state, playedDay)
        : null;
      var energyDelta = Math.round(p.energy - beforeEnergy);
      var energyReport = {
        startEnergy: beforeEnergy,
        endEnergy: endEnergy,
        matchDelta: matchEnergyDelta,
        loadBeforeMatch: loadBeforeMatch,
        matchLoadDelta: loadDelta,
        restReport: restReport,
        finalEnergy: Math.round(p.energy),
        finalLoad: Math.round(p.fatigueLoad || 0)
      };

      // Headline News
      var opp = NSB.data.getTeamById(result.fixture.opponentId);
      var compTag = comp === 'cup' ? ' (Taça)' :
        (comp === 'intl' || comp === 'fiba_windows' ? ' (Seleção)' :
          (comp === 'euroleague' ? ' (EuroLeague)' :
            (comp === 'eurocup' ? ' (EuroCup)' :
              (comp === 'fiba_bcl' ? ' (FIBA BCL)' :
                (comp === 'fiba_europe_cup' ? ' (FIBA EC)' :
                  (comp === 'fiba_eurobasket' ? ' (EuroBasket)' :
                    (comp === 'fiba_world_cup' ? ' (Mundial)' :
                      (comp === 'fiba_olympics' ? ' (Jogos Olímpicos)' :
                        (comp === 'playoffs' ? ' (Playoffs)' :
                          (comp === 'supercup' ? ' (Supertaça)' : ''))))))))));
      if (didNotPlay) {
        NSB.core.addNews(
          state,
          '🪑',
          'Ficaste no banco sem minutos frente a ' + opp.name + ' (' + result.playerScore + '-' + result.oppScore + '). Continua a evoluir nos treinos!'
        );
      } else if (result.tripleDouble) {
        NSB.core.addNews(
          state,
          '👑',
          'TRIPLO-DUPLO HISTÓRICO' + compTag + '! ' + result.stats.points + ' PTS, ' + result.stats.assists + ' AST e ' + result.stats.rebounds + ' REB frente a ' + opp.name + '!'
        );
      } else if (mvp) {
        NSB.core.addNews(
          state,
          '⭐',
          'MVP' + compTag + '! Brilhaste frente a ' + opp.name + ' com ' + result.stats.points + ' PTS, ' + result.stats.assists + ' AST e nota ' + rating.toFixed(1) + '!'
        );
      } else if (won) {
        NSB.core.addNews(
          state,
          '🏀',
          'Vitória' + compTag + ' sobre ' + opp.name + ' (' + result.playerScore + '-' + result.oppScore + '). ' + minsPlayed + ' min · Nota ' + rating.toFixed(1) + '.'
        );
      } else {
        NSB.core.addNews(
          state,
          '📉',
          'Derrota' + compTag + ' frente a ' + opp.name + ' (' + result.playerScore + '-' + result.oppScore + ').'
        );
      }

      if (preservedFibaClause && p.contract) p.contract.fibaReleaseClause = preservedFibaClause;

      var summary = {
        fixture: result.fixture,
        competition: comp,
        didNotPlay: didNotPlay,
        fouledOut: Boolean(result.fouledOut),
        wentToOvertime: Boolean(result.wentToOvertime),
        loadManagement: Boolean(result.loadManagement),
        doubleDouble: Boolean(result.doubleDouble),
        tripleDouble: Boolean(result.tripleDouble),
        quarterScores: result.quarterScores,
        homeScore: result.homeScore,
        awayScore: result.awayScore,
        playerScore: result.playerScore,
        oppScore: result.oppScore,
        won: won,
        mvp: mvp,
        isQuickSim: isQuickSim,
        xpMultiplier: xpMultiplier,
        rating: rating,
        stats: result.stats,
        finance: {
          baseWage: baseWage,
          winBonus: winBonus,
          pointBonus: pointBonusPay,
          sponsorPay: sponsorPay,
          staffFee: staffFee,
          total: netCash,
          sponsorExpired: sponsorExpired
        },
        deltas: {
          coach: coachDelta,
          team: teamDelta,
          fans: fansDelta,
          personal: personalDelta,
          energy: energyDelta
        },
        energyReport: energyReport,
        skillGains: skillGains,
        roundLog: roundLog
      };

      state.lastMatchSummary = summary;

      // Run optional module post-match hooks before queuing the next dilemma
      NSB.systems.event.runPostMatchHooks(state, summary);

      if (!state.season.finished) {
        NSB.systems.event.maybeQueueDilemma(state);
      }

      return summary;
    }
  };
})(window.NSB);
