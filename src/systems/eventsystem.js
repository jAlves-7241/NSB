(function (NSB) {
  'use strict';

  var providers = [];

  function findProvider(id) {
    for (var i = 0; i < providers.length; i++) {
      if (providers[i].id === id) return providers[i];
    }
    return null;
  }

  function recordEventHistory(state, eventId) {
    if (!eventId) return;
    if (!Array.isArray(state.eventHistory)) state.eventHistory = [];
    state.eventHistory.unshift(eventId);
    if (state.eventHistory.length > 12) {
      state.eventHistory = state.eventHistory.slice(0, 12);
    }
  }

  function applyGenericEffects(state, eff) {
    var p = state.player;
    var deltas = [];
    if (!eff) return deltas;

    if (eff.cash) {
      var prevCash = p.cash;
      p.cash = Math.max(0, p.cash + eff.cash);
      var diffCash = p.cash - prevCash;
      if (diffCash !== 0) deltas.push({ label: (diffCash > 0 ? '+€' : '-€') + Math.abs(diffCash), good: diffCash > 0 });
    }
    if (eff.energy) {
      p.energy = NSB.core.clamp(p.energy + eff.energy, 5, 100);
      deltas.push({ label: (eff.energy > 0 ? '+' : '') + eff.energy + '⚡', good: eff.energy > 0 });
    }
    if (eff.coach) {
      p.relations.coach = NSB.core.clamp(p.relations.coach + eff.coach, 0, 100);
      deltas.push({ label: (eff.coach > 0 ? '+' : '') + eff.coach + ' Treinador', good: eff.coach > 0 });
    }
    if (eff.team) {
      p.relations.team = NSB.core.clamp(p.relations.team + eff.team, 0, 100);
      deltas.push({ label: (eff.team > 0 ? '+' : '') + eff.team + ' Equipa', good: eff.team > 0 });
    }
    if (eff.fans) {
      p.relations.fans = NSB.core.clamp(p.relations.fans + eff.fans, 0, 100);
      deltas.push({ label: (eff.fans > 0 ? '+' : '') + eff.fans + ' Adeptos', good: eff.fans > 0 });
    }
    if (eff.personal) {
      p.relations.personal = NSB.core.clamp(p.relations.personal + eff.personal, 0, 100);
      deltas.push({ label: (eff.personal > 0 ? '+' : '') + eff.personal + ' Pessoal', good: eff.personal > 0 });
    }
    if (eff.skillBoost && eff.skillBoost.key && eff.skillBoost.amount) {
      var sk = eff.skillBoost.key;
      if (typeof p.skills[sk] === 'number') {
        p.skills[sk] = NSB.core.clamp(p.skills[sk] + eff.skillBoost.amount, 1, 99);
        deltas.push({ label: '+' + eff.skillBoost.amount + ' ' + sk.toUpperCase(), good: true });
      }
    }
    return deltas;
  }

  function pickWeightedOutcome(outcomes) {
    if (!outcomes || !outcomes.length) return null;
    var total = 0;
    for (var i = 0; i < outcomes.length; i++) {
      total += (typeof outcomes[i].weight === 'number' ? outcomes[i].weight : 1);
    }
    var roll = Math.random() * total;
    var acc = 0;
    for (var j = 0; j < outcomes.length; j++) {
      acc += (typeof outcomes[j].weight === 'number' ? outcomes[j].weight : 1);
      if (roll <= acc) return outcomes[j];
    }
    return outcomes[outcomes.length - 1];
  }

  NSB.systems.event = {
    applyGenericEffects: applyGenericEffects,
    pickWeightedOutcome: pickWeightedOutcome,

    /**
     * Register a modular dilemma/event provider.
     * Any future system (romance, rivals, social media, business) plugs in here cleanly.
     */
    registerProvider: function (provider) {
      if (!provider || !provider.id) return;
      var idx = -1;
      for (var i = 0; i < providers.length; i++) {
        if (providers[i].id === provider.id) { idx = i; break; }
      }
      if (idx !== -1) providers[idx] = provider;
      else providers.push(provider);
    },

    getProviders: function () {
      return providers.slice();
    },

    runPostMatchHooks: function (state, summary) {
      for (var i = 0; i < providers.length; i++) {
        var prov = providers[i];
        var enabled = typeof prov.isEnabled === 'function' ? prov.isEnabled(state) : true;
        if (enabled && typeof prov.onPostMatch === 'function') {
          prov.onPostMatch(state, summary);
        }
      }
    },

    /**
     * Queues a post-match dilemma across all enabled providers.
     * Supports forcedProviderId (for testing) and priority events (e.g. scheduled consequences).
     */
    maybeQueueDilemma: function (state, forcedProviderId) {
      var activeProviders = providers.filter(function (prov) {
        if (forcedProviderId && prov.id !== forcedProviderId) return false;
        return typeof prov.isEnabled === 'function' ? prov.isEnabled(state) : true;
      });

      if (!activeProviders.length) {
        state.pendingEvent = null;
        return null;
      }

      // 1. Check priority / scheduled consequence events first (e.g. blackmail from an ex!)
      if (!forcedProviderId) {
        for (var pIdx = 0; pIdx < activeProviders.length; pIdx++) {
          var prioProv = activeProviders[pIdx];
          if (typeof prioProv.hasPriorityEvent === 'function' && prioProv.hasPriorityEvent(state)) {
            var prioEv = prioProv.pickEvent(state, { priorityOnly: true });
            if (prioEv) {
              state.pendingEvent = {
                type: 'dynamic',
                providerId: prioProv.id,
                event: prioEv
              };
              recordEventHistory(state, prioEv.id);
              return state.pendingEvent;
            }
          }
        }
      }

      // 2. Normal post-match roll (~70% chance when extra modules exist, ~65% core only)
      var triggerChance = activeProviders.length > 1 ? 0.72 : 0.65;
      if (!forcedProviderId && Math.random() > triggerChance) {
        state.pendingEvent = null;
        return null;
      }

      // 3. Weighted pick among enabled providers
      var weighted = [];
      var totalWeight = 0;
      for (var i = 0; i < activeProviders.length; i++) {
        var prov = activeProviders[i];
        var w = typeof prov.weight === 'function' ? prov.weight(state) : (prov.weight || 10);
        if (w > 0) {
          weighted.push({ prov: prov, w: w });
          totalWeight += w;
        }
      }

      if (totalWeight <= 0) {
        state.pendingEvent = null;
        return null;
      }

      var r = Math.random() * totalWeight;
      var cursor = 0;
      var chosen = weighted[weighted.length - 1].prov;
      for (var j = 0; j < weighted.length; j++) {
        cursor += weighted[j].w;
        if (r <= cursor) {
          chosen = weighted[j].prov;
          break;
        }
      }

      var ev = chosen.pickEvent(state, { forced: Boolean(forcedProviderId) });
      // Fallback to core if a secondary provider had no eligible event this round
      if (!ev && !forcedProviderId && chosen.id !== 'core') {
        var coreProv = findProvider('core');
        if (coreProv) {
          chosen = coreProv;
          ev = coreProv.pickEvent(state, {});
        }
      }

      if (!ev) {
        state.pendingEvent = null;
        return null;
      }

      state.pendingEvent = {
        type: 'dynamic',
        providerId: chosen.id,
        event: ev
      };
      recordEventHistory(state, ev.id);
      return state.pendingEvent;
    },

    getPendingDilemma: function (state) {
      if (!state || !state.pendingEvent) return null;

      // Backward compatibility with legacy saves ({ type: 'dilemma', dilemmaId })
      if (state.pendingEvent.type === 'dilemma' && state.pendingEvent.dilemmaId) {
        return NSB.data.DILEMMAS.find(function (d) { return d.id === state.pendingEvent.dilemmaId; }) || null;
      }

      if (state.pendingEvent.type === 'dynamic' && state.pendingEvent.event) {
        var prov = findProvider(state.pendingEvent.providerId);
        // If module was disabled after event was queued, drop gracefully
        if (prov && typeof prov.isEnabled === 'function' && !prov.isEnabled(state)) {
          return null;
        }
        if (prov && typeof prov.hydrateEvent === 'function') {
          return prov.hydrateEvent(state, state.pendingEvent.event);
        }
        return state.pendingEvent.event;
      }

      return null;
    },

    resolveDilemma: function (state, choiceIndex) {
      if (!state || !state.pendingEvent) return null;
      var dilemma = this.getPendingDilemma(state);
      if (!dilemma) {
        state.pendingEvent = null;
        return null;
      }

      var provId = state.pendingEvent.providerId || 'core';
      var prov = findProvider(provId);

      // Allow module provider to handle complex/stateful choices directly
      if (prov && typeof prov.resolveEvent === 'function') {
        var customOutcome = prov.resolveEvent(state, state.pendingEvent.event || dilemma, choiceIndex);
        if (customOutcome) {
          if (!customOutcome.newsAdded) {
            NSB.core.addNews(
              state,
              customOutcome.newsIcon || customOutcome.emoji || dilemma.emoji,
              customOutcome.newsText || (dilemma.title + ': ' + customOutcome.text)
            );
          }
          state.pendingEvent = null;
          return customOutcome;
        }
      }

      // Default generic resolver (supports deterministic effects & probabilistic outcomes[])
      var choice = dilemma.choices && dilemma.choices[choiceIndex];
      if (!choice) return null;

      var p = state.player;
      var eff = choice.effects || {};
      var outcomeText = choice.resultText || '';
      var newsIcon = dilemma.emoji;
      var newsText = null;
      var deltas = [];

      if (choice.outcomes && choice.outcomes.length) {
        var picked = pickWeightedOutcome(choice.outcomes);
        if (picked) {
          eff = picked.effects || {};
          outcomeText = picked.text || outcomeText;
          if (picked.newsIcon) newsIcon = picked.newsIcon;
          if (picked.newsText) newsText = picked.newsText;
        }
      }

      deltas = applyGenericEffects(state, eff);

      if (eff.gambleFreeThrow) {
        var shootSkill = NSB.core.getEffectiveSkills(state).shooting2;
        var winChance = Math.min(0.85, 0.35 + shootSkill / 140);
        if (Math.random() < winChance) {
          p.cash += eff.gambleFreeThrow;
          p.relations.team = NSB.core.clamp(p.relations.team + 5, 0, 100);
          deltas.push({ label: '+€' + eff.gambleFreeThrow, good: true });
          deltas.push({ label: '+5 Equipa', good: true });
          outcomeText = 'Mão quente! Acertaste 8 em 10 e ganhaste €' + eff.gambleFreeThrow + ' ao colega!';
        } else {
          var lost = Math.min(p.cash, eff.gambleFreeThrow);
          p.cash -= lost;
          deltas.push({ label: '-€' + lost, good: false });
          outcomeText = 'A bola bateu duas vezes no aro... Perdeste €' + lost + ' na aposta!';
        }
      }

      NSB.core.addNews(state, newsIcon, newsText || (dilemma.title + ': ' + outcomeText));
      state.pendingEvent = null;
      return {
        title: dilemma.title,
        emoji: newsIcon,
        text: outcomeText,
        deltas: deltas
      };
    }
  };

  // Register built-in Core Basketball Dilemmas provider
  NSB.systems.event.registerProvider({
    id: 'core',
    name: 'Dilemas Clássicos NSS',
    weight: 55,
    isEnabled: function () { return true; },
    pickEvent: function (state) {
      var recent = (state && state.eventHistory) || [];
      var list = NSB.data.DILEMMAS || [];
      var fresh = list.filter(function (d) { return recent.indexOf(d.id) === -1; });
      var pool = fresh.length ? fresh : list;
      if (!pool.length) return null;
      return pool[Math.floor(Math.random() * pool.length)];
    }
  });

  if (NSB.systems.league && typeof NSB.systems.league.ensureEuroOverlapDilemmaHook === 'function') {
    NSB.systems.league.ensureEuroOverlapDilemmaHook();
  }
})(window.NSB);
