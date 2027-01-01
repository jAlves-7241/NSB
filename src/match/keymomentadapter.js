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
      var isMixedType = (type === 'read_react');
      var sit = context.situation || null;
      var sitParams = (sit && sit.params) || {};
      var isDrivingType = (type === 'drive' || type === 'pick_and_roll' || type === 'triple_threat' || sitParams.useDrivingEngine === true);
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

      var sitActs = (sitParams.customLayout && sitParams.customLayout.actions) || sitParams.allowedActions || null;
      function isSitActAllowed(k) {
        return !sitActs || typeof sitActs[k] !== 'boolean' ? true : sitActs[k];
      }
      var isEuroGestureMode = (type === 'fastbreak' && fbVariant === '1v1_euro' && isSitActAllowed('crossover'));
      var dunkUnlocked = Boolean(isSitActAllowed('dunk') && NSB.match.dunkHelper && NSB.match.dunkHelper.isUnlocked(skills));
      var drivingHasSwipe = isDrivingType && (isSitActAllowed('drive') || isSitActAllowed('crossover'));
      var hasGestureHintPad = (type === 'defense' || isDrivingType || type === 'fastbreak' || (type === 'open_layup' && dunkUnlocked));

      var padIcon = (type === 'defense' || drivingHasSwipe || isEuroGestureMode)
        ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M9 8l-4 4 4 4M15 8l4 4-4 4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="9" r="3"/><path d="M12 12v8M8 16l4 4 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

      var drivingHintParts = [];
      if (isSitActAllowed('crossover')) {
        drivingHintParts.push(type === 'pick_and_roll' ? '⬅➡ BLOQUEIO' : '⬅➡ CROSSOVER');
      }
      if (isSitActAllowed('drive')) {
        drivingHintParts.push(type === 'pick_and_roll' ? '⬆ SPLIT' : '⬆ PENETRAR');
      }
      if (isSitActAllowed('shoot') && isSitActAllowed('pass')) {
        drivingHintParts.push('↓ LANÇAR/PASSAR');
      } else if (isSitActAllowed('shoot')) {
        drivingHintParts.push('↓ LANÇAR');
      } else if (isSitActAllowed('pass')) {
        drivingHintParts.push('↓ PASSAR');
      }
      var drivingPadHint = drivingHintParts.join(' · ') || '↓ ARRASTA PARA JOGAR';

      var defTapActs = [];
      if (isSitActAllowed('steal')) defTapActs.push('ROUBAR');
      if (isSitActAllowed('block')) defTapActs.push('ABAFAR');
      var defPadHint = 'ARRASTA: MOVER' + (defTapActs.length ? (' · TOCA: ' + defTapActs.join(' / ')) : '');

      var fbPadHint = dunkUnlocked
        ? '↓ ARRASTA: FINALIZAR · 🔥 TAP PERTO DO ARO: AFUNDAR'
        : ((isSitActAllowed('shoot') && isSitActAllowed('pass'))
          ? '↓ ARRASTA: LANÇAR / PASSAR'
          : (isSitActAllowed('pass') ? '↓ ARRASTA PARA PASSAR' : '↓ ARRASTA PARA FINALIZAR'));

      var padSubHint = type === 'defense'
        ? '<span id="km-thumb-hint" class="km-thumb-hint">' + defPadHint + '</span>'
        : (isDrivingType
          ? '<span id="km-thumb-hint" class="km-thumb-hint">' + drivingPadHint + '</span>'
          : (isEuroGestureMode
            ? '<span id="km-thumb-hint" class="km-thumb-hint">⬅➡ SWIPE: EURO-STEP' + (isSitActAllowed('shoot') ? ' · ↓ ARRASTA: PULL-UP' : (isSitActAllowed('pass') ? ' · ↓ ARRASTA: PASSAR' : '')) + '</span>'
            : (hasGestureHintPad
              ? '<span id="km-thumb-hint" class="km-thumb-hint">' + fbPadHint + '</span>'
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
        '</div>';

      var canvas = containerEl.querySelector('#km-canvas');
      var ctx = R.setupCanvas(canvas);
      var thumbPad = containerEl.querySelector('#km-thumb-pad');
      var thumbHintEl = containerEl.querySelector('#km-thumb-hint');
      var overlayEl = containerEl.querySelector('.km-overlay');
      var courtTheme = (R.buildCourtTheme && typeof R.buildCourtTheme === 'function') ? R.buildCourtTheme(context) : null;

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
      var finishTimer = null;
      var destroyed = false;
      var finished = false;
      var lastTs = null;
      var particles = [];
      var bannerText = '';
      var bannerColor = '#FACC15';
      var spin = { x: 0, y: (type === 'shoot3' || type === 'open_3') ? 0.32 : 0.06 };

      var shakeTime = 0;
      var shakeDur = 0.001;
      var shakeAmp = 0;

      function triggerShake(amp, dur) {
        var nextAmp = Math.max(1, Math.min(7, Number(amp) || 1));
        var nextDur = Math.max(0.06, Math.min(0.35, Number(dur) || 0.06));
        if (shakeTime > 0) {
          shakeAmp = Math.max(shakeAmp, nextAmp);
          shakeDur = Math.max(shakeDur, nextDur);
          shakeTime = Math.max(shakeTime, nextDur);
        } else {
          shakeAmp = nextAmp;
          shakeDur = nextDur;
          shakeTime = nextDur;
        }
      }

      var scCfg = (context.shotClock && typeof context.shotClock === 'object' && context.shotClock.duration > 0) ? context.shotClock : null;
      var scRemaining = scCfg ? Number(scCfg.duration) : null;
      var scIsBuzzer = Boolean(scCfg && scCfg.isBuzzerBeater);
      var scLabel = (scCfg && scCfg.label) ? String(scCfg.label) : (scIsBuzzer ? 'BUZZER' : '24s');
      var scExpired = false;
      var scLastTickInt = scRemaining !== null ? Math.ceil(scRemaining) : null;
      var ballReleased = false;

      function finishMoment(result, banner, bColor) {
        if (finished || destroyed) return;
        if (overlayEl && overlayEl.classList) overlayEl.classList.remove('km-shotclock-urgent');
        if (scCfg && scIsBuzzer && ballReleased && result && result.success && (scExpired || scRemaining <= 1.2)) {
          result.buzzerBeater = true;
          if (typeof result.ratingDelta === 'number') result.ratingDelta += 0.35;
          banner = '🚨 BUZZER BEATER!!';
          bColor = '#FACC15';
          triggerShake(5.5, 0.26);
          if (R.spawnBurst && typeof R.spawnBurst === 'function') {
            R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#FACC15', 30);
          }
        }
        finished = true;
        bannerText = banner || (result.success ? 'SUCESSO!' : 'FALHADO!');
        bannerColor = bColor || (result.quality === 'perfect' ? '#FACC15' : (result.success ? '#16A34A' : '#DC2626'));

        if (NSB.core.audio) {
          if (result.success) NSB.core.audio.cheer();
          else NSB.core.audio.miss();
        }

        finishTimer = setTimeout(function () {
          finishTimer = null;
          if (destroyed) return;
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
        courtTheme: courtTheme,
        hotHand: Boolean(context.hotHand),
        competition: context.competition || 'league',
        homeColor: context.homeColor || '#F2541B',
        awayColor: context.awayColor || '#1E5EFF',
        homeShort: context.homeShort || '',
        awayShort: context.awayShort || '',
        playerPosition: context.playerPosition || 'SF',
        clutch: Boolean(context.clutch),
        fromSteal: Boolean(context.fromSteal),
        difficulty: context.difficulty || 2,
        teamFoulsMy: context.teamFoulsMy || 0,
        inBonus: Boolean(context.inBonus),
        situationParams: sitParams,
        customLayout: sitParams.customLayout || null,
        allowedActions: (sitParams.customLayout && sitParams.customLayout.actions) || sitParams.allowedActions || null,
        isActionAllowed: function (actionKey) {
          var acts = (sitParams.customLayout && sitParams.customLayout.actions) || sitParams.allowedActions;
          if (!acts || typeof acts[actionKey] !== 'boolean') return true;
          return acts[actionKey];
        },
        situationLabel: badgeLabel,
        shotClock: scCfg,
        markBallReleased: function () { ballReleased = true; },
        markPassReleased: function () { if (scIsBuzzer) ballReleased = false; },
        getShotClockRemaining: function () { return scRemaining; },
        isShotClockExpired: function () { return scExpired; },
        triggerShake: triggerShake,
        actionBtn: null,
        stealBtn: null,
        getSpin: function () { return spin; },
        isFinished: function () { return finished; },
        setStatus: function () {},
        finish: finishMoment
      };

      var modeHandler;
      if (isDrivingType) {
        modeHandler = NSB.match.modes.driving(env);
      } else if (isShotType) {
        modeHandler = NSB.match.modes.shooting(env);
      } else if (isMixedType) {
        modeHandler = NSB.match.modes.mixedAttack(env);
      } else if (type === 'fastbreak') {
        modeHandler = NSB.match.modes.fastbreak(env);
      } else if (type === 'pass') {
        modeHandler = NSB.match.modes.passing(env);
      } else {
        modeHandler = NSB.match.modes.defense(env);
      }

      function drawShotClock(ts) {
        if (!scCfg || scRemaining === null) return;
        var x = R.W - 62;
        var y = 31;
        var w = 52;
        var h = 22;
        var urgent = scExpired || scRemaining <= 2.5;
        ctx.save();
        ctx.fillStyle = '#0F1722';
        ctx.fillRect(x, y, w, h);
        var pulse = urgent ? (0.55 + 0.45 * Math.abs(Math.sin((ts || 0) / 130))) : 1;
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = urgent ? '#EF4444' : '#F59E0B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var displaySec = scExpired ? 0 : Math.max(0, scRemaining);
        ctx.fillStyle = urgent ? '#EF4444' : '#F8FAFC';
        ctx.font = '700 12px "SF Mono", ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText(displaySec.toFixed(1), x + w / 2, y + 8.5);
        ctx.fillStyle = urgent ? '#FCA5A5' : '#F59E0B';
        ctx.font = '700 6px system-ui, -apple-system, sans-serif';
        ctx.fillText(scLabel, x + w / 2, y + 17.5);
        ctx.restore();
      }

      function loop(ts) {
        if (destroyed) return;
        if (!lastTs) lastTs = ts;
        var dt = Math.min(0.04, (ts - lastTs) / 1000);
        lastTs = ts;

        if (scCfg && !finished && !scExpired) {
          scRemaining = Math.max(0, scRemaining - dt);
          if (overlayEl && overlayEl.classList) {
            overlayEl.classList.toggle('km-shotclock-urgent', scRemaining <= 2.5 && !ballReleased);
          }
          if (!ballReleased) {
            var tickInt = Math.ceil(scRemaining);
            if (tickInt < scLastTickInt && tickInt >= 1 && tickInt <= 3) {
              if (NSB.core.audio && NSB.core.audio.clockTick) NSB.core.audio.clockTick();
              scLastTickInt = tickInt;
            }
          }
          if (scRemaining <= 0) {
            scExpired = true;
            if (NSB.core.audio && NSB.core.audio.buzzer) NSB.core.audio.buzzer();
            triggerShake(4.2, 0.22);
            if (!ballReleased) {
              finishMoment(
                {
                  success: false,
                  quality: 'miss',
                  points: 0,
                  made2: 0,
                  made3: 0,
                  assist: 0,
                  steal: 0,
                  block: 0,
                  rebound: 0,
                  drive: 0,
                  turnover: !scIsBuzzer,
                  shotClockViolation: !scIsBuzzer,
                  buzzerExpired: scIsBuzzer,
                  ratingDelta: scIsBuzzer ? -0.22 : -0.45,
                  commentary: scIsBuzzer
                    ? '🚨 SOOU A BUZINA! Não lançaste a tempo do fim do período!'
                    : '⏱️ VIOLAÇÃO DOS 24 SEGUNDOS! O relógio expirou antes do lançamento!'
                },
                scIsBuzzer ? '🚨 SOOU A BUZINA!' : '⏱️ 24s ESGOTADOS!',
                '#EF4444'
              );
            }
          }
        }

        R.updateParticles(particles, dt);
        modeHandler.update(dt);

        shakeTime = Math.max(0, shakeTime - dt);
        var shaking = shakeTime > 0;
        if (shaking) {
          var damp = shakeDur > 0 ? (shakeTime / shakeDur) : 0;
          var mag = shakeAmp * Math.max(0.15, damp);
          var sx = (Math.random() * 2 - 1) * mag;
          var sy = (Math.random() * 2 - 1) * mag;
          ctx.save();
          ctx.translate(sx, sy);
        }
        modeHandler.draw();
        R.drawParticles(ctx, particles);
        if (shaking) ctx.restore();

        drawShotClock(ts);
        if (bannerText) R.drawBanner(ctx, bannerText, bannerColor);

        rafId = requestAnimationFrame(loop);
      }

      function cleanup() {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (finishTimer) {
          clearTimeout(finishTimer);
          finishTimer = null;
        }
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
