(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * DYNAMIC PLAY DIRECTOR (Alocador Dinâmico de Situações & Dificuldade)
   * =========================================================================
   * Decides WHICH Difficulty Tier (1-4) and WHICH specific basketball scenario
   * to allocate based on:
   *   1. Opponent defense strength vs Player OVR
   *   2. Immediate performance (Hot Hand -> opponent adjusts with traps/doubles;
   *      Cold Streak -> coach draws up a high-percentage confidence play!)
   *   3. Team Chemistry & Offensive Posture (Collective vs Balanced vs Hero/Star)
   *   4. Match Importance (1★-5★), Quarter & Clutch Time pressure
   *   5. Energy / Fatigue & Anti-repeat memory
   */

  function clamp(v, min, max) {
    return NSB.core.clamp(v, min, max);
  }

  function pickWeighted(items, weightFn) {
    var total = 0;
    var weights = items.map(function (it) {
      var w = Math.max(0, weightFn(it));
      total += w;
      return w;
    });
    if (total <= 0) return items[0];
    var roll = Math.random() * total;
    var acc = 0;
    for (var i = 0; i < items.length; i++) {
      acc += weights[i];
      if (roll <= acc) return items[i];
    }
    return items[items.length - 1];
  }

  NSB.match.playDirector = {
    /**
     * Computes live probability weights for Difficulty Tiers 1..4 + a human-readable
     * tactical reason explaining WHY this difficulty level was allocated.
     */
    computeDifficultyDistribution: function (session, opts) {
      opts = opts || {};
      var isClutch = Boolean(opts.isClutch || session.clutchMode);
      var impLevel = (session.importance && session.importance.level) || 3;
      var oppRating = (session.oppTeam && session.oppTeam.rating) || 60;
      var playerOvr = session.playerOvr || 60;
      var teamChem = session.teamChem || 50;

      // Baseline balanced distribution (mostly Tier 2, healthy Tier 1 & Tier 3, rare Tier 4)
      var w1 = 24;
      var w2 = 48;
      var w3 = 23;
      var w4 = 5;
      var reason = 'Ritmo de jogo em meia-quadra';

      // 1. Opponent Defense vs Player OVR (gentler curve so under-level players still get playable reads!)
      var defDiff = oppRating - playerOvr; // positive = tougher defense
      if (defDiff >= 10) {
        w1 -= 6; w2 -= 2; w3 += 7; w4 += 3;
      } else if (defDiff <= -8) {
        w1 += 10; w2 += 4; w3 -= 8; w4 -= 3;
      }

      // 2. Team Chemistry & Offensive Posture
      if (teamChem >= 68) {
        w1 += 7; w2 += 4;
      } else if (teamChem <= 35) {
        w1 -= 6; w3 += 6;
      }

      if (session.posture === 'collective') {
        w1 += 8; w2 += 8; w3 -= 6; w4 -= 4;
      } else if (session.posture === 'star') {
        w1 -= 7; w2 -= 4; w3 += 10; w4 += 8;
      }

      // 3. Match Importance & Quarter Progression
      if (impLevel >= 4) {
        w1 -= 6; w3 += 8; w4 += 5;
      } else if (impLevel <= 2) {
        w1 += 8; w3 -= 5; w4 -= 3;
      }

      if (session.quarter <= 2) {
        w1 += 4; w2 += 5; w4 -= 3;
      } else if (session.quarter >= 4) {
        w1 -= 7; w3 += 8; w4 += 6;
      }

      // 4. Fatigue (low energy makes creating easy separation harder)
      if (session.energy < 32) {
        w1 -= 6; w3 += 6;
      }

      // 5. Immediate Performance — Scouting Adjustment vs Confidence Play!
      var isHot = Boolean(session.onFire);
      var isCold = session.coldStreak >= 2 || session.rating <= 5.0;

      if (isClutch) {
        w1 = 4;
        w2 = 24;
        w3 = 44;
        w4 = 28;
        reason = 'Defesa sufocante no Clutch Time!';
      } else if (isHot) {
        w1 -= 10;
        w2 -= 4;
        w3 += 18;
        w4 += 15;
        reason = 'Defesa adversária ajustou e pressiona-te (Em Chamas 🔥)!';
      } else if (isCold) {
        w1 += 24;
        w2 += 16;
        w3 -= 14;
        w4 = 0;
        reason = 'Jogada de confiança desenhada pelo treinador!';
      }

      if (opts.minDifficulty) {
        if (opts.minDifficulty >= 2) w1 = 0;
        if (opts.minDifficulty >= 3) { w1 = 0; w2 = 0; }
        if (opts.minDifficulty >= 4) { w1 = 0; w2 = 0; w3 = 0; }
      }

      return {
        weights: {
          1: Math.max(0, w1),
          2: Math.max(0, w2),
          3: Math.max(0, w3),
          4: Math.max(0, w4)
        },
        reason: reason
      };
    },

    /**
     * Selects a specific Situation from NSB.match.PLAY_CATALOG tailored to the player's
     * position, trained skills, posture, and anti-repeat history.
     */
    selectSituation: function (session, overrides) {
      overrides = overrides || {};
      var catalog = NSB.match.PLAY_CATALOG;
      var metaMap = NSB.match.PLAY_DIFFICULTY_META;

      // Direct forced situation (e.g. steal -> fastbreak_1v0, intentional foul -> clutch_freethrows)
      if (overrides.forcedId) {
        var exact = NSB.match.getSituationById(overrides.forcedId);
        if (exact) {
          return {
            situation: exact,
            difficultyMeta: metaMap[exact.difficulty],
            reasonTag: overrides.reasonTag || exact.shortDesc
          };
        }
      }

      var dist = this.computeDifficultyDistribution(session, overrides);
      var tiers = [1, 2, 3, 4];
      var pickedTier = pickWeighted(tiers, function (t) { return dist.weights[t]; });

      var allowFT = overrides.allowFreeThrow !== false;
      var pool = catalog.filter(function (s) {
        if (!allowFT && s.category === 'freethrow') return false;
        if (overrides.onlyOffense && s.category === 'defense') return false;
        if (overrides.onlyDefense && s.category !== 'defense') return false;
        if (overrides.allowedCategories && overrides.allowedCategories.indexOf(s.category) === -1) return false;
        return s.difficulty === pickedTier;
      });

      // Fallback to nearest tier if filtered pool is empty
      if (!pool.length) {
        pool = catalog.filter(function (s) {
          if (!allowFT && s.category === 'freethrow') return false;
          if (overrides.onlyOffense && s.category === 'defense') return false;
          if (overrides.onlyDefense && s.category !== 'defense') return false;
          if (overrides.allowedCategories && overrides.allowedCategories.indexOf(s.category) === -1) return false;
          return Math.abs(s.difficulty - pickedTier) <= 1;
        });
      }
      if (!pool.length) pool = catalog;

      var pos = session.playerPosition || 'SF';
      var skills = session.playerSkills || { shooting2: 30, shooting3: 30, passing: 30, dribbling: 30, defense: 30, speed: 30 };
      var recent = session.recentSituations || [];
      var lastCat = recent.length ? recent[0].category : null;

      var chosen = pickWeighted(pool, function (sit) {
        // 1. Position affinity
        var w = (sit.posAffinity && sit.posAffinity[pos]) || 1.0;

        // 2. Skill alignment (rewards what you actually trained!)
        var skSum = 0;
        var skList = sit.skillKeys || ['shooting2'];
        for (var i = 0; i < skList.length; i++) {
          skSum += (skills[skList[i]] || 30);
        }
        var skAvg = skSum / skList.length;
        w *= (0.55 + (skAvg / 99) * 1.15);

        // Keep free throws at realistic ~8% share unless specifically forced
        if (sit.category === 'freethrow') {
          w *= overrides.isClutch ? 0.45 : 0.24;
        }

        // 3. Posture & Halftime Tactic bias
        if (session.posture === 'collective') {
          if (sit.category === 'playmaking' || sit.id === 'fastbreak_2v1') w *= 1.60;
          if (sit.category === 'scoring2' || sit.category === 'scoring3') w *= 0.78;
        } else if (session.posture === 'star') {
          if (sit.category === 'scoring3' || sit.category === 'scoring2' || sit.category === 'slashing') w *= 1.40;
          if (sit.category === 'playmaking') w *= 0.68;
        }

        // 3b. Tactical scouting adjustments (hot-hand traps & buzzer-beater with a live clock)
        if (session.onFire && (sit.id === 'double_team_trap' || sit.id === 'pnr_hedge_split' || sit.id === 'pnr_blitz_trap')) {
          w *= 1.65;
        }
        if (typeof session.clockSec === 'number' && session.clockSec <= 18 && !overrides.onlyDefense) {
          if (sit.id === 'buzzer_beater_heave') w *= 2.8;
          else if (sit.id === 'clutch_hero_iso') w *= 1.6;
        }

        // 4. Anti-repeat variety memory
        for (var r = 0; r < Math.min(recent.length, 3); r++) {
          if (recent[r].id === sit.id) {
            w *= (r === 0 ? 0.06 : 0.22);
            break;
          }
        }
        if (lastCat && sit.category === lastCat && !overrides.onlyDefense) {
          w *= 0.52;
        }

        return w;
      });

      // Record in anti-repeat history
      if (!session.recentSituations) session.recentSituations = [];
      session.recentSituations.unshift({ id: chosen.id, category: chosen.category, difficulty: chosen.difficulty });
      if (session.recentSituations.length > 6) session.recentSituations.length = 6;

      return {
        situation: chosen,
        difficultyMeta: metaMap[chosen.difficulty],
        reasonTag: overrides.reasonTag || dist.reason
      };
    }
  };
})(window.NSB);
