(function (NSB) {
  'use strict';

  var SKILL_META = [
    { key: 'shooting2', label: 'Lançamento 2PT', icon: '🎯', desc: 'Aumenta precisão e linha de mira na meia-distância e lances livres.' },
    { key: 'shooting3', label: 'Triplos 3PT', icon: '🔥', desc: 'Alarga margem de swish e reduz o desvio nos triplos.' },
    { key: 'passing', label: 'Passe & Visão', icon: '🤝', desc: 'Aumenta raio de receção dos colegas em passes e alley-oops.' },
    { key: 'dribbling', label: 'Drible', icon: '⚡', desc: 'Mais controlo de bola, agilidade no 1v1 e facilidade em sacar faltas.' },
    { key: 'defense', label: 'Defesa', icon: '🛡️', desc: 'Alarga alcance de roubo/abafão, reduz faltas e melhora ressaltos.' },
    { key: 'speed', label: 'Velocidade', icon: '💨', desc: 'Controla velocidade de movimento na defesa, arranque e contra-ataques.' }
  ];

  function xpNeededForLevel(level) {
    return 40 + Math.floor(level * 1.45);
  }

  NSB.systems.training = {
    SKILL_META: SKILL_META,
    TRAINING_ENERGY_COST: 40,
    MIN_TRAINING_ENERGY_COST: 33,

    xpNeededForLevel: xpNeededForLevel,

    getTrainingEnergyCost: function (state) {
      var trainer = NSB.core.getActiveTrainer(state);
      var save = (trainer && trainer.trainEnergySave) || 0;
      return Math.max(this.MIN_TRAINING_ENERGY_COST, this.TRAINING_ENERGY_COST - save);
    },

    addSkillXp: function (state, skillKey, xpAmount, opts) {
      var p = state.player;
      if (typeof p.skills[skillKey] !== 'number') return 0;
      p.skillXp[skillKey] = (p.skillXp[skillKey] || 0) + xpAmount;
      var touchLastUsed = !(opts && opts.touchLastUsed === false);
      if (touchLastUsed && p.skillLastUsed) {
        p.skillLastUsed[skillKey] = p.careerStats.games;
      }
      var gainedLevels = 0;

      while (p.skills[skillKey] < 99 && p.skillXp[skillKey] >= xpNeededForLevel(p.skills[skillKey])) {
        p.skillXp[skillKey] -= xpNeededForLevel(p.skills[skillKey]);
        p.skills[skillKey] += 1;
        gainedLevels += 1;
      }
      if (gainedLevels > 0 && NSB.core.audio) {
        NSB.core.audio.levelUp();
      }
      return gainedLevels;
    },

    // Classic NSS Skill Decay if a skill is neglected for threshold+ matches (Trainer protects!)
    applySkillDecayCheck: function (state, decayThreshold) {
      var p = state.player;
      var trainer = NSB.core.getActiveTrainer(state);
      var protection = trainer ? trainer.decayProtection : 0;
      if (protection >= 1.0) return [];

      var threshold = (typeof decayThreshold === 'number' && isFinite(decayThreshold) && decayThreshold >= 4)
        ? Math.round(decayThreshold)
        : 6;
      var decayed = [];
      var curGames = p.careerStats.games;
      if (!p.skillLastUsed) return decayed;

      SKILL_META.forEach(function (meta) {
        var last = p.skillLastUsed[meta.key] || 0;
        var idle = curGames - last;
        if (idle >= threshold && p.skills[meta.key] > 18) {
          var chance = 0.22 * (1 - protection);
          if (Math.random() < chance) {
            p.skills[meta.key] -= 1;
            p.skillLastUsed[meta.key] = curGames - Math.max(2, Math.floor(threshold / 2));
            decayed.push(meta.label);
          }
        }
      });

      if (decayed.length) {
        NSB.core.addNews(state, '⚠️', 'Falta de treino: perdeste -1 em ' + decayed.join(', ') + '. Contrata um Preparador Físico para evitar decaimento!');
      }
      return decayed;
    },

    isSkillRusty: function (state, skillKey) {
      var p = state.player;
      var trainer = NSB.core.getActiveTrainer(state);
      if (trainer && trainer.decayProtection >= 1.0) return false;
      var threshold = 6;
      if (NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state)) {
        var rules = NSB.core.getScheduleRules ? NSB.core.getScheduleRules(state) : null;
        threshold = (rules && rules.domesticLegs >= 2) ? 10 : 7;
      }
      var last = (p.skillLastUsed && p.skillLastUsed[skillKey]) || 0;
      return (p.careerStats.games - last) >= (threshold - 1);
    },

    completeDrill: function (state, skillKey, quality, starsEarned) {
      var meta = SKILL_META.find(function (m) { return m.key === skillKey; });
      if (!meta) return { ok: false, msg: 'Habilidade inválida.' };

      var p = state.player;
      var energyCost = this.getTrainingEnergyCost(state);
      if (p.energy < energyCost + 5) {
        return { ok: false, msg: 'Energia insuficiente (' + (energyCost + 5) + '% necessário)! Recupera energia primeiro.' };
      }

      p.energy = NSB.core.clamp(p.energy - energyCost, 5, 100);
      p.trainedThisRound = true;

      var trainer = NSB.core.getActiveTrainer(state);
      var xpMult = trainer ? trainer.xpMult : 1.0;
      // Intense training adds slight load unless a Trainer manages your workload
      var trainLoad = trainer ? (trainer.tier >= 2 ? 0 : 2) : 5;
      p.fatigueLoad = NSB.core.clamp((p.fatigueLoad || 0) + trainLoad, 0, 100);

      var baseXp = quality === 'perfect' ? 105 : (quality === 'good' ? 68 : 34);
      var xpGain = Math.round(baseXp * xpMult);
      var levels = this.addSkillXp(state, skillKey, xpGain);
      p.relations.coach = NSB.core.clamp(p.relations.coach + (quality === 'perfect' ? 3 : 1), 0, 100);

      var starTxt = typeof starsEarned === 'number' ? ' (' + starsEarned + '/3★)' : '';
      return {
        ok: true,
        quality: quality,
        xpGain: xpGain,
        levels: levels,
        msg: quality === 'perfect'
          ? '🔥 Treino Perfeito' + starTxt + ' em ' + meta.label + '! (+' + xpGain + ' XP' + (levels ? ', +' + levels + ' Nível!' : '') + ')'
          : (quality === 'good'
            ? '✅ Bom treino' + starTxt + ' em ' + meta.label + ' (+' + xpGain + ' XP' + (levels ? ', +' + levels + ' Nível!' : '') + ')'
            : '👍 Sessão concluída' + starTxt + ' em ' + meta.label + ' (+' + xpGain + ' XP)')
      };
    }
  };
})(window.NSB);
