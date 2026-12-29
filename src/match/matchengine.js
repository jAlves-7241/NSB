(function (NSB) {
  'use strict';

  function clamp(v, min, max) {
    return NSB.core.clamp(v, min, max);
  }

  function formatSecondsClock(sec) {
    var s = Math.max(0, Math.round(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function pickWeightedMoment(weights, opts) {
    opts = opts || {};
    if (opts.allowFreeThrow && Math.random() < (opts.ftProb || 0.08)) {
      return 'freethrow';
    }
    var adjusted = {};
    var total = 0;
    Object.keys(weights).forEach(function (k) {
      var w = weights[k];
      if (opts.posture === 'collective') {
        if (k === 'pass' || k === 'pick_and_roll' || k === 'read_react' || k === 'triple_threat') w *= 1.45;
        if (k === 'shoot3' || k === 'shoot2' || k === 'drive') w *= 0.80;
      } else if (opts.posture === 'star') {
        if (k === 'shoot3' || k === 'shoot2' || k === 'drive' || k === 'triple_threat') w *= 1.32;
        if (k === 'pass') w *= 0.72;
      }
      if (opts.onlyOffense && k === 'defense') w = 0;
      if (opts.onlyDefense && k !== 'defense') w = 0;
      adjusted[k] = Math.max(0, w);
      total += adjusted[k];
    });
    if (total <= 0) return opts.onlyDefense ? 'defense' : 'shoot2';
    var roll = Math.random() * total;
    var acc = 0;
    var keys = Object.keys(adjusted);
    for (var i = 0; i < keys.length; i++) {
      acc += adjusted[keys[i]];
      if (roll <= acc) return keys[i];
    }
    return 'shoot2';
  }

  /**
   * Generates realistic 40-minute FIBA rotation intervals [startMin, endMin] (1-indexed inclusive).
   */
  function buildRotationPlan(role, targetMinutes, loadManagement) {
    if (role.garbageTimeOnly && role.provingCameo && targetMinutes > 0) {
      // Guaranteed proving-ground cameo stint so under-level skilled players can break out!
      return [[14, 19]];
    }
    if (role.garbageTimeOnly || targetMinutes <= 0) {
      return [];
    }
    if (loadManagement) {
      // Controlled stints (~20-25 min): Q1 1-6, Q2 15-20, Q3 21-26, Q4 35-40
      var cap = clamp(targetMinutes, 16, 26);
      if (cap <= 20) {
        return [[1, 5], [16, 20], [21, 25], [36, 40]];
      }
      return [[1, 6], [15, 20], [21, 26], [35, 40]];
    }
    if (targetMinutes <= 7) {
      return [[13, 16], [32, 34]];
    }
    if (targetMinutes <= 13) {
      return [[12, 16], [31, 36]];
    }
    if (targetMinutes <= 22) {
      // 6th Man: enters mid-Q1, leads 2nd unit in Q2 & Q3/Q4
      return [[5, 10], [11, 15], [26, 30], [31, 36]];
    }
    if (targetMinutes <= 29) {
      // Starter: starts each half, rests mid-Q2 and start of Q4
      return [[1, 7], [14, 20], [21, 27], [33, 40]];
    }
    if (targetMinutes <= 34) {
      // Star: heavy minutes, brief breathers in Q2 and early Q4
      return [[1, 9], [13, 20], [21, 29], [32, 40]];
    }
    // Franchise Player (35-39 min): almost full game
    return [[1, 10], [13, 20], [21, 30], [32, 40]];
  }

  function isMinuteInPlan(plan, minute) {
    for (var i = 0; i < plan.length; i++) {
      if (minute >= plan[i][0] && minute <= plan[i][1]) return true;
    }
    return false;
  }

  function isIntlComp(comp) {
    return comp === 'intl' || comp === 'fiba_windows' || comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
  }

  NSB.match.createMatchSession = function (state, fixture, optsOrWorkRate) {
    var opts = typeof optsOrWorkRate === 'string'
      ? { workRate: optsOrWorkRate, posture: 'balanced', loadManagement: false }
      : (optsOrWorkRate || {});

    var workRate = opts.workRate || 'normal';
    var posture = opts.posture || 'balanced';
    var loadManagement = Boolean(opts.loadManagement);

    var competition = fixture.competition || 'league';
    var playerTeam = isIntlComp(competition)
      ? ((NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state) &&
          NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getPlayerNationalTeam === 'function')
        ? NSB.systems.europe.getPlayerNationalTeam(state)
        : NSB.data.NATIONAL_TEAM)
      : NSB.data.getTeamById(state.player.teamId);
    var oppTeam = NSB.data.getTeamById(fixture.opponentId);
    var role = NSB.core.getSquadRole(state, playerTeam);
    var importance = NSB.systems.league.getMatchImportance(state, fixture);
    var dynamicProfile = NSB.core.getDynamicProfile(state);
    var effSkills = NSB.core.getEffectiveSkills(state);
    var playerOvr = NSB.core.getPlayerOvr(state);

    // Adjust target minutes by Match Importance & Load Management
    var targetMinutes = role.targetMinutes;
    if (role.garbageTimeOnly) {
      if (role.provingCameo) {
        targetMinutes = 6;
      } else if (importance.level <= 2 && role.ovrGap > -18) {
        targetMinutes = 5;
      } else {
        targetMinutes = 0;
      }
    } else if (loadManagement && importance.loadMgmtEligible) {
      targetMinutes = clamp(role.targetMinutes - 10, 18, 25);
    } else if (role.id === 'deep_bench') {
      if (importance.level <= 2) targetMinutes += 5;
      else if (importance.level >= 4) targetMinutes = Math.max(4, targetMinutes - 4);
    } else if (role.id === 'sixth_man') {
      if (importance.level <= 2) targetMinutes += 3;
      else if (importance.level >= 4) targetMinutes = Math.max(14, targetMinutes - 2);
    } else {
      if (importance.level >= 4) targetMinutes = clamp(targetMinutes + 3, 26, 38);
      else if (importance.level <= 2) targetMinutes = Math.max(22, targetMinutes - 3);
    }

    var rotationPlan = buildRotationPlan(role, targetMinutes, loadManagement && importance.loadMgmtEligible);
    var startsOnCourt = isMinuteInPlan(rotationPlan, 1);

    var effLoadMgmt = loadManagement && importance.loadMgmtEligible;
    var energyParams = NSB.systems.calendar
      ? NSB.systems.calendar.getMatchEnergyParams(state, {
          freshBoost: state.player.freshBoost,
          loadManagement: effLoadMgmt,
          fatigueLoad: state.player.fatigueLoad || 0
        })
      : {
          drainRates: { easy: 1.35, normal: 1.95, hard: 2.50 },
          physFactor: (1 - ((typeof effSkills.speed === 'number' ? effSkills.speed : 30) / 250)) *
            (state.player.freshBoost ? 0.60 : 1.0) *
            (effLoadMgmt ? 0.85 : 1.0) *
            (1 + clamp((state.player.fatigueLoad || 0) / 145, 0, 0.48)),
          benchRecPerMin: state.player.freshBoost ? 0.45 : 0.30,
          halftimeRec: state.player.freshBoost ? 6 : 3
        };
    var physFactor = energyParams.physFactor;

    var session = {
      fixture: fixture,
      competition: competition,
      workRate: workRate,
      posture: posture,
      loadManagement: loadManagement && importance.loadMgmtEligible,
      role: role,
      importance: importance,
      playerOvr: playerOvr,
      playerPosition: state.player.position,
      playerTeam: playerTeam,
      oppTeam: oppTeam,
      homeTeam: NSB.data.getTeamById(fixture.homeId),
      awayTeam: NSB.data.getTeamById(fixture.awayId),
      playerIsHome: fixture.isHome,

      homeScore: 0,
      awayScore: 0,
      quarterScores: {
        home: [0, 0, 0, 0],
        away: [0, 0, 0, 0]
      },
      quarter: 1,
      clockSec: 600, // 10:00 per FIBA quarter (300 in OT)
      clock: '10:00',
      elapsedMinutes: 0,
      step: 0,
      totalRegularMinutes: 40,
      isOvertime: false,
      clutchMode: false,
      timeoutOffered: false,
      pendingTimeoutPlay: null,

      // Possession arrow, budget accumulator & per-tick queue (Stage 1.3)
      nextPossessionIsMy: Math.random() < 0.5,
      possAccumulator: 0,
      pendingPossessions: [],
      tickSummary: null,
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

      // Rotation & On-Court state
      targetMinutes: targetMinutes,
      rotationPlan: rotationPlan,
      onCourt: startsOnCourt,
      stintMinutes: 0,
      benchCooldown: 0,
      hotExtendMinutes: 0,
      foulSitUntilQuarter: 0,
      fouledOut: false,
      subbedOffForGood: false,
      teamFoulsMy: 0,
      teamFoulsOpp: 0,
      runTeam: null, // 'my' | 'opp'
      runPoints: 0,

      // Live Performance & Impact Buffs
      rating: 6.0,
      onFire: false,
      hotStreak: 0,
      coldStreak: 0,
      benchMinutesConsecutive: 0,
      playmakingBuff: 0, // boosts teammates' scoring on simulated possessions!
      defenseBuff: 0,    // suppresses opponent scoring on simulated possessions!
      paused: false,
      halftimeShown: false,
      finished: false,
      started: false,
      possessionHome: fixture.isHome,
      ballTargetX: 0.5,
      minutesSinceKeyMoment: 0,
      recentSituations: [],
      activeMoment: null,
      ticker: [],

      stats: {
        minutes: 0,
        secondsPlayed: 0,
        plusMinus: 0,
        points: 0,
        fgm: 0,
        fga: 0,
        made2: 0,
        made3: 0,
        att3: 0,
        ftm: 0,
        fta: 0,
        assists: 0,
        steals: 0,
        blocks: 0,
        rebounds: 0,
        drives: 0,
        turnovers: 0,
        fouls: 0,
        momentsTotal: 0,
        momentsWon: 0,
        clutchPoints: 0,
        difficultyCounts: { 1: 0, 2: 0, 3: 0, 4: 0 }
      },

      playerSkills: effSkills,
      startEnergy: state.player.energy,
      energy: state.player.energy,
      energyRecoveryCap: state.player.energy,
      energyParams: energyParams,
      fatigueLoad: state.player.fatigueLoad || 0,
      freshBoost: Boolean(state.player.freshBoost),
      physFactor: physFactor,
      posWeights: dynamicProfile.weights,
      archetype: dynamicProfile.archetype,
      teamChem: (state.player.relations && state.player.relations.team) || 50,

      getMyScore: function () {
        return this.playerIsHome ? this.homeScore : this.awayScore;
      },

      getOppScore: function () {
        return this.playerIsHome ? this.awayScore : this.homeScore;
      },

      getScoreDiff: function () {
        return this.getMyScore() - this.getOppScore();
      },

      getPlayerStatusTag: function () {
        if (this.fouledOut) return { label: 'EXCLUÍDO (5F)', cls: 'pill-red' };
        if (!this.onCourt) return { label: 'NO BANCO', cls: 'pill-dark' };
        if (this.onFire) return { label: 'EM CHAMAS 🔥', cls: 'pill-orange' };
        if (this.coldStreak >= 2 || this.rating <= 4.8) return { label: 'FRIO ❄️', cls: 'pill-cyan' };
        if (this.stats.fouls >= 4) return { label: '4 FALTAS ⚠️', cls: 'pill-red' };
        return { label: 'EM CAMPO', cls: 'pill-green' };
      },

      setWorkRate: function (nextWr) {
        if (this.workRate === nextWr) return;
        this.workRate = nextWr;
        var label = nextWr === 'hard' ? '🔥 DAR TUDO' : (nextWr === 'easy' ? '🐢 POUPAR' : '⚖️ NORMAL');
        this.addLog('Intensidade ajustada para ' + label + '.', 'highlight');
      },

      setPosture: function (nextPosture) {
        if (this.posture === nextPosture) return;
        this.posture = nextPosture;
        var label = nextPosture === 'star'
          ? '👑 PROTAGONISTA (+Uso)'
          : (nextPosture === 'collective' ? '🤝 COLETIVO (+Passe)' : '⚖️ EQUILIBRADO');
        this.addLog('Postura ofensiva alterada para ' + label + '.', 'highlight');
      },

      drinkNrgInMatch: function (gain, fatigueClear) {
        var before = this.energy;
        this.energy = clamp(this.energy + gain, 0, 100);
        // Raise recovery cap so bench rest respects mid-game drinks
        this.energyRecoveryCap = Math.max(this.energyRecoveryCap || 0, this.energy);
        if (fatigueClear && fatigueClear > 0) {
          var oldLoad = this.fatigueLoad || 0;
          var newLoad = clamp(oldLoad - fatigueClear, 0, 100);
          this.fatigueLoad = newLoad;
          var oldMult = 1 + clamp(oldLoad / 145, 0, 0.48);
          var newMult = 1 + clamp(newLoad / 145, 0, 0.48);
          if (oldMult > 0 && typeof this.physFactor === 'number' && isFinite(this.physFactor)) {
            this.physFactor = this.physFactor * (newMult / oldMult);
          }
        }
        var actual = Math.round(this.energy - before);
        this.addLog('⚡ Bebeste energia no banco! (+' + actual + '% Energia' + (fatigueClear ? ', -' + fatigueClear + ' Carga' : '') + ')', 'good');
        return actual;
      },

      addLog: function (text, kind) {
        var qLabel = this.quarter <= 4 ? ('Q' + this.quarter) : ('OT' + (this.quarter - 4));
        this.ticker.unshift({
          time: qLabel + ' ' + this.clock,
          text: text,
          kind: kind || 'normal'
        });
        if (this.ticker.length > 80) this.ticker.length = 80;
      },

      addPoints: function (forPlayerTeam, pts) {
        if (pts <= 0) return;
        var qIdx = this.quarter - 1;
        while (this.quarterScores.home.length <= qIdx) {
          this.quarterScores.home.push(0);
          this.quarterScores.away.push(0);
        }
        if ((forPlayerTeam && this.playerIsHome) || (!forPlayerTeam && !this.playerIsHome)) {
          this.homeScore += pts;
          this.quarterScores.home[qIdx] += pts;
        } else {
          this.awayScore += pts;
          this.quarterScores.away[qIdx] += pts;
        }
        if (this.onCourt) {
          this.stats.plusMinus += forPlayerTeam ? pts : -pts;
        }
        var scorerTag = forPlayerTeam ? 'my' : 'opp';
        if (this.runTeam === scorerTag) {
          this.runPoints += pts;
        } else {
          this.runTeam = scorerTag;
          this.runPoints = pts;
        }
      },

      subIn: function (reason) {
        if (this.onCourt || this.fouledOut) return;
        this.onCourt = true;
        this.stintMinutes = 0;
        this.benchCooldown = 0;
        this.addLog('🔄 ENTRAS EM CAMPO! ' + (reason || 'O treinador chama-te para o parquet.'), 'highlight');
      },

      subOut: function (reason, cooldownMins) {
        if (!this.onCourt) return;
        this.onCourt = false;
        this.stintMinutes = 0;
        this.benchCooldown = typeof cooldownMins === 'number' ? cooldownMins : 2;
        this.addLog('🪑 SAÍSTE PARA O BANCO. ' + (reason || 'Tempo de descansar e recuperar fôlego.'), 'normal');
      },

      /**
       * Coach AI rotation decisions at each minute/possession boundary.
       */
      evaluateCoachRotation: function () {
        if (this.fouledOut || this.subbedOffForGood) {
          this.onCourt = false;
          return;
        }

        var diff = this.getScoreDiff();
        var absDiff = Math.abs(diff);
        var curMin = Math.min(40, Math.floor(this.elapsedMinutes) + 1);
        var inClutch = this.clutchMode;
        var isHot = Boolean(this.onFire);
        var isCold = this.coldStreak >= 2 || this.rating <= 4.7;
        var isHighRole = this.role.id === 'starter' || this.role.id === 'star' || this.role.id === 'franchise';

        // 1. Foul Trouble protection (FIBA 5 fouls)
        var foulTroubleNow =
          (this.quarter === 1 && this.stats.fouls >= 2) ||
          (this.quarter === 2 && this.stats.fouls >= 3) ||
          (this.quarter === 3 && this.stats.fouls >= 4);
        if (foulTroubleNow) {
          this.foulSitUntilQuarter = Math.max(this.foulSitUntilQuarter, this.quarter + 1);
          if (this.onCourt) {
            this.subOut('⚠️ Problemas de faltas (' + this.stats.fouls + 'F) — o mister protege-te para mais tarde.', 4);
          }
          return;
        }
        if (this.quarter < this.foulSitUntilQuarter) {
          return;
        }

        // 2. Garbage Time / Proving Cameo / DNP-Risk players
        if (this.role.garbageTimeOnly) {
          var gThresh = this.role.garbageThreshold || 20;
          if (this.importance.level >= 4) gThresh += 5;
          var garbageNow = (this.quarter === 4 && this.clockSec <= 360 && absDiff >= gThresh) ||
            (this.quarter === 3 && absDiff >= gThresh + 8);
          var easyLowGapMin = this.targetMinutes > 0 && this.quarter === 4 && this.clockSec <= 300 && absDiff >= 12;
          var cameoWindow = this.role.provingCameo && isMinuteInPlan(this.rotationPlan, curMin);
          var earnedStay = this.onCourt && (this.rating >= 6.8 || isHot) && this.energy >= 24 && this.stintMinutes < 11;

          if (!this.onCourt && (cameoWindow || garbageNow || easyLowGapMin)) {
            this.subIn(cameoWindow
              ? '💪 Janela de oportunidade! O mister dá-te minutos para mostrares o que vales!'
              : 'Jogo resolvido (' + (diff > 0 ? '+' : '') + diff + ') — o mister dá-te minutos de Garbage Time!');
          } else if (this.onCourt && !cameoWindow && !garbageNow && !easyLowGapMin && !earnedStay) {
            this.subOut('O jogo apertou — o treinador volta aos titulares.', 4);
          }
          return;
        }

        // 3. Exhaustion check
        if (this.onCourt && this.energy <= 13 && !(inClutch && this.importance.level >= 4 && isHighRole)) {
          this.subOut('😮‍💨 Energia crítica (' + Math.round(this.energy) + '%) — saída obrigatória para recuperar!', 3);
          return;
        }

        // 4. Blowout / Load Management rest in late Q4
        var blowoutMargin = this.loadManagement ? 11 : this.importance.blowoutMargin;
        if (this.quarter === 4 && this.clockSec <= 260 && absDiff >= blowoutMargin) {
          if (isHighRole && this.onCourt) {
            this.subOut('🧹 Jogo decidido (' + (diff > 0 ? '+' : '') + diff + ') — titulares poupados nos minutos finais.', 10);
            this.subbedOffForGood = true;
            return;
          }
          if (!isHighRole && !this.onCourt && this.energy >= 25) {
            this.subIn('Garbage time no 4.º quarto — oportunidade para mostrares serviço!');
            return;
          }
        }

        // 5. Overtime or Clutch Time: bring key / hot players IN!
        if (inClutch || this.isOvertime) {
          if (!this.onCourt && this.energy >= 18) {
            var deservesClutch = isHighRole || (this.role.id === 'sixth_man' && this.rating >= 6.5) || (this.rating >= 7.8);
            if (deservesClutch && !(this.loadManagement && this.importance.level <= 2 && diff > 4)) {
              this.subIn('🔥 CLUTCH TIME! O treinador coloca-te em campo para decidir o jogo!');
            }
          }
          return;
        }

        // 6. Immediate Performance Reactivity!
        if (this.onCourt && isCold && this.stintMinutes >= 3) {
          this.subOut('❄️ Sequência difícil (nota ' + this.rating.toFixed(1) + ') — o mister chama-te ao banco para acalmar.', 3);
          return;
        }

        var plannedOn = isMinuteInPlan(this.rotationPlan, curMin);
        var maxHotExt = isHighRole ? 4 : 2;

        if (this.onCourt && !plannedOn) {
          // Hot hand extends your stint (capped modestly for bench/6th man roles!)
          if (isHot && this.energy >= 26 && this.hotExtendMinutes < maxHotExt && !this.loadManagement) {
            this.hotExtendMinutes += 1;
            if (this.hotExtendMinutes === 1) {
              this.addLog('🔥 MÃO QUENTE! O treinador adia a substituição e deixa-te em campo!', 'good');
            }
            return;
          }
          this.hotExtendMinutes = 0;
          this.subOut('Rotação programada do treinador (' + Math.round(this.stats.minutes) + ' min jogados).', 2);
          return;
        }

        if (!this.onCourt && this.benchCooldown <= 0 && this.energy >= 26) {
          // Early emergency call-up if team is trailing and you played well!
          var earlyRescue = (this.quarter >= 3 && diff <= -7 && (isHighRole || this.rating >= 7.6) && !this.loadManagement && this.energy >= 38);
          if (plannedOn || earlyRescue) {
            this.subIn(earlyRescue
              ? 'A equipa precisa de reação (' + diff + ' pts) — o mister chama-te mais cedo!'
              : 'Regressas ao parquet na rotação da equipa!');
          }
        }
      },

      /**
       * Builds shared-model team contexts and scoring probabilities for both teams.
       * When the player is ON COURT, their OVR, live rating, assists (playmaking), and defense
       * exert STRONG, realistic influence on every simulated possession!
       */
      computePossessionProbs: function () {
        var model = NSB.match.model;
        var playerMod = model.computePlayerModifiers({
          onCourt: this.onCourt,
          playerOvr: this.playerOvr,
          teamRating: this.playerTeam.rating,
          rating: this.rating,
          playmakingBuff: this.playmakingBuff,
          defenseBuff: this.defenseBuff,
          workRate: this.workRate,
          posture: this.posture,
          energy: this.energy,
          fatigueLoad: this.fatigueLoad
        });
        var myCtx = model.buildTeamContext(this.playerTeam, {
          isHome: this.playerIsHome,
          playerMod: playerMod,
          teamFouls: this.teamFoulsMy
        });
        var oppCtx = model.buildTeamContext(this.oppTeam, {
          isHome: !this.playerIsHome,
          teamFouls: this.teamFoulsOpp
        });
        var myProbs = model.computePossessionProbs(myCtx, oppCtx);
        var oppProbs = model.computePossessionProbs(oppCtx, myCtx);
        return {
          myProb: myProbs.make2Prob,
          oppProb: oppProbs.make2Prob,
          myProbs: myProbs,
          oppProbs: oppProbs,
          myCtx: myCtx,
          oppCtx: oppCtx
        };
      },

      /**
       * Charges one personal foul to the player, logging notable fouls (3rd/4th/5th)
       * and triggering disqualification on the 5th foul (FIBA rules).
       */
      chargePersonalFoul: function (kindLabel) {
        if (this.fouledOut) return false;
        this.stats.fouls += 1;
        if (this.stats.fouls >= 5) {
          this.fouledOut = true;
          this.onCourt = false;
          this.addLog('🟥 5.ª FALTA!! Foste EXCLUÍDO da partida!', 'bad');
        } else if (this.stats.fouls === 4) {
          this.addLog('🚨 4.ª FALTA PESSOAL (' + kindLabel + ')! Uma falta e estás fora — máxima cautela!', 'bad');
        } else if (this.stats.fouls === 3) {
          this.addLog('⚠️ 3.ª FALTA PESSOAL (' + kindLabel + ')! Entraste em problemas de faltas.', 'bad');
        }
        return true;
      },

      /**
       * Player context consumed by the pure event-driven attribution step
       * (NSB.match.model.attributePossession). Stage 1.5.
       */
      buildAttributionContext: function () {
        var sk = this.playerSkills || {};
        return {
          position: this.playerPosition,
          roleId: this.role ? this.role.id : 'sixth_man',
          garbageTimeOnly: Boolean(this.role && this.role.garbageTimeOnly),
          usageRate: (this.role && this.role.usageRate) || 0.24,
          posture: this.posture,
          workRate: this.workRate,
          skills: {
            shooting2: sk.shooting2 || 0,
            shooting3: sk.shooting3 || 0,
            passing: sk.passing || 0,
            dribbling: sk.dribbling || 0,
            defense: sk.defense || 0,
            speed: typeof sk.speed === 'number' ? sk.speed : 30
          },
          playerOvr: this.playerOvr,
          oppRating: this.oppTeam.rating,
          teamRating: this.playerTeam.rating,
          teamChem: this.teamChem,
          onFire: Boolean(this.onFire),
          rating: this.rating,
          momentsTotal: this.stats.momentsTotal,
          momentsWon: this.stats.momentsWon
        };
      },

      /**
       * Applies a box-score attribution delta produced by attributePossession.
       * Points only mirror team points already generated on that possession.
       */
      applyAttribution: function (attr) {
        if (!attr) return;
        var s = this.stats;
        var pts = attr.points || 0;
        s.points += pts;
        s.fgm += attr.fgm || 0;
        s.fga += attr.fga || 0;
        s.made2 += attr.made2 || 0;
        s.made3 += attr.made3 || 0;
        s.att3 += attr.att3 || 0;
        s.ftm += attr.ftm || 0;
        s.fta += attr.fta || 0;
        s.assists += attr.assists || 0;
        s.rebounds += attr.rebounds || 0;
        s.steals += attr.steals || 0;
        s.blocks += attr.blocks || 0;
        s.turnovers += attr.turnovers || 0;
        if (attr.playmakingBuffDelta) {
          this.playmakingBuff = clamp(this.playmakingBuff + attr.playmakingBuffDelta, 0, 0.075);
        }
        if (pts > 0) {
          this.telemetry.playerBgPts += pts;
          if (this.clutchMode) s.clutchPoints += pts;
        }
      },

      /**
       * Simulates a single background possession for one team and, while the
       * player is on court (including Clutch Time), attributes every possession
       * event via the pure event-driven model (`allowAttribution !== false`).
       */
      simulateSinglePossession: function (isMyOffense, allowAttribution) {
        var probs = this.computePossessionProbs();
        var offCtx = isMyOffense ? probs.myCtx : probs.oppCtx;
        var defCtx = isMyOffense ? probs.oppCtx : probs.myCtx;
        var ev = NSB.match.model.simulatePossession(offCtx, defCtx);
        var scored = ev.points;
        var isFT = ev.isFT;
        var defFouls = ev.defFoulsCommitted || 0;
        var offFouls = ev.offFoulsCommitted || 0;

        // Team fouls + foul/FT telemetry (team-level, independent of who is on court)
        if (isMyOffense) {
          this.teamFoulsOpp += defFouls;
          this.teamFoulsMy += offFouls;
          this.telemetry.foulsOpp += defFouls;
          this.telemetry.foulsMy += offFouls;
          if (ev.fta > 0) {
            this.telemetry.ftaMy += ev.fta;
            this.telemetry.ftmMy += ev.ftm || 0;
            if (ev.bonusFT) this.telemetry.bonusTripsMy += 1;
            if (ev.andOne) this.telemetry.andOnesMy += 1;
          }
        } else {
          this.teamFoulsMy += defFouls;
          this.teamFoulsOpp += offFouls;
          this.telemetry.foulsMy += defFouls;
          this.telemetry.foulsOpp += offFouls;
          if (ev.fta > 0) {
            this.telemetry.ftaOpp += ev.fta;
            this.telemetry.ftmOpp += ev.ftm || 0;
            if (ev.bonusFT) this.telemetry.bonusTripsOpp += 1;
            if (ev.andOne) this.telemetry.andOnesOpp += 1;
          }
        }
        if (ev.fta > 0 && !ev.foul) {
          this.telemetry.ftWithoutFoulViolations += 1;
        }

        if (scored > 0) {
          this.addPoints(isMyOffense, scored);
          this.possessionHome = isMyOffense ? this.playerIsHome : !this.playerIsHome;
          this.ballTargetX = this.possessionHome ? 0.88 : 0.12;
        } else {
          this.possessionHome = isMyOffense ? !this.playerIsHome : this.playerIsHome;
          this.ballTargetX = 0.28 + Math.random() * 0.44;
        }

        // Personal Foul Charging on Background Possessions (while on court and not fouled out)
        if (this.onCourt && !this.fouledOut) {
          if (!isMyOffense && defFouls > 0) {
            // Player is 1 of 5 defenders on court — base involvement ~0.175, scaled by
            // position, defense skill, work rate and foul-trouble caution.
            var involveProb = 0.175;
            if (this.playerPosition === 'C') involveProb += 0.035;
            else if (this.playerPosition === 'PG') involveProb -= 0.01;
            var defSkill = typeof this.playerSkills.defense === 'number' ? this.playerSkills.defense : 30;
            involveProb += (50 - defSkill) * 0.0008;
            if (this.workRate === 'hard') involveProb += 0.045;
            else if (this.workRate === 'easy') involveProb -= 0.04;
            if (this.stats.fouls >= 3) involveProb *= 0.72;
            involveProb = clamp(involveProb, 0.06, 0.30);

            for (var df = 0; df < defFouls && !this.fouledOut; df++) {
              if (Math.random() < involveProb) {
                this.chargePersonalFoul('DEFESA');
              }
            }
          } else if (isMyOffense && offFouls > 0) {
            var offUsage = this.role.usageRate || 0.24;
            if (this.posture === 'star') offUsage *= 1.24;
            else if (this.posture === 'collective') offUsage *= 0.85;
            var offInvolve = clamp(offUsage * 0.6, 0.05, 0.45);

            for (var of = 0; of < offFouls && !this.fouledOut; of++) {
              if (Math.random() < offInvolve) {
                this.stats.turnovers += 1;
                this.chargePersonalFoul('ATAQUE');
              }
            }
          }
        }

        // Stage 1.5 — Event-driven player attribution while ON COURT (including Clutch Time).
        // Every background possession event is consumed by the pure attribution model;
        // player points ONLY mirror team points already generated on this possession.
        var note = null;
        if (allowAttribution !== false && this.onCourt && !this.fouledOut) {
          var attr = NSB.match.model.attributePossession(ev, isMyOffense, this.buildAttributionContext());
          if (attr) {
            this.applyAttribution(attr);
            if (attr.note) note = attr.note;
          }
        }

        // Telemetry: every background possession is counted exactly once
        if (isMyOffense) {
          this.telemetry.bgPossMy += 1;
          this.telemetry.bgPtsMy += scored;
          this.telemetry.teamFgmMy += ev.fgm || 0;
          if (isFT) this.telemetry.ftTripsMy += 1;
          if (!this.isOvertime) this.telemetry.regulationPossMy += 1;
        } else {
          this.telemetry.bgPossOpp += 1;
          this.telemetry.bgPtsOpp += scored;
          if (isFT) this.telemetry.ftTripsOpp += 1;
          if (!this.isOvertime) this.telemetry.regulationPossOpp += 1;
        }

        return { scored: scored, isFT: isFT, note: note, event: ev };
      },

      /**
       * Aligns one queue slot to a required side (flipping the arrow once so the
       * next tick continues alternating without adding or removing a possession).
       */
      alignQueueSlot: function (queue, idx, side) {
        if (!queue || idx < 0 || idx >= queue.length) return;
        if (queue[idx] === side) return;
        queue[idx] = side;
        this.nextPossessionIsMy = !this.nextPossessionIsMy;
      },

      /**
       * Simulates one slot from the current tick's possession queue, accumulating
       * tickSummary totals and logging clutch play-by-play immediately.
       */
      simulateQueuedSlot: function (side) {
        var isMy = side === 'my';
        // Real matches ALWAYS attribute every on-court background possession
        // (regular AND clutch); only the ticker highlight is throttled to 1 per tick.
        var res = this.simulateSinglePossession(isMy, true);
        if (this.tickSummary) {
          if (isMy) this.tickSummary.myTotal += res.scored;
          else this.tickSummary.oppTotal += res.scored;
          if (res.note && !this.tickSummary.hybridNote) this.tickSummary.hybridNote = res.note;
        }
        if (this.clutchMode) {
          this.logClutchPossession(isMy, res);
        }
        return res;
      },

      /**
       * Drains all pending possessions left in the current tick (after a key/chain
       * moment). Uses the player's live onCourt state, so a foul-out immediately
       * runs the remaining plays with the player off the court.
       */
      drainPendingPossessions: function () {
        if (!this.pendingPossessions || this.pendingPossessions.length === 0) return 0;
        var slots = this.pendingPossessions;
        this.pendingPossessions = [];
        var drained = 0;
        for (var i = 0; i < slots.length; i++) {
          this.simulateQueuedSlot(slots[i]);
          drained += 1;
        }
        return drained;
      },

      logClutchPossession: function (isMy, res) {
        if (res.scored > 0) {
          var teamShort = isMy ? this.playerTeam.short : this.oppTeam.short;
          this.addLog(
            (isMy ? '🏀 ' : '⚠️ ') + teamShort + ' marca +' + res.scored + (res.isFT ? ' (Lances Livres)' : '') + ' em posse tensa! (' + this.homeScore + '-' + this.awayScore + ')',
            isMy ? 'good' : 'bad'
          );
        } else {
          this.addLog('Defesa sólida! Lançamento contestado falha no momento decisivo.');
        }
      },

      logTickSummary: function () {
        var ts = this.tickSummary;
        if (!ts) return;
        if (ts.hybridNote) {
          this.addLog(ts.hybridNote, 'good');
        } else if (this.runPoints >= 8 && (ts.myTotal > 0 || ts.oppTotal > 0)) {
          var runShort = this.runTeam === 'my' ? this.playerTeam.short : this.oppTeam.short;
          this.addLog('🔥 PARCIAL DE ' + this.runPoints + '-0 para ' + runShort + '!', this.runTeam === 'my' ? 'good' : 'bad');
        } else if (ts.myTotal > 0 && ts.oppTotal > 0) {
          this.addLog('Troca de cestos: ' + this.playerTeam.short + ' (+' + ts.myTotal + ') e ' + this.oppTeam.short + ' (+' + ts.oppTotal + ').');
        } else if (ts.myTotal > 0) {
          this.addLog(this.playerTeam.short + ' converte +' + ts.myTotal + ' pts em ataque organizado.');
        } else if (ts.oppTotal > 0) {
          this.addLog(this.oppTeam.short + ' marca +' + ts.oppTotal + ' pts.');
        } else {
          var ambient = NSB.data.AMBIENT_PLAYS[Math.floor(Math.random() * NSB.data.AMBIENT_PLAYS.length)];
          this.addLog(ambient);
        }
      },

      /**
       * Decides whether a playable Key Moment triggers on this tick.
       */
      shouldTriggerKeyMoment: function (isClutchTick) {
        if (!this.onCourt || this.fouledOut) return false;

        // Hard safety spacing in regular time (never two back-to-back unless clutch/chain)
        if (!isClutchTick && this.minutesSinceKeyMoment < 2) return false;

        // Calculate dynamic Key Moment probability per on-court minute
        var baseProb = 0.17 + (this.role.usageRate - 0.20) * 0.72; // ~0.16 bench -> ~0.29 franchise
        if (this.workRate === 'hard') baseProb += 0.05;
        else if (this.workRate === 'easy') baseProb -= 0.04;
        if (this.posture === 'star') baseProb += 0.045;
        if (this.onFire) baseProb += 0.07;
        if (this.coldStreak >= 2) baseProb -= 0.06;

        // Guarantee minimum action when on court for a while (prevents dry spells!)
        if (!isClutchTick && this.minutesSinceKeyMoment >= 5) baseProb += 0.26;
        if (!isClutchTick && this.minutesSinceKeyMoment >= 7) baseProb = 0.85;

        // Cap total manual moments sensibly (5-11 regular + clutch!)
        var maxRegular = this.role.id === 'franchise' ? 11 : (this.role.id === 'star' ? 10 : 9);
        if (!isClutchTick && this.stats.momentsTotal >= maxRegular) return false;

        if (isClutchTick) {
          // In Clutch Time (possession-by-possession), stars command the ball!
          var clutchProb = 0.34 + (this.role.usageRate - 0.22) * 1.1;
          if (this.clockSec <= 25) clutchProb = 0.85;
          if (this.minutesSinceKeyMoment < 1 && this.clockSec > 25) return false;
          return Math.random() < clamp(clutchProb, 0.22, 0.88);
        }

        return Math.random() < clamp(baseProb, 0.14, 0.75);
      },

      createMomentContext: function (allocationOrType, isClutch, customClock) {
        var pScore = this.getMyScore();
        var oScore = this.getOppScore();
        var sit = null;
        var diffMeta = null;
        var reasonTag = '';
        var mType;

        if (typeof allocationOrType === 'object' && allocationOrType && allocationOrType.situation) {
          sit = allocationOrType.situation;
          diffMeta = allocationOrType.difficultyMeta;
          reasonTag = allocationOrType.reasonTag || '';
          mType = sit.baseType;
        } else {
          mType = allocationOrType;
        }

        var shotClock = null;
        if (mType !== 'freethrow' && mType !== 'defense') {
          if (sit && sit.params && sit.params.buzzerBeater) {
            shotClock = { duration: sit.params.shotClockSec || 4.8, isBuzzerBeater: true, label: 'BUZZER' };
          } else if (this.clockSec <= 18) {
            shotClock = { duration: 5.2, isBuzzerBeater: true, label: 'BUZZER' };
          } else if (sit && sit.params && typeof sit.params.shotClockSec === 'number') {
            shotClock = { duration: sit.params.shotClockSec, isBuzzerBeater: false, label: '24s' };
          } else if (isClutch && ((sit && sit.difficulty >= 3) || false) && Math.random() < 0.42) {
            shotClock = { duration: 6.8, isBuzzerBeater: false, label: '24s' };
          }
        }

        this.possessionHome = mType === 'defense' ? !this.playerIsHome : this.playerIsHome;
        this.ballTargetX = this.possessionHome ? 0.84 : 0.16;

        return {
          type: mType,
          situation: sit,
          difficulty: sit ? sit.difficulty : 2,
          difficultyMeta: diffMeta || (NSB.match.PLAY_DIFFICULTY_META && NSB.match.PLAY_DIFFICULTY_META[2]) || null,
          reasonTag: reasonTag,
          clutch: Boolean(isClutch),
          quarter: this.quarter,
          clock: customClock || this.clock,
          scoreDiff: pScore - oScore,
          competition: this.competition || 'league',
          homeName: this.homeTeam ? this.homeTeam.name : '',
          awayName: this.awayTeam ? this.awayTeam.name : '',
          homeShort: this.homeTeam.short,
          awayShort: this.awayTeam.short,
          homeSecondary: (this.homeTeam && this.homeTeam.secondary) || null,
          awaySecondary: (this.awayTeam && this.awayTeam.secondary) || null,
          homeScore: this.homeScore,
          awayScore: this.awayScore,
          homeColor: this.homeTeam.primary || '#F2541B',
          awayColor: this.awayTeam.primary || '#1E5EFF',
          playerIsHome: this.playerIsHome,
          playerPosition: this.playerPosition || 'SF',
          shotClock: shotClock,
          playerSkills: this.playerSkills,
          energy: Math.round(this.energy),
          opponentRating: this.oppTeam.rating,
          hotHand: Boolean(this.onFire),
          fouls: this.stats.fouls,
          teamFoulsMy: this.teamFoulsMy,
          teamFoulsOpp: this.teamFoulsOpp,
          inBonus: this.teamFoulsMy >= NSB.match.model.CONFIG.teamFoulBonusLimit,
          oppInBonus: this.teamFoulsOpp >= NSB.match.model.CONFIG.teamFoulBonusLimit
        };
      },

      advanceStep: function () {
        if (this.finished || this.paused) return { event: 'none' };

        // Defensive guard: if any queued possessions from a previous tick remain, drain them first.
        if (this.pendingPossessions && this.pendingPossessions.length > 0) {
          if (!this.tickSummary) {
            this.tickSummary = { myTotal: 0, oppTotal: 0, hybridNote: null, isClutch: this.clutchMode };
          }
          this.drainPendingPossessions();
          if (!this.clutchMode) this.logTickSummary();
          this.tickSummary = null;
          if (this.clockSec <= 0) return this.handlePeriodEnd();
        }

        // Tip-Off Announcement
        if (!this.started) {
          this.started = true;
          if (NSB.core.audio) NSB.core.audio.whistle();
          var compTxt = this.competition === 'cup'
            ? '🏆 ' + this.importance.label + '! Bola ao ar — é a eliminar!'
            : (isIntlComp(this.competition)
              ? '🇵🇹 ' + this.importance.label + '! Hinos cantados e bola ao ar!'
              : '🏀 Bola ao ar! ' + this.importance.starsText + ' ' + this.importance.label + '!');
          this.addLog(compTxt, 'highlight');
          if (!this.onCourt) {
            this.addLog(
              this.role.garbageTimeOnly
                ? '🪑 Começas no fundo do banco (' + this.role.label + '). Só entras se o jogo ficar decidido.'
                : '🪑 Começas no banco (' + this.role.label + ') — espera pela tua chamada na rotação!',
              'normal'
            );
          } else if (this.loadManagement) {
            this.addLog('🛡️ Gestão de Esforço ativa: limite previsto de ~' + this.targetMinutes + ' minutos.', 'highlight');
          }
        }

        // Check entering Clutch Time (Last 2:30 of Q4 or OT with diff <= 8)
        var inLateFinal = (this.quarter >= 4) && this.clockSec <= 150 && Math.abs(this.getScoreDiff()) <= 8;
        if (inLateFinal && !this.clutchMode) {
          this.clutchMode = true;
          if (NSB.core.audio) NSB.core.audio.whistle();
          this.addLog('🔥 CLUTCH TIME!! Últimos minutos renhidos — agora é posse a posse!', 'highlight');
          this.evaluateCoachRotation();
        } else if (this.clutchMode && Math.abs(this.getScoreDiff()) >= 12 && this.clockSec > 45) {
          this.clutchMode = false;
        }

        // Interactive Coach Timeout in final 45s of a close game — checked BEFORE the
        // clock advances so calling timeout takes 0 seconds and 0 possessions off the board!
        if (this.clutchMode && !this.timeoutOffered && this.onCourt && this.clockSec <= 46 && this.clockSec >= 10 && Math.abs(this.getScoreDiff()) <= 5) {
          this.timeoutOffered = true;
          this.paused = true;
          if (NSB.core.audio) NSB.core.audio.whistle();
          this.addLog('⏱️ DESCONTO DE TEMPO! O mister reúne a equipa no banco para desenhar a jogada decisiva!', 'highlight');
          return {
            event: 'timeout',
            context: {
              clock: this.clock,
              quarter: this.quarter,
              scoreDiff: this.getScoreDiff(),
              homeShort: this.homeTeam.short,
              awayShort: this.awayTeam.short,
              homeScore: this.homeScore,
              awayScore: this.awayScore
            }
          };
        }

        // Time step: 60s in regular play, 14-18s (~1 possession) in Clutch Time!
        var prevClockSec = this.clockSec;
        var stepSec = this.clutchMode ? Math.min(this.clockSec, 14 + Math.floor(Math.random() * 5)) : Math.min(this.clockSec, 60);
        if (stepSec <= 0) stepSec = 1;
        var stepMin = stepSec / 60;

        this.step += 1;
        this.clockSec = Math.max(0, this.clockSec - stepSec);
        this.clock = formatSecondsClock(this.clockSec);
        this.elapsedMinutes += stepMin;

        // Decay temporary buffs gently over time
        this.playmakingBuff = Math.max(0, this.playmakingBuff - 0.008 * stepMin);
        this.defenseBuff = Math.max(0, this.defenseBuff - 0.008 * stepMin);

        // Track minutes played & energy drain/recovery
        if (this.onCourt) {
          this.benchMinutesConsecutive = 0;
          this.stats.secondsPlayed += stepSec;
          this.stats.minutes = Math.round(this.stats.secondsPlayed / 60);
          this.stintMinutes += stepMin;
          this.minutesSinceKeyMoment += stepMin;

          var drainPerMin = (this.energyParams && this.energyParams.drainRates[this.workRate]) ||
            (this.workRate === 'hard' ? 2.50 : (this.workRate === 'easy' ? 1.35 : 1.95));
          this.energy = clamp(this.energy - drainPerMin * stepMin * this.physFactor, 5, 100);
        } else {
          // Active energy recovery while resting on the bench — sitting 2+ mins cools down Hot Hand!
          this.benchMinutesConsecutive += stepMin;
          if (this.onFire && this.benchMinutesConsecutive >= 2.0) {
            this.onFire = false;
            this.hotStreak = Math.max(0, this.hotStreak - 1);
            this.addLog('🧯 Arrefeceste no banco — perdeste o ritmo "Em Chamas".', 'normal');
          }
          this.benchCooldown = Math.max(0, this.benchCooldown - stepMin);
          var benchRec = (this.energyParams && this.energyParams.benchRecPerMin) || (this.freshBoost ? 0.45 : 0.30);
          var cap = Math.max(this.energy, Math.min(100, this.energyRecoveryCap || this.startEnergy));
          this.energy = clamp(this.energy + benchRec * stepMin, 5, cap);
        }

        // Evaluate Coach Rotation (every regular tick; clutch rotation on minute crossings)
        if (!this.clutchMode || Math.floor(prevClockSec / 60) !== Math.floor(this.clockSec / 60)) {
          this.evaluateCoachRotation();
        }

        // Exact possession budget for this tick (shared-model pace, both teams combined)
        var ratePerMin = ((this.isOvertime ? NSB.match.model.CONFIG.possessionsPerOT / 5 : NSB.match.model.CONFIG.possessionsPerQuarter / 10) * 2);
        this.possAccumulator += (stepSec / 60) * ratePerMin;
        var count = Math.floor(this.possAccumulator + 1e-9);
        if (count < 0) count = 0;
        this.possAccumulator -= count;
        if (this.clutchMode && count === 0 && this.clockSec > 0) {
          // Borrow 1 possession from the remaining quarter budget so clutch ticks never go empty.
          // Only borrow when the remaining time budget can repay it (keeps quarter totals exact).
          var futureBudget = (this.clockSec / 60) * ratePerMin;
          if (this.possAccumulator + futureBudget >= 1 - 1e-9) {
            count = 1;
            this.possAccumulator -= 1;
          }
        }
        if (this.clockSec <= 0 && this.possAccumulator >= 0.5 - 1e-9) {
          // Flush a >=0.5 fractional remainder at period end so quarter/OT totals stay exact.
          count += 1;
          this.possAccumulator -= 1;
        }

        // Build this tick's alternating possession queue (arrow flips for every slot enqueued)
        var queue = [];
        for (var q = 0; q < count; q++) {
          queue.push(this.nextPossessionIsMy ? 'my' : 'opp');
          this.nextPossessionIsMy = !this.nextPossessionIsMy;
        }

        this.tickSummary = { myTotal: 0, oppTotal: 0, hybridNote: null, isClutch: this.clutchMode };

        // Pending Timeout Play triggers immediately after coach timeout!
        if (this.pendingTimeoutPlay && this.onCourt) {
          var chosenPlay = this.pendingTimeoutPlay;
          this.pendingTimeoutPlay = null;
          var toSide = chosenPlay === 'defense_press' ? 'opp' : 'my';
          var toIdx = queue.indexOf(toSide);
          if (toIdx === -1 && queue.length > 0) {
            toIdx = 0;
            this.alignQueueSlot(queue, toIdx, toSide);
          }
          if (toIdx !== -1) {
            for (var ti = 0; ti < toIdx; ti++) {
              this.simulateQueuedSlot(queue[ti]);
            }
            this.pendingPossessions = queue.slice(toIdx + 1);
          } else if (this.clockSec > 0) {
            // Borrow a single possession slot from the future budget so the drawn-up play still runs before 0:00
            this.pendingPossessions = [];
            this.possAccumulator -= 1;
            this.nextPossessionIsMy = (toSide !== 'my');
          } else {
            this.pendingPossessions = [];
            return { event: 'tick' };
          }
          this.paused = true;
          this.minutesSinceKeyMoment = 0;
          var forcedToId = chosenPlay === 'iso'
            ? (this.getScoreDiff() <= -3 ? 'deep_logo_3_double' : 'clutch_hero_iso')
            : (chosenPlay === 'pick_and_roll' ? 'pnr_blitz_trap' : 'lockdown_star_iso');
          var toAlloc = NSB.match.playDirector
            ? NSB.match.playDirector.selectSituation(this, { forcedId: forcedToId, isClutch: true, reasonTag: 'Jogada desenhada no Desconto de Tempo!' })
            : (chosenPlay === 'iso' ? 'triple_threat' : (chosenPlay === 'pick_and_roll' ? 'pick_and_roll' : 'defense'));
          this.activeMoment = this.createMomentContext(toAlloc, true, this.clock);
          var toDiffTag = this.activeMoment.difficultyMeta ? ('[' + this.activeMoment.difficultyMeta.stars + '] ') : '';
          this.addLog('🔥 ' + toDiffTag + 'JOGADA DE DESCONTO DE TEMPO! ' + (this.activeMoment.situation ? this.activeMoment.situation.label : ''), 'highlight');
          return { event: 'key_moment', context: this.activeMoment };
        }

        // Tactical Intentional Foul Free Throws in final 28s when leading by 1-4!
        // Consumes a real 'my' possession from the queue instead of replacing the whole tick.
        if (this.clutchMode && this.onCourt && this.clockSec <= 28 && this.clockSec >= 4 && this.getScoreDiff() >= 1 && this.getScoreDiff() <= 4 && Math.random() < 0.65) {
          var ftIdx = queue.indexOf('my');
          if (ftIdx === -1 && queue.length > 0) {
            ftIdx = 0;
            this.alignQueueSlot(queue, ftIdx, 'my');
          }
          if (ftIdx !== -1) {
            for (var fi = 0; fi < ftIdx; fi++) {
              this.simulateQueuedSlot(queue[fi]);
            }
            this.pendingPossessions = queue.slice(ftIdx + 1);
            this.paused = true;
            this.minutesSinceKeyMoment = 0;
            var ftAlloc = NSB.match.playDirector
              ? NSB.match.playDirector.selectSituation(this, { forcedId: 'clutch_freethrows', isClutch: true, reasonTag: 'Falta tática nos últimos segundos!' })
              : 'freethrow';
            this.activeMoment = this.createMomentContext(ftAlloc, true, this.clock);
            this.addLog('🚨 [★★★★] FALTA TÁTICA! Lances livres sob pressão máxima!', 'highlight');
            return { event: 'key_moment', context: this.activeMoment };
          }
        }

        // Check Key Moment Trigger (replaces ONLY 1 possession from this tick's queue!)
        if (queue.length > 0 && this.shouldTriggerKeyMoment(this.clutchMode)) {
          var hasMySlot = queue.indexOf('my') !== -1;
          var hasOppSlot = queue.indexOf('opp') !== -1;
          var onlyMySlot = hasMySlot && !hasOppSlot;
          var onlyOppSlot = hasOppSlot && !hasMySlot;
          var emergencyLastShot = this.clutchMode && this.clockSec <= 18 && this.getScoreDiff() <= 0;
          var dirOverrides = { isClutch: this.clutchMode, allowFreeThrow: true };

          if (emergencyLastShot) {
            dirOverrides.onlyOffense = true;
            dirOverrides.allowFreeThrow = false;
            dirOverrides.minDifficulty = 3;
            if (onlyOppSlot) {
              this.alignQueueSlot(queue, 0, 'my');
              onlyOppSlot = false;
              onlyMySlot = true;
            }
          } else if (this.clutchMode) {
            if (onlyMySlot) dirOverrides.onlyOffense = true;
            else if (onlyOppSlot) dirOverrides.onlyDefense = true;
          }

          var alloc;
          if (NSB.match.playDirector) {
            alloc = NSB.match.playDirector.selectSituation(this, dirOverrides);
          } else {
            alloc = pickWeightedMoment(this.posWeights, {
              allowFreeThrow: dirOverrides.allowFreeThrow !== false,
              ftProb: this.clutchMode ? 0.14 : 0.08,
              posture: this.posture,
              onlyOffense: dirOverrides.onlyOffense,
              onlyDefense: dirOverrides.onlyDefense
            });
          }

          var resolvedType = (typeof alloc === 'object' && alloc.situation) ? alloc.situation.baseType : alloc;
          var kmIsMyOffense = resolvedType !== 'defense';
          var kmSide = kmIsMyOffense ? 'my' : 'opp';
          var kmIdx = queue.indexOf(kmSide);
          if (kmIdx === -1) {
            kmIdx = 0;
            this.alignQueueSlot(queue, kmIdx, kmSide);
          }

          // Simulate all slots BEFORE the key moment; queue the rest for after resolution.
          for (var ki = 0; ki < kmIdx; ki++) {
            this.simulateQueuedSlot(queue[ki]);
          }
          this.pendingPossessions = queue.slice(kmIdx + 1);
          this.paused = true;
          this.minutesSinceKeyMoment = 0;

          this.activeMoment = this.createMomentContext(alloc, this.clutchMode, this.clock);
          var dMeta = this.activeMoment.difficultyMeta;
          var sObj = this.activeMoment.situation;
          var dTag = dMeta ? ('[' + dMeta.stars + ' ' + dMeta.label + '] ') : '';
          var sitName = sObj ? sObj.label : 'JOGADA CHAVE';
          this.addLog(
            (this.clutchMode ? '🔥 ' : '⚡ ') + dTag + sitName + (this.activeMoment.reasonTag ? ' — ' + this.activeMoment.reasonTag : ''),
            'highlight'
          );
          return { event: 'key_moment', context: this.activeMoment };
        }

        // Normal Simulation Tick: consume every slot in this tick's possession queue.
        for (var qi = 0; qi < queue.length; qi++) {
          this.simulateQueuedSlot(queue[qi]);
        }
        if (!this.clutchMode) {
          this.logTickSummary();
        }
        this.tickSummary = null;

        // Quarter End / Halftime / Overtime / Final Buzzer Check
        if (this.clockSec <= 0) {
          return this.handlePeriodEnd();
        }

        return { event: 'tick' };
      },

      handlePeriodEnd: function () {
        this.pendingPossessions = [];
        this.tickSummary = null;
        if (this.quarter === 1) {
          this.quarter = 2;
          this.clockSec = 600;
          this.clock = '10:00';
          // FIBA: team fouls reset to 0 at the start of each new quarter (Q1 -> Q2)
          this.teamFoulsMy = 0;
          this.teamFoulsOpp = 0;
          this.addLog('Fim do 1.º Quarto (' + this.homeScore + '-' + this.awayScore + '). Arranca o 2.º Quarto!', 'highlight');
          this.evaluateCoachRotation();
          return { event: 'tick' };
        }

        if (this.quarter === 2 && !this.halftimeShown) {
          this.halftimeShown = true;
          this.paused = true;
          if (NSB.core.audio) NSB.core.audio.whistle();
          this.addLog('⏸️ INTERVALO! ' + this.homeTeam.short + ' ' + this.homeScore + ' - ' + this.awayScore + ' ' + this.awayTeam.short + '.', 'highlight');
          return { event: 'halftime' };
        }

        if (this.quarter === 3) {
          this.quarter = 4;
          this.clockSec = 600;
          this.clock = '10:00';
          // FIBA: team fouls reset to 0 at the start of each new quarter (Q3 -> Q4)
          this.teamFoulsMy = 0;
          this.teamFoulsOpp = 0;
          this.addLog('Início do 4.º e último Quarto! (' + this.homeScore + '-' + this.awayScore + ')', 'highlight');
          this.evaluateCoachRotation();
          return { event: 'tick' };
        }

        // End of Q4 or OT!
        if (this.homeScore === this.awayScore) {
          if (this.quarter < 6) {
            // REAL PLAYABLE 5-MINUTE OVERTIME!
            // Authentic FIBA rule: team fouls from Q4 CARRY OVER into OT (and OT1 -> OT2).
            // We intentionally do NOT reset this.teamFoulsMy / this.teamFoulsOpp here.
            this.quarter += 1;
            this.isOvertime = true;
            this.clutchMode = true;
            this.timeoutOffered = false;
            this.clockSec = 300;
            this.clock = '05:00';
            this.quarterScores.home.push(0);
            this.quarterScores.away.push(0);
            if (NSB.core.audio) NSB.core.audio.whistle();
            this.addLog('🚨 EMPATE!! VAMOS A PROLONGAMENTO (OT' + (this.quarter - 4) + ' · 5:00)!', 'highlight');
            this.evaluateCoachRotation();
            return { event: 'tick' };
          } else {
            // Sudden tiebreak after 2OT
            var otWin = Math.random() < clamp(0.5 + (this.rating - 6.0) * 0.12, 0.25, 0.82);
            this.addPoints(otWin, 2);
            this.addLog(
              otWin ? 'BUZZER BEATER NO 2.º PROLONGAMENTO!! Vitória épica!' : 'Cesto rival no último segundo do 2.º prolongamento!',
              otWin ? 'good' : 'bad'
            );
          }
        }

        this.finished = true;
        if (NSB.core.audio) NSB.core.audio.buzzer();
        this.addLog('🔔 BUZZER FINAL! ' + this.homeTeam.short + ' ' + this.homeScore + ' - ' + this.awayScore + ' ' + this.awayTeam.short + '!', 'highlight');
        return { event: 'finished', result: this.buildFinalResult() };
      },

      resumeFromHalftime: function () {
        this.quarter = 3;
        this.clockSec = 600;
        this.clock = '10:00';
        // FIBA: team fouls reset to 0 at the start of Q3 after halftime
        this.teamFoulsMy = 0;
        this.teamFoulsOpp = 0;
        // Small halftime recovery (never pushes energy above recovery cap) — break also cools off Hot Hand!
        var htGain = (this.energyParams && this.energyParams.halftimeRec) || (this.freshBoost ? 6 : 3);
        var htCap = Math.max(this.energy, Math.min(100, this.energyRecoveryCap || this.startEnergy));
        var beforeHt = this.energy;
        this.energy = clamp(this.energy + htGain, 5, htCap);
        var actualHtGain = Math.round(this.energy - beforeHt);
        this.onFire = false;
        this.hotStreak = Math.min(1, this.hotStreak);
        this.paused = false;
        this.addLog('Início do 3.º Quarto! (+' + actualHtGain + '% Energia recuperada no intervalo)', 'highlight');
        this.evaluateCoachRotation();
      },

      applyTimeoutChoice: function (choiceId) {
        this.pendingTimeoutPlay = choiceId || 'iso';
        this.paused = false;
        var label = choiceId === 'iso'
          ? '🎯 Plano definido: Isolamento para ti!'
          : (choiceId === 'pick_and_roll'
            ? '🧠 Plano definido: Pick & Roll — lê a defesa!'
            : '🛡️ Plano definido: Pressão Defensiva total!');
        this.addLog(label, 'highlight');
      },

      resolveKeyMoment: function (kmResult) {
        var mType = this.activeMoment ? this.activeMoment.type : 'shoot2';
        var isClutch = Boolean(this.activeMoment && this.activeMoment.clutch);
        var diffTier = (this.activeMoment && this.activeMoment.difficulty) || 2;
        var diffMeta = (this.activeMoment && this.activeMoment.difficultyMeta) || { rewardMult: 1.0, missPenaltyMult: 1.0, momentumMult: 1.0 };
        var isChainMoment = Boolean(this.activeMoment && this.activeMoment.fromSteal);

        // Telemetry: every resolved key/chain moment is one real possession
        if (isChainMoment) {
          this.telemetry.chainPossMy += 1;
          if (!this.isOvertime) this.telemetry.regulationPossMy += 1;
        } else if (mType === 'defense') {
          this.telemetry.kmPossOpp += 1;
          if (!this.isOvertime) this.telemetry.regulationPossOpp += 1;
        } else {
          this.telemetry.kmPossMy += 1;
          if (!this.isOvertime) this.telemetry.regulationPossMy += 1;
        }

        var wasOnFire = this.onFire;
        this.stats.momentsTotal += 1;
        if (this.stats.difficultyCounts && typeof this.stats.difficultyCounts[diffTier] === 'number') {
          this.stats.difficultyCounts[diffTier] += 1;
        }
        if (kmResult.success) {
          this.stats.momentsWon += 1;
          this.hotStreak += 1;
          this.coldStreak = 0;
          if (this.hotStreak >= 3 || (this.hotStreak >= 2 && this.rating >= 7.6)) {
            this.onFire = true;
          }
        } else {
          // ONE miss immediately extinguishes "Em Chamas"!
          this.coldStreak += 1;
          this.hotStreak = 0;
          this.onFire = false;
        }

        // Detailed Box Score tracking (Stage 1.4: fouls, FTs, bonus & and-ones)
        var ownPts = (kmResult.points && !kmResult.assist) ? kmResult.points : 0;
        this.stats.points += ownPts;
        this.telemetry.playerKmPts += ownPts;
        if (isClutch && ownPts > 0) this.stats.clutchPoints += ownPts;

        var made2 = kmResult.made2 || 0;
        var made3 = kmResult.made3 || 0;
        var isPlayerAndOne = Boolean(kmResult.andOne) && mType !== 'defense' && !kmResult.assist;
        if (isPlayerAndOne && made2 + made3 === 0) {
          made2 = 1;
        }

        if (isPlayerAndOne) {
          // Shooting And-One: FG counts + 1 bonus FT + opponent team foul
          var andOneFta = kmResult.fta || 1;
          var andOneFtm = typeof kmResult.ftm === 'number'
            ? kmResult.ftm
            : Math.max(0, ownPts - (made3 ? 3 : 2));
          this.stats.fgm += 1;
          this.stats.fga += 1;
          if (made3) this.stats.att3 += 1;
          this.stats.fta += andOneFta;
          this.stats.ftm += andOneFtm;
          this.teamFoulsOpp += 1;
          this.telemetry.foulsOpp += 1;
          this.telemetry.ftaMy += andOneFta;
          this.telemetry.ftmMy += andOneFtm;
          this.telemetry.andOnesMy += 1;
        } else if (mType === 'freethrow') {
          // Free-throw key moment: every FT trip corresponds to a foul by the opponent
          var ftTripAttempts = kmResult.fta || 2;
          this.stats.fta += ftTripAttempts;
          this.stats.ftm += ownPts;
          this.teamFoulsOpp += 1;
          this.telemetry.foulsOpp += 1;
          this.telemetry.ftaMy += ftTripAttempts;
          this.telemetry.ftmMy += ownPts;
        } else if (kmResult.drawnFoul) {
          // Drawn foul without and-one: 2 FTs (or kmResult.fta) + opponent team foul
          var drawnFta = kmResult.fta || 2;
          this.stats.fta += drawnFta;
          this.stats.ftm += ownPts;
          this.teamFoulsOpp += 1;
          this.telemetry.foulsOpp += 1;
          this.telemetry.ftaMy += drawnFta;
          this.telemetry.ftmMy += ownPts;
        } else if (mType !== 'defense' && !kmResult.assist) {
          if (made2 || made3) {
            this.stats.fgm += 1;
            this.stats.fga += 1;
            if (made3) this.stats.att3 += 1;
          } else if (kmResult.turnover || kmResult.foulType === 'offensive_foul') {
            this.stats.turnovers += 1;
          } else if (kmResult.buzzerExpired) {
            // Buzzer expired before shot release: period ended without a live FGA
          } else if (kmResult.shotAttempt || mType === 'shoot2' || mType === 'shoot3' || mType === 'open_3' || mType === 'open_layup' || mType === 'fastbreak') {
            this.stats.fga += 1;
            if (kmResult.shotIs3 || mType === 'shoot3' || mType === 'open_3') this.stats.att3 += 1;
          } else if (!kmResult.success && (mType === 'pass' || mType === 'drive')) {
            this.stats.turnovers += 1;
          }
        }

        this.stats.made2 += made2;
        this.stats.made3 += made3;
        this.stats.assists += kmResult.assist || 0;
        this.stats.steals += kmResult.steal || 0;
        this.stats.blocks += kmResult.block || 0;
        this.stats.rebounds += kmResult.rebound || 0;
        this.stats.drives += kmResult.drive || 0;

        // Team made field goals: player's own makes (incl. and-ones) and assisted teammate baskets
        if (kmResult.assist) {
          this.telemetry.teamFgmMy += 1;
        } else if (mType !== 'defense' && (made2 + made3) > 0) {
          this.telemetry.teamFgmMy += 1;
        }

        // Apply Score & Dynamic On-Court Buffs (scaled by Situation Difficulty Momentum!)
        var momMult = diffMeta.momentumMult || 1.0;
        if (kmResult.points > 0) {
          this.addPoints(true, kmResult.points);
          if (this.tickSummary) this.tickSummary.myTotal += kmResult.points;
          if (kmResult.assist) {
            this.playmakingBuff = clamp(this.playmakingBuff + 0.032 * momMult, 0, 0.085);
          }
        } else if (mType === 'defense') {
          if (kmResult.success) {
            this.defenseBuff = clamp(this.defenseBuff + 0.036 * momMult, 0, 0.09);
          } else {
            var oppPts = typeof kmResult.oppPoints === 'number' ? kmResult.oppPoints : 2;
            if (oppPts > 0) {
              this.addPoints(false, oppPts);
              if (this.tickSummary) this.tickSummary.oppTotal += oppPts;
            }
            // Guaranteed referee whistle (pump fake / reach-in foul) OR residual reckless foul risk!
            var foulCalled = Boolean(kmResult.foulGuaranteed) || (Boolean(kmResult.committedFoul) && Math.random() < 0.65);
            if (foulCalled) {
              this.stats.fouls += 1;
              this.teamFoulsMy += 1;
              this.telemetry.foulsMy += 1;

              // Opponent foul/FT telemetry for the resulting free throws
              var kmFtaOpp = typeof kmResult.ftaOpp === 'number' ? kmResult.ftaOpp : null;
              var kmFtmOpp = typeof kmResult.ftmOpp === 'number' ? kmResult.ftmOpp : null;
              if (kmFtaOpp === null) {
                if (kmResult.foulType === 'and_one') {
                  kmFtaOpp = 1;
                  kmFtmOpp = Math.max(0, oppPts - 2);
                } else if (kmResult.foulType === 'shooting_foul') {
                  kmFtaOpp = 2;
                  kmFtmOpp = oppPts;
                } else if (kmResult.foulType === 'reach_in' && kmResult.bonusFT) {
                  kmFtaOpp = 2;
                  kmFtmOpp = oppPts;
                } else {
                  kmFtaOpp = 0;
                  kmFtmOpp = 0;
                }
              }
              if (kmFtmOpp === null) kmFtmOpp = Math.min(kmFtaOpp, oppPts);
              if (kmFtaOpp > 0) {
                this.telemetry.ftaOpp += kmFtaOpp;
                this.telemetry.ftmOpp += kmFtmOpp;
              }
              if (kmResult.foulType === 'and_one') this.telemetry.andOnesOpp += 1;
              if (kmResult.foulType === 'reach_in' && kmResult.bonusFT) this.telemetry.bonusTripsOpp += 1;

              var foulKindTxt;
              if (kmResult.foulType === 'and_one') {
                foulKindTxt = '🚨 AND-ONE!! Falta + cesto (+' + oppPts + ' PTS rival) — ' + this.stats.fouls + '/5 faltas!';
              } else if (kmResult.foulType === 'shooting_foul') {
                foulKindTxt = '🚨 FALTA DE LANÇAMENTO (' + this.stats.fouls + '/5)! Lances livres para o rival (+' + oppPts + ' PTS)!';
              } else if (kmResult.foulType === 'reach_in') {
                if (kmResult.bonusFT) {
                  foulKindTxt = oppPts > 0
                    ? '🚨 FALTA DE ROUBO (' + this.stats.fouls + '/5)! BÓNUS! Rival converte ' + oppPts + '/2 lances livres (+' + oppPts + ' PTS)!'
                    : '🚨 FALTA DE ROUBO (' + this.stats.fouls + '/5)! BÓNUS! Rival falha os 2 lances livres (0/2).';
                } else {
                  foulKindTxt = '🚨 FALTA DE ROUBO (' + this.stats.fouls + '/5)! Reposição lateral adversária (fora do bónus).';
                }
              } else {
                foulKindTxt = '🚨 FALTA PESSOAL (' + this.stats.fouls + '/5)! Cuidado com os problemas de faltas!';
              }
              this.addLog(foulKindTxt, 'bad');
              if (this.stats.fouls >= 5) {
                this.fouledOut = true;
                this.onCourt = false;
                this.addLog('🟥 5.ª FALTA!! Foste EXCLUÍDO da partida!', 'bad');
              }
            }
          }
        } else if (!kmResult.success && (kmResult.foulGuaranteed || kmResult.committedFoul)) {
          // Offensive foul (Charge on Euro-Step / 1v1 Drive) -> personal foul + turnover!
          this.stats.fouls += 1;
          this.teamFoulsMy += 1;
          this.telemetry.foulsMy += 1;
          this.addLog('🚨 FALTA ATACANTE (' + this.stats.fouls + '/5)! Posse perdida para o adversário!', 'bad');
          if (this.stats.fouls >= 5) {
            this.fouledOut = true;
            this.onCourt = false;
            this.addLog('🟥 5.ª FALTA!! Foste EXCLUÍDO da partida!', 'bad');
          }
        }

        var clutchMult = isClutch ? 1.35 : 1.0;
        var diffMult = kmResult.ratingDelta >= 0 ? (diffMeta.rewardMult || 1.0) : (diffMeta.missPenaltyMult || 1.0);
        // Balanced rating curve: tough shots reward BIG and penalize gently; easy misses hurt more!
        var delta = (kmResult.ratingDelta >= 0 ? kmResult.ratingDelta * 0.60 : kmResult.ratingDelta * 1.15) * clutchMult * diffMult;
        if (kmResult.assist) delta += 0.10 * (diffMeta.rewardMult || 1.0);
        if (mType === 'defense' && kmResult.success) delta += 0.10 * (diffMeta.rewardMult || 1.0);

        this.rating = clamp(
          Math.round((this.rating + delta) * 10) / 10,
          3.0,
          10.0
        );

        if (kmResult.buzzerBeater && kmResult.success) {
          var bbCommentary = kmResult.commentary ? String(kmResult.commentary) : '';
          if (bbCommentary.indexOf('🚨 BUZZER BEATER!!') === -1) {
            kmResult.commentary = bbCommentary ? ('🚨 BUZZER BEATER!! ' + bbCommentary) : '🚨 BUZZER BEATER!!';
          }
        }

        this.addLog(kmResult.commentary, kmResult.success ? 'good' : 'bad');

        if (!wasOnFire && this.onFire) {
          this.addLog('🔥 ESTÁS EM CHAMAS! A equipa confia em ti e a defesa rival vai apertar a marcação!', 'highlight');
        } else if (wasOnFire && !this.onFire) {
          this.addLog('🧯 Esfriaste! O erro apagou a mão quente.', 'normal');
        }

        // Chained Reward: Steal / Block triggers immediate Fast-Break!
        // (No transition play once the period clock has expired at 0:00.)
        var canTriggerChain = Boolean(kmResult.triggersFastbreak && !this.finished && !this.fouledOut && this.clockSec > 0);
        if (canTriggerChain) {
          // The chain fast-break is a real 'my' transition possession: consume a queued
          // 'my' slot, or borrow from the future budget so totals never inflate.
          var chainConsumedPending = false;
          if (this.pendingPossessions && this.pendingPossessions.length > 0 && this.pendingPossessions[0] === 'my') {
            this.pendingPossessions.shift();
            chainConsumedPending = true;
          } else if (this.pendingPossessions && this.pendingPossessions.indexOf('my') !== -1) {
            this.pendingPossessions.splice(this.pendingPossessions.indexOf('my'), 1);
            chainConsumedPending = true;
          }
          if (!chainConsumedPending) {
            var chainRate = ((this.isOvertime ? NSB.match.model.CONFIG.possessionsPerOT / 5 : NSB.match.model.CONFIG.possessionsPerQuarter / 10) * 2);
            var chainFutureBudget = this.possAccumulator + (this.clockSec / 60) * chainRate;
            var canRepay = chainFutureBudget >= 1 - 1e-9 || (!this.isOvertime && this.quarter < 4);
            if (canRepay) {
              this.possAccumulator -= 1;
              this.nextPossessionIsMy = false;
            } else {
              // No remaining possession budget can repay this transition (end of Q4/OT).
              canTriggerChain = false;
            }
          }
        }
        if (canTriggerChain) {
          var fbId = (this.playerPosition === 'PG' && Math.random() < 0.45) ? 'fastbreak_2v1' : 'fastbreak_1v0';
          var fbAlloc = NSB.match.playDirector
            ? NSB.match.playDirector.selectSituation(this, { forcedId: fbId, isClutch: isClutch, reasonTag: 'Saída rápida após roubo de bola!' })
            : 'fastbreak';
          this.activeMoment = this.createMomentContext(fbAlloc, isClutch, this.clock);
          this.activeMoment.fromSteal = true;
          this.paused = true;
          this.addLog('⚡ CONTRA-ATAQUE EM TRANSIÇÃO!! Sais disparado para o cesto!', 'highlight');
          return { event: 'chain_moment', context: this.activeMoment };
        }

        this.activeMoment = null;
        this.paused = false;

        // Drain remaining queued possessions from this tick (with the player's live
        // onCourt state, so a foul-out immediately runs the rest off-court).
        this.drainPendingPossessions();
        if (!this.clutchMode) {
          this.logTickSummary();
        }
        this.tickSummary = null;

        // Check immediate coach reaction (foul trouble / cold streak)
        this.evaluateCoachRotation();

        if (this.clockSec <= 0) {
          return this.handlePeriodEnd();
        }

        return { event: 'resumed' };
      },

      buildFinalResult: function () {
        var playerScore = this.getMyScore();
        var oppScore = this.getOppScore();
        var didPlay = this.stats.secondsPlayed >= 30 || this.stats.momentsTotal > 0;
        var mins = didPlay ? Math.max(1, Math.round(this.stats.secondsPlayed / 60)) : 0;
        this.stats.minutes = mins;

        var ddCount = 0;
        if (this.stats.points >= 10) ddCount += 1;
        if (this.stats.assists >= 10) ddCount += 1;
        if (this.stats.rebounds >= 10) ddCount += 1;
        if (this.stats.steals >= 10) ddCount += 1;
        if (this.stats.blocks >= 10) ddCount += 1;

        var eff = this.stats.momentsTotal > 0 ? (this.stats.momentsWon / this.stats.momentsTotal) : 0.55;

        return {
          fixture: this.fixture,
          competition: this.competition,
          workRate: this.workRate,
          posture: this.posture,
          loadManagement: this.loadManagement,
          role: this.role,
          importance: this.importance,
          didNotPlay: !didPlay,
          fouledOut: this.fouledOut,
          wentToOvertime: this.isOvertime,
          quarterScores: this.quarterScores,
          homeScore: this.homeScore,
          awayScore: this.awayScore,
          playerScore: playerScore,
          oppScore: oppScore,
          won: playerScore > oppScore,
          rating: didPlay ? this.rating : 6.0,
          efficiency: eff,
          doubleDouble: ddCount >= 2,
          tripleDouble: ddCount >= 3,
          endEnergy: Math.round(this.energy),
          stats: this.stats
        };
      }
    };

    return session;
  };
})(window.NSB);
