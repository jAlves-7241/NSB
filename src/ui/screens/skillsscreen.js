(function (NSB) {
  'use strict';

  var activeDrillHandle = null;

  function stopDrill() {
    if (activeDrillHandle && activeDrillHandle.destroy) {
      activeDrillHandle.destroy();
    }
    activeDrillHandle = null;
  }

  NSB.ui.screens.skills = {
    cleanup: stopDrill,

    isDrillActive: function () {
      return Boolean(activeDrillHandle);
    },

    render: function (container, state) {
      stopDrill();
      var p = state.player;
      var eff = NSB.core.getEffectiveSkills(state);
      var stars = NSB.core.getStarRating(state);
      var profile = NSB.core.getDynamicProfile(state);
      var trainer = NSB.core.getActiveTrainer(state);
      var trainCost = NSB.systems.training.getTrainingEnergyCost(state);
      var canTrain = !state.season.finished && p.energy >= trainCost + 5;
      var trainBadgeTxt = state.season.finished
        ? 'ÉPOCA FIN.'
        : (canTrain ? ('-' + trainCost + '⚡ / DRILL') : ('PRECISA ' + (trainCost + 5) + '⚡'));
      var dunkStatus = NSB.match.dunkHelper ? NSB.match.dunkHelper.getUnlockStatus(eff) : null;
      var dunkChipHtml = dunkStatus
        ? (dunkStatus.posterUnlocked
          ? '<div style="margin-top:8px;padding:6px 8px;background:rgba(239,68,68,0.18);border:1.5px solid var(--gold);font-size:11px;font-weight:800;color:var(--gold);">💥 AFUNDANÇO + POSTER DUNK (ELITE) DESBLOQUEADOS! Toca rápido perto do aro para afundar sozinho ou por cima da ajuda!</div>'
          : (dunkStatus.unlocked
            ? '<div style="margin-top:8px;padding:6px 8px;background:rgba(242,100,25,0.16);border:1.5px solid var(--gold);font-size:11px;font-weight:800;color:var(--gold);">🔥 AFUNDANÇO (1-TOQUE) DESBLOQUEADO! · 🔒 Poster Dunk: VEL ' + dunkStatus.speed + '/88 + DRIB ' + dunkStatus.dribbling + '/85 + 2PT ' + dunkStatus.shooting2 + '/85</div>'
            : '<div style="margin-top:8px;padding:6px 8px;background:rgba(148,163,184,0.08);border:1px dashed #475569;font-size:10.5px;font-weight:700;color:var(--text-light-muted);">🔒 AFUNDANÇO (1-TOQUE): VEL ' + dunkStatus.speed + '/80 + (DRIB ' + dunkStatus.dribbling + '/75 ou 2PT ' + dunkStatus.shooting2 + '/75) · Poster Elite: 88/85/85</div>'))
        : '';

      var html =
        '<div class="section-header">' +
          '<h2 class="section-title">Treino & Evolução</h2>' +
          '<span class="section-tag">★ ' + stars.toFixed(1) + ' · ' + profile.archetype.label + '</span>' +
        '</div>' +

        '<div class="card-dark">' +
          '<div class="flex-between">' +
            '<div>' +
              '<div style="font-family:var(--font-display);font-weight:900;font-size:17px;letter-spacing:0.4px;text-transform:uppercase;color:var(--gold);">' +
                'Estilo Dinâmico · ' + profile.archetype.label +
              '</div>' +
              '<div style="font-size:11.5px;color:var(--text-light-muted);margin-top:2px;">' + profile.archetype.desc + '</div>' +
            '</div>' +
            '<span class="pill ' + (canTrain ? 'pill-green' : 'pill-red') + '">' +
              trainBadgeTxt +
            '</span>' +
          '</div>' +
          '<div class="profile-chip-row">' +
            '<span class="profile-chip">3PT: ' + (profile.percentages.shoot3 + profile.percentages.open_3) + '%</span>' +
            '<span class="profile-chip">2PT: ' + (profile.percentages.shoot2 + profile.percentages.open_layup) + '%</span>' +
            '<span class="profile-chip">Passe/P&R: ' + (profile.percentages.pass + (profile.percentages.pick_and_roll || 0)) + '%</span>' +
            '<span class="profile-chip">1v1: ' + (profile.percentages.drive + profile.percentages.fastbreak) + '%</span>' +
            '<span class="profile-chip">Mistas: ' + ((profile.percentages.read_react || 0) + (profile.percentages.triple_threat || 0)) + '%</span>' +
            '<span class="profile-chip">Def: ' + profile.percentages.defense + '%</span>' +
            '<span class="profile-chip" style="border-color:var(--green);color:#86EFAC;">Fáceis: ' + profile.easyChancePct + '%</span>' +
          '</div>' +
          (trainer
            ? '<div style="font-size:11px;color:var(--gold);font-weight:700;margin-top:7px;">Preparador ' + trainer.name + ': +' + Math.round((trainer.xpMult - 1) * 100) + '% XP · Custo treino: ' + trainCost + '%⚡' + (trainer.trainEnergySave ? ' (-' + trainer.trainEnergySave + '%)' : '') + (trainer.decayProtection >= 1 ? ' · Sem Decaimento' : '') + '</div>'
            : '<div style="font-size:10.5px;color:var(--text-light-muted);margin-top:7px;">Treino ilimitado enquanto tiveres energia! Custo base: ' + trainCost + '%⚡ (Preparadores reduzem para 33%⚡).</div>') +
          dunkChipHtml +
        '</div>';

      html += '<div class="grid-2-responsive">';
      NSB.systems.training.SKILL_META.forEach(function (meta) {
        var baseVal = p.skills[meta.key];
        var totalVal = eff[meta.key];
        var gearBonus = totalVal - baseVal;
        var xp = p.skillXp[meta.key] || 0;
        var xpNeed = NSB.systems.training.xpNeededForLevel(baseVal);
        var xpPct = Math.min(100, Math.round((xp / xpNeed) * 100));
        var rusty = NSB.systems.training.isSkillRusty(state, meta.key);

        html +=
          '<div class="card" style="padding:10px 11px;">' +
            '<div class="flex-between" style="margin-bottom:6px;">' +
              '<div style="min-width:0;">' +
                '<div style="font-weight:800;font-size:13.5px;display:flex;align-items:center;gap:6px;">' +
                  '<span>' + meta.label + '</span>' +
                  (rusty ? '<span class="pill pill-red" style="font-size:10px;padding:1px 5px;">-1 ENFERRUJADO</span>' : '') +
                '</div>' +
                '<div style="font-size:10.5px;color:var(--text-muted);line-height:1.25;margin-top:2px;">' + meta.desc + '</div>' +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
                '<span style="font-family:var(--font-display);font-size:22px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;">' +
                  baseVal + (gearBonus > 0 ? '<span style="color:var(--cyan);font-size:16px;">+' + gearBonus + '</span>' : '') +
                '</span>' +
                '<button class="btn btn-primary btn-sm" data-train="' + meta.key + '"' + (!canTrain ? ' disabled' : '') + '>DRILL -' + trainCost + '⚡</button>' +
              '</div>' +
            '</div>' +
            '<div class="meter-track" style="height:8px;">' +
              '<div class="meter-fill" style="width:' + totalVal + '%;background:' + (rusty ? 'var(--red)' : 'var(--surface-ink)') + ';"></div>' +
              '<div class="meter-ticks"></div>' +
            '</div>' +
            '<div style="display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:var(--text-muted);margin-top:4px;">' +
              '<span>XP próximo nível</span>' +
              '<span>' + xp + '/' + xpNeed + ' XP (' + xpPct + '%)</span>' +
            '</div>' +
          '</div>';
      });
      html += '</div><div id="drill-zone"></div>';

      container.innerHTML = html;

      container.querySelectorAll('[data-train]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var liveState = NSB.core.store.getState() || state;
          var key = btn.getAttribute('data-train');
          var curCost = NSB.systems.training.getTrainingEnergyCost(liveState);
          if (liveState.player.energy < curCost + 5) {
            NSB.ui.router.toast('Energia baixa! Precisas de pelo menos ' + (curCost + 5) + '%⚡.', 'danger');
            return;
          }
          var liveEff = NSB.core.getEffectiveSkills(liveState);
          var zone = container.querySelector('#drill-zone');
          stopDrill();
          activeDrillHandle = NSB.match.keyMomentAdapter.mountTrainingDrill(
            zone,
            key,
            liveEff[key],
            function (drillRes) {
              activeDrillHandle = null;
              var res;
              NSB.core.store.update(function (st) {
                res = NSB.systems.training.completeDrill(st, key, drillRes.quality, drillRes.hits);
              });
              if (res) {
                NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
              }
            }
          );
          if (zone && zone.scrollIntoView) zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      });
    }
  };
})(window.NSB);
