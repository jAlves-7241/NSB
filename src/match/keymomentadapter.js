(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * PLUGGABLE KEY MOMENT ADAPTER ORCHESTRATOR (physics-2d-v1)
   * Full-bleed Mobile Court + Ergonomic Lower Thumb Drag Pad (zero resize!)
   * =========================================================================
   */

  var BADGE_MAP = {
    shoot3: 'TRIPLO 3PT',
    open_3: 'TRIPLO LIVRE!',
    shoot2: 'LANÇAMENTO 2PT',
    open_layup: 'BANDEJA LIVRE!',
    fastbreak: 'CONTRA-ATAQUE!',
    read_react: 'LÊ O ATAQUE',
    triple_threat: 'AMEAÇA TRIPLA',
    pick_and_roll: 'PICK & ROLL',
    freethrow: 'LANCE LIVRE',
    pass: 'PASSE DECISIVO',
    drive: 'PENETRAÇÃO 1v1',
    defense: 'DEFESA'
  };

  NSB.match.keyMomentAdapter = {
    mode: 'physics-2d-v1',

    mount: function (containerEl, context, onComplete) {
      var R = NSB.match.renderer;
      var type = context.type || 'shoot2';
      var skills = context.playerSkills || { shooting2: 30, shooting3: 30, passing: 30, dribbling: 30, defense: 30, speed: 30 };
      var energy = typeof context.energy === 'number' ? context.energy : 80;
      var oppRating = context.opponentRating || 58;
      var isShotType = (type === 'shoot3' || type === 'open_3' || type === 'shoot2' || type === 'open_layup' || type === 'freethrow');
      var isMixedType = (type === 'read_react' || type === 'triple_threat' || type === 'pick_and_roll');
      var sit = context.situation || null;
      var sitParams = (sit && sit.params) || {};
      var fbVariant = sitParams.fbVariant || (sitParams.hasTrailer ? '2v1' : (context.fromSteal ? '1v0' : '2v1'));
      var defVariant = sitParams.defVariant || '1v1_duel';
      var diffMeta = context.difficultyMeta || null;
      var badgeLabel = sit ? sit.label : ((type === 'fastbreak' && context.fromSteal) ? 'CONTRA-ATAQUE 1v0' : (BADGE_MAP[type] || 'JOGADA CHAVE'));
      var diffBadgeHtml = diffMeta
        ? '<span class="km-diff-pill" style="border-color:' + diffMeta.color + ';color:' + diffMeta.color + ';">' + diffMeta.stars + ' ' + diffMeta.label + '</span>'
        : '';

      var scoreHtml = '';
      if (context.homeShort && context.awayShort) {
        scoreHtml =
          '<div class="km-mini-score">' +
            '<span class="km-ms-team" style="background:' + (context.homeColor || '#F2541B') + ';">' + context.homeShort + ' ' + context.homeScore + '</span>' +
            '<span class="km-ms-team" style="background:' + (context.awayColor || '#1E5EFF') + ';">' + context.awayScore + ' ' + context.awayShort + '</span>' +
          '</div>';
      }

      var actionHtml = '';
      if (type === 'triple_threat' || type === 'pick_and_roll') {
        actionHtml =
          '<div class="km-action-bar">' +
            '<button id="km-def-action-btn" class="btn btn-cyan btn-block">' +
              (type === 'pick_and_roll' ? '⚡ ATACAR O BLOQUEIO' : '⚡ DRIBLAR 1v1') +
            '</button>' +
          '</div>';
      }

      var isEuroGestureMode = (type === 'fastbreak' && fbVariant === '1v1_euro');
      var dunkUnlocked = Boolean(NSB.match.dunkHelper && NSB.match.dunkHelper.isUnlocked(skills));
      var hasGestureHintPad = (type === 'defense' || type === 'drive' || type === 'fastbreak' || (type === 'open_layup' && dunkUnlocked));

      var padIcon = (type === 'defense' || type === 'drive' || isEuroGestureMode)
        ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M9 8l-4 4 4 4M15 8l4 4-4 4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="9" r="3"/><path d="M12 12v8M8 16l4 4 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

      var padSubHint = type === 'defense'
        ? '<span id="km-thumb-hint" class="km-thumb-hint">ARRASTA: MOVER · TOCA: ROUBAR / ABAFAR</span>'
        : (type === 'drive'
          ? '<span id="km-thumb-hint" class="km-thumb-hint">⬅➡ CROSSOVER · ⬆ PENETRAR · ↓ PULL-UP</span>'
          : (isEuroGestureMode
            ? '<span id="km-thumb-hint" class="km-thumb-hint">⬅➡ SWIPE: EURO-STEP · ↓ ARRASTA: PULL-UP</span>'
            : (hasGestureHintPad
              ? '<span id="km-thumb-hint" class="km-thumb-hint">' + (dunkUnlocked ? '↓ ARRASTA: FINALIZAR · 🔥 TAP PERTO DO ARO: AFUNDAR' : '↓ ARRASTA PARA FINALIZAR') + '</span>'
              : '')));

      var qTag = context.quarter > 4 ? ('OT' + (context.quarter - 4)) : ('Q' + context.quarter);

      containerEl.innerHTML =
        '<div class="km-overlay' + (context.clutch ? ' km-clutch' : '') + '">' +
          '<div class="km-header">' +
            '<div class="km-header-left">' +
              '<span class="km-badge' + (context.clutch ? ' clutch' : '') + '">' + badgeLabel + '</span>' +
              diffBadgeHtml +
              scoreHtml +
            '</div>' +
            '<span class="km-adapter-tag">' + qTag + ' · ' + context.clock + (context.clutch ? ' · 🔥 CLUTCH' : '') + '</span>' +
          '</div>' +
          '<div class="km-stage-area">' +
            '<div class="court-frame physics-canvas-wrap km-court-fit">' +
              '<canvas id="km-canvas" class="physics-canvas" width="' + R.W + '" height="' + R.H + '"></canvas>' +
            '</div>' +
          '</div>' +
          '<div id="km-thumb-pad" class="km-thumb-pad' + (hasGestureHintPad ? ' km-def-pad' : '') + '" aria-label="Zona de controlo tátil">' +
            '<div class="km-thumb-ring">' + padIcon + '</div>' +
            padSubHint +
          '</div>' +
          actionHtml +
        '</div>';

      var canvas = containerEl.querySelector('#km-canvas');
      var ctx = R.setupCanvas(canvas);
      var thumbPad = containerEl.querySelector('#km-thumb-pad');
      var thumbHintEl = containerEl.querySelector('#km-thumb-hint');

      // Safe setPointerCapture wrapper so synthetic forwarded events from thumbPad never throw
      var origCapture = canvas.setPointerCapture;
      canvas.setPointerCapture = function (id) {
        try {
          if (origCapture) origCapture.call(canvas, id);
        } catch (_) {}
      };

      // Ergonomic Mobile Lower Thumb Control Pad:
      // For offense modes, forward drag/slide seamlessly to the court canvas.
      // For defense mode, defenseMode.js binds native multi-touch gestures directly on thumbPad & canvas!
      if (thumbPad && type !== 'defense') {
        var padActiveId = null;

        function forwardToCanvas(evType, e) {
          var cx = e.clientX;
          var cy = e.clientY;
          try {
            var syn = new PointerEvent(evType, {
              clientX: cx,
              clientY: cy,
              pointerId: e.pointerId,
              pointerType: e.pointerType || 'touch',
              bubbles: false
            });
            canvas.dispatchEvent(syn);
          } catch (_) {}
        }

        thumbPad.addEventListener('pointerdown', function (e) {
          if (finished || destroyed) return;
          e.preventDefault();
          padActiveId = e.pointerId;
          thumbPad.classList.add('active');
          try { thumbPad.setPointerCapture && thumbPad.setPointerCapture(e.pointerId); } catch (_) {}
          forwardToCanvas('pointerdown', e);
        });

        thumbPad.addEventListener('pointermove', function (e) {
          if (padActiveId === null || e.pointerId !== padActiveId) return;
          e.preventDefault();
          forwardToCanvas('pointermove', e);
        });

        function endPad(evType, e) {
          if (padActiveId === null || e.pointerId !== padActiveId) return;
          padActiveId = null;
          thumbPad.classList.remove('active');
          forwardToCanvas(evType, e);
        }

        thumbPad.addEventListener('pointerup', function (e) { endPad('pointerup', e); });
        thumbPad.addEventListener('pointercancel', function (e) { endPad('pointercancel', e); });
      }

      var rafId = null;
      var destroyed = false;
      var finished = false;
      var lastTs = null;
      var particles = [];
      var bannerText = '';
      var bannerColor = '#FACC15';
      var spin = { x: 0, y: (type === 'shoot3' || type === 'open_3') ? 0.32 : 0.06 };

      function finishMoment(result, banner, bColor) {
        if (finished || destroyed) return;
        finished = true;
        bannerText = banner || (result.success ? 'SUCESSO!' : 'FALHADO!');
        bannerColor = bColor || (result.quality === 'perfect' ? '#FACC15' : (result.success ? '#16A34A' : '#DC2626'));

        if (NSB.core.audio) {
          if (result.success) NSB.core.audio.cheer();
          else NSB.core.audio.miss();
        }

        setTimeout(function () {
          cleanup();
          onComplete(result);
        }, result.triggersFastbreak ? 900 : 1150);
      }

      var lastPadCue = '';
      var lastPadText = '';
      function setPadCue(cue, text) {
        if (!thumbPad) return;
        var nextCue = cue || 'idle';
        if (nextCue !== lastPadCue) {
          thumbPad.classList.remove('cue-steal', 'cue-contest', 'cue-stumble');
          if (nextCue === 'steal') thumbPad.classList.add('cue-steal');
          else if (nextCue === 'contest') thumbPad.classList.add('cue-contest');
          else if (nextCue === 'stumble') thumbPad.classList.add('cue-stumble');
          lastPadCue = nextCue;
        }
        if (thumbHintEl && typeof text === 'string' && text !== lastPadText) {
          thumbHintEl.textContent = text;
          lastPadText = text;
        }
      }

      var env = {
        type: type,
        canvas: canvas,
        ctx: ctx,
        thumbPad: thumbPad,
        setPadCue: setPadCue,
        skills: skills,
        energy: energy,
        oppRating: oppRating,
        energyFactor: 0.62 + (energy / 100) * 0.45,
        audio: NSB.core.audio,
        particles: particles,
        clutch: Boolean(context.clutch),
        fromSteal: Boolean(context.fromSteal),
        difficulty: context.difficulty || 2,
        teamFoulsMy: context.teamFoulsMy || 0,
        inBonus: Boolean(context.inBonus),
        situationParams: sitParams,
        situationLabel: badgeLabel,
        actionBtn: containerEl.querySelector('#km-def-action-btn'),
        stealBtn: null,
        getSpin: function () { return spin; },
        isFinished: function () { return finished; },
        setStatus: function () {},
        finish: finishMoment
      };

      var modeHandler;
      if (isShotType) {
        modeHandler = NSB.match.modes.shooting(env);
      } else if (isMixedType) {
        modeHandler = NSB.match.modes.mixedAttack(env);
      } else if (type === 'fastbreak') {
        modeHandler = NSB.match.modes.fastbreak(env);
      } else if (type === 'pass') {
        modeHandler = NSB.match.modes.passing(env);
      } else if (type === 'drive') {
        modeHandler = NSB.match.modes.driving(env);
      } else {
        modeHandler = NSB.match.modes.defense(env);
      }

      function loop(ts) {
        if (destroyed) return;
        if (!lastTs) lastTs = ts;
        var dt = Math.min(0.04, (ts - lastTs) / 1000);
        lastTs = ts;

        R.updateParticles(particles, dt);
        modeHandler.update(dt);
        modeHandler.draw();
        R.drawParticles(ctx, particles);
        if (bannerText) R.drawBanner(ctx, bannerText, bannerColor);

        rafId = requestAnimationFrame(loop);
      }

      function cleanup() {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (thumbPad) thumbPad.classList.remove('active', 'cue-steal', 'cue-contest', 'cue-stumble');
        if (modeHandler && typeof modeHandler.destroy === 'function') {
          modeHandler.destroy();
        }
      }

      rafId = requestAnimationFrame(loop);
      return { destroy: cleanup };
    },

    mountTrainingDrill: function (containerEl, skillKey, skillVal, onFinish) {
      return NSB.match.trainingDrill.mount(containerEl, skillKey, skillVal, onFinish);
    }
  };
})(window.NSB);
