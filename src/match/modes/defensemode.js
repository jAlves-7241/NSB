(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * =========================================================================
   * MOBILE-FIRST GESTURE-ONLY DEFENSE ENGINE (3 Authentic Basketball Modes!)
   * =========================================================================
   * ZERO external buttons — pure 1-thumb or 2-thumb touch gestures:
   *   - DRAG (relative trackpad on thumbPad or court) -> Move defender
   *     (strictly governed by 'speed' stat + lateral inertia + energy!)
   *   - QUICK TAP (<13px, <=240ms) OR 2nd-finger instant tap (or Mouse Click / Space)
   *     -> Smart Semi-Automatic Action (Steal/Intercept vs Block/Contest!)
   *
   * Harsher, Authentic Basketball Punishments:
   *   - Biting on a Pump Fake under/near the rim -> Immediate SHOOTING FOUL
   *     (2 FTs or AND-ONE +3 PTS for opponent + guaranteed personal foul!)
   *   - Biting on a Pump Fake on the perimeter -> Heavy stumble + blow-by / open 3PT
   *   - Reckless Reach-in Steal (tap outside window when close) -> Immediate
   *     REACH-IN FOUL or heavy stumble + attacker blow-by acceleration!
   *
   * 3 Modes:
   *   1. '1v1_duel'     : On-ball Read & React (Crossovers, Pump Fakes, Step-Backs)
   *   2. 'passing_lane' : Read PG's eyes & cutters to intercept pass (-> 1v0) or close out
   *   3. 'help_rim'     : Rotate to protect rim vs Drive & Kick corner 3PT!
   */
  NSB.match.modes.defense = function (env) {
    var R = NSB.match.renderer;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var defSkill = typeof env.skills.defense === 'number' ? env.skills.defense : 30;
    var speedSkill = typeof env.skills.speed === 'number'
      ? env.skills.speed
      : (typeof env.skills.physical === 'number' ? env.skills.physical : 30);
    var pxPerM = R.PX_PER_METER || 21.0;

    var sp = env.situationParams || {};
    var defMode = sp.defVariant || '1v1_duel';
    var atkSpdMult = sp.attackerSpeedMult || 1.0;
    var exposeMult = sp.exposeMult || 1.0;

    if (defMode === 'passing_lane') {
      return createPassingLaneDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
    }
    if (defMode === 'help_rim') {
      return createHelpRimDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
    }
    return create1v1DuelDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult, exposeMult);
  };

  function is3PointSpot(R, x, y) {
    return R.dist(x, y, R.HOOP_X, R.HOOP_Y) > 142;
  }

  function rollOppFreeThrows(oppRating, count) {
    var model = NSB.match.model;
    if (model && typeof model.rollFreeThrows === 'function' && typeof model.computeFreeThrowProb === 'function') {
      return model.rollFreeThrows(count, model.computeFreeThrowProb(oppRating)).points;
    }
    var rating = (typeof oppRating === 'number' && isFinite(oppRating)) ? oppRating : 65;
    var ftProb = Math.max(0.60, Math.min(0.88, 0.745 + (rating - 65) * 0.0025));
    var pts = 0;
    for (var i = 0; i < count; i++) {
      if (Math.random() < ftProb) pts += 1;
    }
    return pts; // No floor: 0/2 misses are possible, matching NSB.match.model
  }

  // =========================================================================
  // SHARED HELPER: Native Multi-Touch Gesture Controls (Zero External Buttons!)
  //   - Drag on thumbPad or canvas -> relative movement (zero teleportation)
  //   - Quick Tap (<13px & <=240ms) -> Smart Semi-Auto Action
  //   - 2nd-finger Tap while dragging -> Instant Smart Action (0ms latency!)
  //   - Desktop Mouse Hover moves on canvas; Click or Space -> Smart Action
  // =========================================================================
  function bindDefenseGestures(env, R, canvas, me, onSmartAction) {
    var thumbPad = env.thumbPad || null;
    var movePtr = null;
    var cleanups = [];

    function clampLeadTarget(tx, ty) {
      var cx = R.clamp(tx, 26, R.W - 26);
      var cy = R.clamp(ty, R.HOOP_Y + 12, R.HALFCOURT_Y - 18);
      // Cap lead distance ahead of defender so reversing thumb direction responds instantly
      // while still strictly obeying speed-limited movement & inertia!
      var dx = cx - me.x;
      var dy = cy - me.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 48) {
        cx = me.x + (dx / dist) * 48;
        cy = me.y + (dy / dist) * 48;
      }
      me.targetX = R.clamp(cx, 26, R.W - 26);
      me.targetY = R.clamp(cy, R.HOOP_Y + 12, R.HALFCOURT_Y - 18);
    }

    function attachSurface(el, isPad) {
      if (!el) return;

      function onDown(e) {
        if (env.isFinished()) return;
        e.preventDefault();

        // Multi-touch bonus: 2nd finger tapping while 1st thumb is dragging fires action instantly!
        if (movePtr !== null && movePtr.id !== e.pointerId) {
          me.tapPulse = 0.28;
          onSmartAction();
          return;
        }

        movePtr = {
          id: e.pointerId,
          el: el,
          isPad: isPad,
          pointerType: e.pointerType || 'touch',
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          startTime: performance.now(),
          movedDist: 0,
          isDragging: false
        };

        if (isPad && thumbPad) thumbPad.classList.add('active');
        try { el.setPointerCapture && el.setPointerCapture(e.pointerId); } catch (_) {}
      }

      function onMove(e) {
        if (env.isFinished()) return;

        // Desktop mouse hover directly over the court smoothly guides defender
        if (!isPad && e.pointerType === 'mouse' && (!movePtr || movePtr.id !== e.pointerId)) {
          var hpt = R.getCanvasPos(canvas, e);
          me.targetX = R.clamp(hpt.x, 26, R.W - 26);
          me.targetY = R.clamp(hpt.y, R.HOOP_Y + 12, R.HALFCOURT_Y - 18);
          return;
        }

        if (!movePtr || movePtr.id !== e.pointerId) return;
        e.preventDefault();

        var dx = e.clientX - movePtr.lastX;
        var dy = e.clientY - movePtr.lastY;
        var stepDist = Math.hypot(dx, dy);
        movePtr.movedDist += stepDist;
        movePtr.lastX = e.clientX;
        movePtr.lastY = e.clientY;

        if (!movePtr.isDragging && movePtr.movedDist >= 10) {
          movePtr.isDragging = true;
          if (me.targetX === null || me.targetY === null) {
            me.targetX = me.x;
            me.targetY = me.y;
          }
        }

        if (movePtr.isDragging) {
          var rect = canvas.getBoundingClientRect();
          var scaleX = R.W / Math.max(1, rect.width);
          var scaleY = R.H / Math.max(1, rect.height);
          // Comfortable relative trackpad sensitivity on phone thumb-pad (zero teleportation!)
          var sens = isPad ? 1.42 : 1.12;
          var baseX = me.targetX !== null ? me.targetX : me.x;
          var baseY = me.targetY !== null ? me.targetY : me.y;
          clampLeadTarget(baseX + dx * scaleX * sens, baseY + dy * scaleY * sens);
        }
      }

      function onEnd(e, isCancel) {
        if (!movePtr || movePtr.id !== e.pointerId) return;
        var dur = performance.now() - movePtr.startTime;
        var wasTap = !isCancel && !movePtr.isDragging && movePtr.movedDist < 13 && dur <= 240;
        var wasDragging = movePtr.isDragging;
        var wasPad = movePtr.isPad;
        movePtr = null;

        if (wasPad && thumbPad) thumbPad.classList.remove('active');

        if (wasTap && !env.isFinished()) {
          me.tapPulse = 0.28;
          onSmartAction();
        } else if (wasDragging) {
          // Brief gentle momentum coast when lifting thumb (helps 1-thumb lift-and-tap!)
          me.targetX = R.clamp(me.x + me.vx * 0.08, 26, R.W - 26);
          me.targetY = R.clamp(me.y + me.vy * 0.08, R.HOOP_Y + 12, R.HALFCOURT_Y - 18);
        }
      }

      function onUp(e) { onEnd(e, false); }
      function onCancel(e) { onEnd(e, true); }

      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onCancel);

      cleanups.push(function () {
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onCancel);
      });
    }

    attachSurface(canvas, false);
    attachSurface(thumbPad, true);

    function onDefKey(e) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        if (!env.isFinished()) {
          me.tapPulse = 0.28;
          onSmartAction();
        }
      }
    }
    window.addEventListener('keydown', onDefKey);
    cleanups.push(function () { window.removeEventListener('keydown', onDefKey); });

    return function cleanup() {
      if (thumbPad) thumbPad.classList.remove('active', 'cue-steal', 'cue-contest', 'cue-stumble');
      cleanups.forEach(function (fn) { fn(); });
    };
  }

  // =========================================================================
  // SPEED-LIMITED DEFENDER PHYSICS (Speed Stat + Lateral Inertia + Energy!)
  // =========================================================================
  function moveDefender(me, speedSkill, defSkill, energyFactor, dt, R) {
    var stumbled = me.stumbleTimer > 0;
    // Max speed strictly limited by Speed (80%) + Defense footwork (20%) + Energy
    var maxSpd = (102 + speedSkill * 1.16 + defSkill * 0.24) * energyFactor * (stumbled ? 0.16 : 1.0);
    // Lateral acceleration / inertia: slow players feel genuinely heavier changing direction!
    var accel = (410 + speedSkill * 5.6 + defSkill * 1.6) * energyFactor * (stumbled ? 0.35 : 1.0);

    var desVx = 0;
    var desVy = 0;
    if (me.targetX !== null && me.targetY !== null) {
      var mdx = me.targetX - me.x;
      var mdy = me.targetY - me.y;
      var md = Math.hypot(mdx, mdy);
      if (md > 2.5) {
        var arriveScale = md < 14 ? (md / 14) : 1.0;
        var spd = maxSpd * arriveScale;
        desVx = (mdx / md) * spd;
        desVy = (mdy / md) * spd;
      }
    }

    var dvx = desVx - me.vx;
    var dvy = desVy - me.vy;
    var dv = Math.hypot(dvx, dvy);
    var maxDelta = accel * dt;
    if (dv > maxDelta && dv > 0.001) {
      me.vx += (dvx / dv) * maxDelta;
      me.vy += (dvy / dv) * maxDelta;
    } else {
      me.vx = desVx;
      me.vy = desVy;
    }

    var curSpd = Math.hypot(me.vx, me.vy);
    if (curSpd > maxSpd) {
      me.vx = (me.vx / curSpd) * maxSpd;
      me.vy = (me.vy / curSpd) * maxSpd;
    }

    me.x = R.clamp(me.x + me.vx * dt, 26, R.W - 26);
    me.y = R.clamp(me.y + me.vy * dt, R.HOOP_Y + 12, R.HALFCOURT_Y - 18);
  }

  function drawTapPulse(ctx, me) {
    if (me.tapPulse > 0) {
      var prog = 1 - (me.tapPulse / 0.28);
      ctx.save();
      ctx.strokeStyle = 'rgba(246, 174, 45, ' + (1 - prog) * 0.85 + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(me.x, me.y, 14 + prog * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // MODE 1: 1v1 READ & REACT DUEL (Gesture-Only, Speed-Limited, Harsh Fouls!)
  // =========================================================================
  function create1v1DuelDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult, exposeMult) {
    var startXOptions = [92, 170, 248];
    var startX = startXOptions[Math.floor(Math.random() * startXOptions.length)];

    var attacker = {
      x: startX,
      y: 252,
      targetX: 170,
      moveTimer: 0.45,
      dribblePhase: 0,
      jumpZ: 0,
      blowByBoost: 0,
      usedPumpFake: false
    };

    var me = {
      x: R.clamp(startX + (R.HOOP_X - startX) * 0.25, 44, R.W - 44),
      y: 204,
      vx: 0,
      vy: 0,
      targetX: null,
      targetY: null,
      stumbleTimer: 0,
      lungeFlash: 0,
      tapPulse: 0,
      jumpZ: 0,
      contestTimed: false
    };

    var shotClock = 6.2;
    var phase = 'dribble'; // 'dribble' | 'expose' | 'pump_fake' | 'stepback' | 'shooting' | 'ball_flight'
    var phaseTimer = 0.72 + Math.random() * 0.45;
    var exposeDuration = R.clamp((0.40 + (defSkill / 99) * 0.28 * env.energyFactor) * exposeMult, 0.34, 0.64);
    var shootWindup = 0.56;
    var feedbackText = '';
    var feedbackColor = '#DF2935';
    var feedbackTimer = 0;
    var shotBall = null;
    var netRipple = 0;
    var committedFoulFlag = false;
    var foulFlash = 0;

    function showFeedback(txt, col) {
      feedbackText = txt;
      feedbackColor = col || '#DF2935';
      feedbackTimer = 0.85;
    }

    function launchOpponentShot(quality, forcedAndOne) {
      var is3 = is3PointSpot(R, attacker.x, attacker.y);
      var skillEdge = (defSkill - env.oppRating) * 0.004;
      var missProb = forcedAndOne
        ? 0.0
        : (quality === 'great'
          ? R.clamp(0.84 + skillEdge, 0.70, 0.93)
          : (quality === 'light'
            ? R.clamp(0.42 + skillEdge, 0.28, 0.58)
            : R.clamp(0.14 + skillEdge * 0.5, 0.08, 0.24)));

      var willMiss = !forcedAndOne && Math.random() < missProb;
      phase = 'ball_flight';
      var t = 0.70;
      var tx = R.HOOP_X + (willMiss ? (Math.random() > 0.5 ? 22 : -22) : 0);
      var ty = R.HOOP_Y + (willMiss ? 9 : 0);
      shotBall = {
        x: attacker.x, y: attacker.y, z: 24,
        vx: (tx - attacker.x) / t,
        vy: (ty - attacker.y) / t,
        vz: ((R.RIM_Z - 24) + 0.5 * R.GRAVITY * t * t) / t,
        spin: 0,
        willMiss: willMiss,
        quality: quality,
        is3: is3,
        andOne: Boolean(forcedAndOne),
        t: 0
      };
      if (audio) audio.pass();
    }

    function onSmartAction() {
      if (env.isFinished() || phase === 'ball_flight' || me.stumbleTimer > 0) return;
      var d = R.dist(me.x, me.y, attacker.x, attacker.y);

      // 1. SMART STEAL WINDOW (Ball exposed during crossover!)
      if (phase === 'expose') {
        me.lungeFlash = 0.26;
        var stealReach = 44 + (defSkill / 99) * 16;
        if (d <= stealReach) {
          R.spawnBurst(env.particles, attacker.x, attacker.y, '#F6AE2D', 28);
          if (audio) audio.swish();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 0.95,
            triggersFastbreak: true,
            commentary: 'ROUBO CIRÚRGICO!! Leste o crossover no timing exato — SAÍDA 1v0!!'
          }, 'ROUBO → 1v0!!', '#F6AE2D');
          return;
        }
        // Reached from too far -> stumble + attacker blows by!
        me.stumbleTimer = 0.88;
        attacker.blowByBoost = 1.10;
        showFeedback('LONGE DEMAIS!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      // 2. SMART CONTEST / BLOCK WINDOW (Real shot!)
      if (phase === 'shooting') {
        me.jumpZ = 24;
        me.contestTimed = true;
        var blockReach = 38 + (defSkill / 99) * 12;
        var perfectTiming = phaseTimer >= 0.06 && phaseTimer <= 0.44;
        if (d <= blockReach && perfectTiming) {
          R.spawnBurst(env.particles, attacker.x, R.projectY(attacker.y, 26), '#F6AE2D', 28);
          if (audio) audio.block();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 1.05,
            triggersFastbreak: Math.random() < 0.45,
            commentary: 'ABAFÃO MONSTRUOSO!! Timing perfeito no salto — bola negada!'
          }, 'ABAFÃO!!', '#F6AE2D');
          return;
        }
        if (d <= 56) {
          showFeedback('BOA CONTESTAÇÃO!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        showFeedback('FORA DE ALCANCE!', '#F59E0B');
        return;
      }

      // 3. BIT ON A PUMP FAKE!! HARSH AUTHENTIC PUNISHMENT!
      if (phase === 'pump_fake') {
        me.jumpZ = 26;
        foulFlash = 0.45;
        var underRim = attacker.y <= 178 && d <= 54;

        if (underRim) {
          // Immediate referee whistle under/near the rim -> Shooting Foul or AND-ONE!
          if (audio) audio.whistle();
          R.spawnBurst(env.particles, attacker.x, attacker.y, '#EF4444', 20);
          var andOneProb = R.clamp(0.42 - (defSkill / 99) * 0.14, 0.24, 0.44);
          if (Math.random() < andOneProb) {
            // AND-ONE! Ball goes in despite the foul + bonus FT = +3 PTS!
            attacker.jumpZ = 16;
            showFeedback('FALTA! AND-ONE!!', '#EF4444');
            launchOpponentShot('open', true);
            return;
          }
          var ftPts = rollOppFreeThrows(env.oppRating, 2);
          env.finish({
            success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 0, rebound: 0, drive: 0,
            oppPoints: ftPts,
            ftaOpp: 2,
            ftmOpp: ftPts,
            committedFoul: true,
            foulGuaranteed: true,
            foulType: 'shooting_foul',
            ratingDelta: -0.68,
            commentary: 'CAÍSTE NA FINTA NO GARRAFÃO! Falta de lançamento — rival converte ' + ftPts + '/2 lances livres!'
          }, 'FALTA! (+' + ftPts + ' RIVAL)', '#DF2935');
          return;
        }

        // Perimeter pump fake -> massive stumble + attacker blows right past you!
        me.stumbleTimer = 1.08;
        attacker.blowByBoost = 1.45;
        committedFoulFlag = true;
        phase = 'dribble';
        phaseTimer = 0.72;
        attacker.targetX = R.clamp(attacker.x + (attacker.x > R.HOOP_X ? -56 : 56), 38, R.W - 38);
        showFeedback('CAÍSTE NA FINTA!!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      // 4. TAPPED OUTSIDE ANY WINDOW -> RECKLESS REACH-IN STEAL ATTEMPT!
      me.lungeFlash = 0.26;
      if (d <= 50) {
        var reachFoulProb = R.clamp(0.56 - (defSkill / 99) * 0.22, 0.30, 0.56);
        if (Math.random() < reachFoulProb) {
          foulFlash = 0.45;
          if (audio) audio.whistle();
          R.spawnBurst(env.particles, attacker.x, attacker.y, '#EF4444', 18);
          // FIBA bonus: 5th+ team foul (teamFoulsMy >= 4) -> 2 bonus FTs; otherwise sideout only
          var inBonus = Boolean(env.inBonus || (typeof env.teamFoulsMy === 'number' && env.teamFoulsMy >= 4));
          if (inBonus) {
            var reachPts = rollOppFreeThrows(env.oppRating, 2);
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, block: 0, rebound: 0, drive: 0,
              oppPoints: reachPts,
              ftaOpp: 2,
              ftmOpp: reachPts,
              bonusFT: true,
              committedFoul: true,
              foulGuaranteed: true,
              foulType: 'reach_in',
              ratingDelta: -0.62,
              commentary: 'FALTA DE ROUBO EM BÓNUS! Contacto ilegal no drible — o rival converte ' + reachPts + '/2 lances livres (+' + reachPts + ' PTS)!'
            }, 'FALTA DE ROUBO! (+' + reachPts + ' LIVRES)', '#DF2935');
          } else {
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, block: 0, rebound: 0, drive: 0,
              oppPoints: 0,
              ftaOpp: 0,
              ftmOpp: 0,
              bonusFT: false,
              committedFoul: true,
              foulGuaranteed: true,
              foulType: 'reach_in',
              ratingDelta: -0.62,
              commentary: 'FALTA DE ROUBO! Contacto ilegal — reposição lateral para o rival (fora do bónus).'
            }, 'FALTA DE ROUBO!', '#DF2935');
          }
          return;
        }
        // No whistle, but severe stumble + huge attacker blow-by advantage!
        me.stumbleTimer = 0.96;
        attacker.blowByBoost = 1.38;
        committedFoulFlag = true;
        showFeedback('ROUBO FALHADO!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      // Tapped far away from attacker -> awkward lunge / stumble!
      me.stumbleTimer = 0.72;
      attacker.blowByBoost = 0.95;
      showFeedback('FORA DE TEMPO!', '#DF2935');
      if (audio) audio.miss();
    }

    var cleanupControls = bindDefenseGestures(env, R, canvas, me, onSmartAction);

    return {
      update: function (dt) {
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (me.stumbleTimer > 0) me.stumbleTimer = Math.max(0, me.stumbleTimer - dt);
        if (me.lungeFlash > 0) me.lungeFlash = Math.max(0, me.lungeFlash - dt);
        if (me.tapPulse > 0) me.tapPulse = Math.max(0, me.tapPulse - dt);
        if (me.jumpZ > 0) me.jumpZ = Math.max(0, me.jumpZ - dt * 40);
        if (attacker.jumpZ > 0 && phase !== 'shooting') attacker.jumpZ = Math.max(0, attacker.jumpZ - dt * 36);
        if (attacker.blowByBoost > 0) attacker.blowByBoost = Math.max(0, attacker.blowByBoost - dt);

        if (env.isFinished()) return;

        // Tactical micro-slowmo during decision windows so 1-thumb mobile play feels responsive!
        var timeScale = phase === 'shooting' ? 0.62 : (phase === 'pump_fake' ? 0.68 : (phase === 'expose' ? 0.72 : 1.0));
        var effDt = dt * timeScale;

        // Update thumb-pad diegetic visual cue (Pump Fake ALSO pulses cyan as a bait!)
        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'expose') env.setPadCue('steal', '⚡ TOCA AGORA: ROUBAR!');
          else if (phase === 'shooting' || phase === 'pump_fake') env.setPadCue('contest', '🛡️ LÊ O CORPO · TOCA SE SALTAR!');
          else env.setPadCue('idle', 'ARRASTA: MOVER · TOCA: ROUBAR / ABAFAR');
        }

        // Defender moves with slightly higher responsiveness during micro-slowmo
        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.82 : 1.0), R);

        if (phase === 'ball_flight' && shotBall) {
          shotBall.t += dt;
          shotBall.x += shotBall.vx * dt;
          shotBall.y += shotBall.vy * dt;
          shotBall.vz -= R.GRAVITY * dt;
          shotBall.z = Math.max(0, shotBall.z + shotBall.vz * dt);
          shotBall.spin += dt * 10;

          if (shotBall.t >= 0.70) {
            if (shotBall.willMiss) {
              if (audio) audio.rimHit();
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#2EAD4B', 22);
              env.finish({
                success: true, quality: shotBall.quality === 'great' ? 'perfect' : 'good',
                points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0,
                ratingDelta: shotBall.quality === 'great' ? 0.82 : 0.62,
                commentary: shotBall.quality === 'great'
                  ? 'DEFESA DE FERRO! Contestaste no timing exato e ganhaste o ressalto!'
                  : 'Lançamento forçado falha no aro! Ressalto defensivo!'
              }, 'STOP + RESSALTO!', '#2EAD4B');
            } else {
              netRipple = 1.0;
              if (audio) audio.swish();
              if (shotBall.andOne) {
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, block: 0, rebound: 0, drive: 0,
                  oppPoints: 3,
                  ftaOpp: 1,
                  ftmOpp: 1,
                  committedFoul: true,
                  foulGuaranteed: true,
                  foulType: 'and_one',
                  ratingDelta: -0.82,
                  commentary: 'AND-ONE RIVAL!! Caíste na finta debaixo do cesto — cesto + falta (+3 PTS)!'
                }, 'AND-ONE! (+3 RIVAL)', '#DF2935');
              } else {
                var ptsScored = shotBall.is3 ? 3 : 2;
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, block: 0, rebound: 0, drive: 0,
                  oppPoints: ptsScored,
                  committedFoul: committedFoulFlag,
                  ratingDelta: shotBall.quality === 'great' ? -0.18 : (committedFoulFlag ? -0.58 : -0.44),
                  commentary: shotBall.quality === 'great'
                    ? 'Defesa bem contestada, mas o atacante meteu um cesto difícil (+' + ptsScored + ' PTS)!'
                    : (committedFoulFlag
                      ? 'O desequilíbrio abriu caminho — o atacante castigou (+' + ptsScored + ' PTS)!'
                      : 'Espaço a mais! Acompanha o ângulo e TOCA quando ele saltar (+' + ptsScored + ' PTS)!')
                }, shotBall.is3 ? 'TRIPLO RIVAL!' : 'CESTO RIVAL!', '#DF2935');
              }
            }
          }
          return;
        }

        shotClock = Math.max(0, shotClock - effDt);
        if (shotClock <= 0 && phase !== 'shooting') {
          phase = 'shooting';
          phaseTimer = shootWindup;
          attacker.jumpZ = 22;
          if (audio) audio.click();
          return;
        }

        attacker.dribblePhase += effDt * 13;
        var distNow = R.dist(me.x, me.y, attacker.x, attacker.y);
        var angHoop = Math.atan2(R.HOOP_Y - attacker.y, R.HOOP_X - attacker.x);
        var idealX = attacker.x + Math.cos(angHoop) * 32;
        var idealY = attacker.y + Math.sin(angHoop) * 32;
        var inFront = R.dist(me.x, me.y, idealX, idealY) < 35 && me.stumbleTimer <= 0;

        if (phase === 'dribble' || phase === 'expose') {
          attacker.moveTimer -= effDt;
          if (attacker.moveTimer <= 0) {
            attacker.moveTimer = 0.44 + Math.random() * 0.36;
            var shiftDir = (me.x >= attacker.x ? -1 : 1);
            if (Math.random() < 0.28) shiftDir = -shiftDir;
            attacker.targetX = R.clamp(attacker.x + shiftDir * (56 + Math.random() * 58), 38, R.W - 38);
          }

          var boost = attacker.blowByBoost > 0 ? 1.80 : 1.0;
          var atkSpdX = (94 + (env.oppRating - 50) * 1.22) * boost * atkSpdMult;
          var atkSpdY = (34 + (env.oppRating - 50) * 0.48) * boost * atkSpdMult;
          var dxA = attacker.targetX - attacker.x;
          if (Math.abs(dxA) > 3) {
            attacker.x += Math.sign(dxA) * Math.min(Math.abs(dxA), atkSpdX * effDt);
          }
          attacker.y -= atkSpdY * (inFront ? 0.42 : 1.28) * effDt;

          phaseTimer -= effDt;
          if (phase === 'dribble' && phaseTimer <= 0) {
            var roll = Math.random();
            if (distNow > 56 && attacker.y < 238 && roll < 0.54) {
              phase = 'stepback';
              phaseTimer = 0.34;
              attacker.targetX = R.clamp(attacker.x + (Math.random() > 0.5 ? 24 : -24), 40, R.W - 40);
            } else if (!attacker.usedPumpFake && distNow < 54 && attacker.y < 226 && roll < 0.44) {
              // Authentic PUMP FAKE — feet stay on the floor!
              attacker.usedPumpFake = true;
              phase = 'pump_fake';
              phaseTimer = 0.58;
              attacker.jumpZ = 1.5;
              if (audio) audio.click();
            } else {
              phase = 'expose';
              phaseTimer = exposeDuration;
              if (audio) audio.click();
            }
          } else if (phase === 'expose' && phaseTimer <= 0) {
            phase = 'dribble';
            phaseTimer = 0.55 + Math.random() * 0.42;
          }

          // Reached near the rim -> pump fake trap chance or rise up!
          if (attacker.y <= 134) {
            if (!attacker.usedPumpFake && distNow < 48 && Math.random() < 0.42) {
              attacker.usedPumpFake = true;
              phase = 'pump_fake';
              phaseTimer = 0.58;
              attacker.jumpZ = 1.5;
              if (audio) audio.click();
            } else {
              phase = 'shooting';
              phaseTimer = shootWindup;
              attacker.jumpZ = 22;
              if (audio) audio.click();
            }
          }
        } else if (phase === 'pump_fake') {
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            // Defender stayed disciplined! Attacker either shoots or resumes drive!
            if (attacker.y <= 140 || Math.random() < 0.54) {
              phase = 'shooting';
              phaseTimer = shootWindup;
              attacker.jumpZ = 22;
              if (audio) audio.click();
            } else {
              phase = 'dribble';
              phaseTimer = 0.55;
            }
          }
        } else if (phase === 'stepback') {
          attacker.y = R.clamp(attacker.y + 44 * effDt, 100, 260);
          attacker.x += (attacker.targetX - attacker.x) * 4 * effDt;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            phase = 'shooting';
            phaseTimer = shootWindup;
            attacker.jumpZ = 22;
            if (audio) audio.click();
          }
        } else if (phase === 'shooting') {
          // Smooth elevation rise during actual shot windup (clear visual difference vs pump fake!)
          var shootProg = 1 - (phaseTimer / shootWindup);
          attacker.jumpZ = 14 + Math.sin(Math.min(1, shootProg) * Math.PI * 0.85) * 14;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dFinal = R.dist(me.x, me.y, attacker.x, attacker.y);
            var q = (me.contestTimed && dFinal < 56)
              ? 'great'
              : (me.stumbleTimer <= 0 && dFinal < 40 ? 'light' : 'open');
            launchOpponentShot(q, false);
          }
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx);

        // Top-left: Shot Clock
        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 114, 20);
        ctx.strokeStyle = shotClock <= 1.8 ? '#EF4444' : '#38506B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 114, 20);
        ctx.fillStyle = shotClock <= 1.8 ? '#FCA5A5' : '#FFFFFF';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('⏱️ POSSE ' + shotClock.toFixed(1) + 's', 18, 18);

        // Top-right: Real FIBA Distance + Speed stat (NO spoiler on pump_fake!)
        var distM = (R.dist(me.x, me.y, attacker.x, attacker.y) / pxPerM).toFixed(1);
        var alertCol = '#1E293B';
        var alertTxt = 'DIST ' + distM + 'm · VEL ' + speedSkill;
        var alertTxtCol = '#E2E8F0';
        if (phase === 'expose') {
          alertCol = '#F6AE2D'; alertTxt = '⚡ BOLA EXPOSTA!'; alertTxtCol = '#0F1722';
        }
        ctx.fillStyle = alertCol;
        ctx.fillRect(R.W - 134, 8, 122, 20);
        ctx.strokeStyle = '#0F1722';
        ctx.strokeRect(R.W - 134, 8, 122, 20);
        ctx.fillStyle = alertTxtCol;
        ctx.textAlign = 'right';
        ctx.fillText(alertTxt, R.W - 17, 18);

        // Subtle sightline from attacker to hoop
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(attacker.x, attacker.y);
        ctx.lineTo(R.HOOP_X, R.HOOP_Y);
        ctx.stroke();
        ctx.restore();

        // Diegetic phase cues directly around the attacker (physical body read!)
        if (phase === 'expose' && !env.isFinished()) {
          ctx.strokeStyle = '#F6AE2D';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(attacker.x + 8, attacker.y - 2, 18, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'shooting' && !env.isFinished()) {
          // Crisp contracting cyan timing ring on REAL jump shot!
          var sProg = R.clamp(phaseTimer / shootWindup, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(attacker.x, R.projectY(attacker.y, attacker.jumpZ), 15 + sProg * 19, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'pump_fake' && !env.isFinished()) {
          // Subtle gather shimmer at chest height — feet planted, NO jump ring!
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(attacker.x, attacker.y, 17, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        drawTapPulse(ctx, me);

        var myCol = me.stumbleTimer > 0 ? '#64748B' : '#24A0ED';
        R.drawPlayerSprite(ctx, me.x, me.y, myCol, 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', Math.atan2(attacker.y - me.y, attacker.x - me.x), me.jumpZ);
        R.drawPlayerSprite(ctx, attacker.x, attacker.y, '#DF2935', 'ATK', 11.5, phase === 'expose' ? '#F6AE2D' : null, Math.atan2(R.HOOP_Y - attacker.y, R.HOOP_X - attacker.x), attacker.jumpZ);

        var ballObj;
        if (phase === 'ball_flight' && shotBall) {
          ballObj = shotBall;
        } else if (phase === 'shooting') {
          ballObj = { x: attacker.x + 4, y: attacker.y - 2, z: 26 + attacker.jumpZ, spin: attacker.dribblePhase };
        } else if (phase === 'pump_fake') {
          // Pump fake: ball raised only to chest while feet stay glued to the parquet!
          ballObj = { x: attacker.x + 6, y: attacker.y - 2, z: 17, spin: attacker.dribblePhase * 0.2 };
        } else {
          var bz = Math.abs(Math.sin(attacker.dribblePhase)) * 10 + 4;
          ballObj = { x: attacker.x + 11, y: attacker.y - 3, z: bz, spin: attacker.dribblePhase };
        }
        R.drawBasketAndBall(ctx, ballObj, netRipple, 0);

        if (foulFlash > 0) {
          ctx.fillStyle = 'rgba(239, 68, 68, ' + (foulFlash * 0.45) + ')';
          ctx.fillRect(0, 0, R.W, R.H);
        }

        if (feedbackTimer > 0 && feedbackText) {
          ctx.fillStyle = feedbackColor;
          ctx.fillRect(R.clamp(me.x - 58, 6, R.W - 122), Math.max(32, me.y - 36), 116, 16);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(feedbackText, R.clamp(me.x, 64, R.W - 64), Math.max(40, me.y - 28));
        } else if (!env.isFinished() && phase !== 'ball_flight') {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ MOVER · TOCA P/ ROUBAR OU ABAFAR (LÊ FINTAS!)', R.W / 2, R.H - 15);
        }
      },

      destroy: cleanupControls
    };
  }

  // =========================================================================
  // MODE 2: PASSING LANE INTERCEPTION (Gesture-Only, Speed-Limited!)
  // =========================================================================
  function createPassingLaneDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var pg = { x: 170, y: 248 };
    var allyDef = { x: 170, y: 214 };
    var cutters = [
      { id: 'L', label: 'A1', x: 56, y: 158, vx: 18 * atkSpdMult, vy: -16 * atkSpdMult, minX: 34, maxX: 118, minY: 96, maxY: 196, jumpZ: 0 },
      { id: 'R', label: 'A2', x: 284, y: 158, vx: -18 * atkSpdMult, vy: -16 * atkSpdMult, minX: 222, maxX: 306, minY: 96, maxY: 196, jumpZ: 0 }
    ];
    var me = {
      x: 170, y: 156, vx: 0, vy: 0,
      targetX: null, targetY: null,
      stumbleTimer: 0, lungeFlash: 0, tapPulse: 0, jumpZ: 0, contestTimed: false
    };

    var fakeIdx = Math.random() < 0.5 ? 0 : 1;
    var realIdx = Math.random() < 0.65 ? (1 - fakeIdx) : fakeIdx;
    var phase = 'fake_look'; // 'fake_look' -> 'telegraph' -> 'pass_flight' -> 'catch_shoot' -> 'shot_flight'
    var phaseTimer = 0.85 + Math.random() * 0.42;
    var passBall = { x: pg.x, y: pg.y, z: 16, vx: 0, vy: 0, spin: 0 };
    var shotBall = null;
    var netRipple = 0;
    var feedbackText = '';
    var feedbackColor = '#DF2935';
    var feedbackTimer = 0;

    function showFeedback(txt, col) {
      feedbackText = txt;
      feedbackColor = col || '#DF2935';
      feedbackTimer = 0.78;
    }

    function onSmartAction() {
      if (env.isFinished() || me.stumbleTimer > 0) return;

      // 1. SMART INTERCEPT during pass_flight!
      if (phase === 'pass_flight') {
        me.lungeFlash = 0.26;
        var reach = 32 + (defSkill / 99) * 16 * env.energyFactor;
        if (R.dist(me.x, me.y, passBall.x, passBall.y) <= reach) {
          R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 28);
          if (audio) audio.swish();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 1.0,
            triggersFastbreak: true,
            commentary: 'INTERCEÇÃO DE GÉNIO!! Saltaste na linha de passe — SAÍDA 1v0!!'
          }, 'INTERCEÇÃO → 1v0!!', '#F6AE2D');
          return;
        }
        me.stumbleTimer = 0.82;
        showFeedback('INTERCEÇÃO FALHADA!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      // 2. SMART CLOSEOUT / BLOCK during catch_shoot!
      if (phase === 'catch_shoot') {
        me.jumpZ = 24;
        var shooter = cutters[realIdx];
        var d = R.dist(me.x, me.y, shooter.x, shooter.y);
        me.contestTimed = true;
        if (d <= 38 + (defSkill / 99) * 8) {
          R.spawnBurst(env.particles, shooter.x, R.projectY(shooter.y, 24), '#F6AE2D', 26);
          if (audio) audio.block();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 0.95,
            triggersFastbreak: false,
            commentary: 'CLOSEOUT E ABAFÃO!! Recuperaste no último instante para negar o lançamento!'
          }, 'ABAFÃO NO CLOSEOUT!', '#F6AE2D');
          return;
        }
        if (d <= 56) {
          showFeedback('BOA RECUPERAÇÃO!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        me.stumbleTimer = 0.65;
        showFeedback('LONGE DEMAIS!', '#F59E0B');
        return;
      }

      // 3. Tapped too early (bit on PG's fake look / telegraph)!
      me.lungeFlash = 0.22;
      me.stumbleTimer = 0.85;
      showFeedback('CEDO DEMAIS!', '#DF2935');
      if (audio) audio.miss();
    }

    var cleanupControls = bindDefenseGestures(env, R, canvas, me, onSmartAction);

    return {
      update: function (dt) {
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (me.stumbleTimer > 0) me.stumbleTimer = Math.max(0, me.stumbleTimer - dt);
        if (me.lungeFlash > 0) me.lungeFlash = Math.max(0, me.lungeFlash - dt);
        if (me.tapPulse > 0) me.tapPulse = Math.max(0, me.tapPulse - dt);
        if (me.jumpZ > 0) me.jumpZ = Math.max(0, me.jumpZ - dt * 40);

        if (env.isFinished()) return;

        var timeScale = (phase === 'pass_flight' || phase === 'catch_shoot') ? 0.66 : 1.0;
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'pass_flight') env.setPadCue('steal', '⚡ TOCA AGORA: INTERCETAR!');
          else if (phase === 'catch_shoot') env.setPadCue('contest', '🛡️ TOCA AGORA: ABAFAR!');
          else env.setPadCue('idle', 'ARRASTA: POSICIONA · TOCA: INTERCETAR / ABAFAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R);

        if (phase === 'fake_look' || phase === 'telegraph') {
          cutters.forEach(function (c) {
            c.x += c.vx * effDt; c.y += c.vy * effDt;
            if (c.x < c.minX || c.x > c.maxX) c.vx = -c.vx;
            if (c.y < c.minY || c.y > c.maxY) c.vy = -c.vy;
          });
          phaseTimer -= effDt;
          if (phase === 'fake_look' && phaseTimer <= 0) {
            phase = 'telegraph';
            phaseTimer = 0.66;
            if (audio) audio.click();
          } else if (phase === 'telegraph' && phaseTimer <= 0) {
            phase = 'pass_flight';
            var tgt = cutters[realIdx];
            var dx = tgt.x - pg.x, dy = tgt.y - pg.y;
            var len = Math.max(1, Math.hypot(dx, dy));
            var spd = 192 + (env.oppRating - 55) * 1.3;
            passBall.x = pg.x; passBall.y = pg.y; passBall.z = 16;
            passBall.vx = (dx / len) * spd;
            passBall.vy = (dy / len) * spd;
            if (audio) audio.pass();
          }
        } else if (phase === 'pass_flight') {
          passBall.x += passBall.vx * effDt;
          passBall.y += passBall.vy * effDt;
          passBall.spin += effDt * 14;

          // Automatic deflection if you positioned smack in the pass trajectory!
          if (me.stumbleTimer <= 0 && R.dist(me.x, me.y, passBall.x, passBall.y) < 17) {
            R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 24);
            if (audio) audio.swish();
            env.finish({
              success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 0.95,
              triggersFastbreak: true,
              commentary: 'LINHA DE PASSE FECHADA!! Roubaste a bola em voo — SAÍDA 1v0!!'
            }, 'INTERCEÇÃO → 1v0!!', '#F6AE2D');
            return;
          }

          var tgtC = cutters[realIdx];
          if (R.dist(passBall.x, passBall.y, tgtC.x, tgtC.y) < 18) {
            phase = 'catch_shoot';
            phaseTimer = 0.64;
            tgtC.jumpZ = 20;
            if (audio) audio.click();
          }
        } else if (phase === 'catch_shoot') {
          var sh = cutters[realIdx];
          passBall.x = sh.x; passBall.y = sh.y; passBall.z = 22 + sh.jumpZ;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dClose = R.dist(me.x, me.y, sh.x, sh.y);
            var missP = (me.contestTimed && dClose < 56) ? 0.80 : (dClose < 40 ? 0.42 : 0.14);
            var willMiss = Math.random() < missP;
            var is3 = is3PointSpot(R, sh.x, sh.y);
            phase = 'shot_flight';
            var t = 0.70;
            var tx = R.HOOP_X + (willMiss ? 22 : 0);
            var ty = R.HOOP_Y + (willMiss ? 8 : 0);
            shotBall = {
              x: sh.x, y: sh.y, z: 26,
              vx: (tx - sh.x) / t, vy: (ty - sh.y) / t,
              vz: ((R.RIM_Z - 26) + 0.5 * R.GRAVITY * t * t) / t,
              spin: 0, willMiss: willMiss, is3: is3, t: 0
            };
          }
        } else if (phase === 'shot_flight' && shotBall) {
          shotBall.t += dt;
          shotBall.x += shotBall.vx * dt; shotBall.y += shotBall.vy * dt;
          shotBall.vz -= R.GRAVITY * dt; shotBall.z = Math.max(0, shotBall.z + shotBall.vz * dt);
          if (shotBall.t >= 0.70) {
            if (shotBall.willMiss) {
              if (audio) audio.rimHit();
              env.finish({
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.74,
                commentary: 'Recuperação a tempo! Contestaste o lançamento após o passe!'
              }, 'STOP NO CLOSEOUT!', '#2EAD4B');
            } else {
              netRipple = 1.0;
              if (audio) audio.swish();
              var ptsOpp = shotBall.is3 ? 3 : 2;
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 0, drive: 0,
                oppPoints: ptsOpp,
                ratingDelta: -0.45,
                commentary: 'O passe entrou limpo e o extremo castigou (+' + ptsOpp + ' PTS)!'
              }, shotBall.is3 ? 'TRIPLO RIVAL!' : 'CESTO RIVAL!', '#DF2935');
            }
          }
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx);

        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 132, 20);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 132, 20);
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('👁️ LINHA DE PASSE', 18, 18);

        var rTxt = phase === 'pass_flight' ? '⚡ TOCA: INTERCETA!' : (phase === 'catch_shoot' ? '🛡️ TOCA: ABAFA!' : 'VEL ' + speedSkill + ' · LÊ O BASE');
        ctx.fillStyle = phase === 'pass_flight' ? '#F6AE2D' : (phase === 'catch_shoot' ? '#0284C7' : 'rgba(15,23,34,0.88)');
        ctx.fillRect(R.W - 134, 8, 122, 20);
        ctx.strokeStyle = '#0F1722'; ctx.strokeRect(R.W - 134, 8, 122, 20);
        ctx.fillStyle = phase === 'pass_flight' ? '#0F1722' : '#FFFFFF';
        ctx.textAlign = 'right';
        ctx.fillText(rTxt, R.W - 17, 18);

        var lookTarget = phase === 'fake_look' ? cutters[fakeIdx] : cutters[realIdx];
        if (phase === 'fake_look' || phase === 'telegraph') {
          ctx.save();
          ctx.strokeStyle = phase === 'telegraph' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255,255,255,0.22)';
          ctx.lineWidth = phase === 'telegraph' ? 2.2 : 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(pg.x, pg.y);
          ctx.lineTo(lookTarget.x, lookTarget.y);
          ctx.stroke();
          ctx.restore();
        }

        if (phase === 'pass_flight') {
          ctx.strokeStyle = '#F6AE2D';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(passBall.x, R.projectY(passBall.y, passBall.z), 15, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'catch_shoot') {
          var cs = cutters[realIdx];
          var cProg = R.clamp(phaseTimer / 0.64, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(cs.x, R.projectY(cs.y, cs.jumpZ), 15 + cProg * 18, 0, Math.PI * 2);
          ctx.stroke();
        }

        drawTapPulse(ctx, me);

        R.drawPlayerSprite(ctx, allyDef.x, allyDef.y, '#1D4ED8', 'COL', 10);
        R.drawPlayerSprite(ctx, pg.x, pg.y, '#DF2935', 'PG', 11, null, Math.atan2(lookTarget.y - pg.y, lookTarget.x - pg.x));
        cutters.forEach(function (c, idx) {
          var ring = (phase === 'catch_shoot' && idx === realIdx) ? '#38BDF8' : null;
          R.drawPlayerSprite(ctx, c.x, c.y, '#DF2935', c.label, 11, ring, null, c.jumpZ);
        });
        R.drawPlayerSprite(ctx, me.x, me.y, me.stumbleTimer > 0 ? '#64748B' : '#24A0ED', 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', null, me.jumpZ);

        R.drawBasketAndBall(ctx, shotBall || passBall, netRipple, 0);

        if (feedbackTimer > 0 && feedbackText) {
          ctx.fillStyle = feedbackColor;
          ctx.fillRect(R.clamp(me.x - 58, 6, R.W - 122), Math.max(32, me.y - 34), 116, 16);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(feedbackText, R.clamp(me.x, 64, R.W - 64), Math.max(40, me.y - 26));
        } else if (!env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ FECHAR LINHA · TOCA P/ INTERCETAR OU ABAFAR!', R.W / 2, R.H - 15);
        }
      },

      destroy: cleanupControls
    };
  }

  // =========================================================================
  // MODE 3: HELP DEFENSE & RIM PROTECTION (Gesture-Only, Speed-Limited!)
  // =========================================================================
  function createHelpRimDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var cornerSide = Math.random() < 0.5 ? -1 : 1;
    var cornerX = cornerSide < 0 ? 34 : 306;
    var slasher = { x: 170 - cornerSide * 26, y: 244, jumpZ: 0 };
    var beatenAlly = { x: 170 - cornerSide * 46, y: 222 };
    var cornerShooter = { x: cornerX, y: 112, jumpZ: 0 };
    var me = {
      x: R.HOOP_X + cornerSide * 68,
      y: 128,
      vx: 0, vy: 0,
      targetX: null, targetY: null,
      stumbleTimer: 0, lungeFlash: 0, tapPulse: 0, jumpZ: 0, contestTimed: false
    };

    var phase = 'drive'; // 'drive' -> 'rim_gather' | 'kickout_flight' -> 'corner_shoot' -> 'shot_flight'
    var phaseTimer = 0;
    var decisionMade = false;
    var ball = { x: slasher.x, y: slasher.y, z: 12, vx: 0, vy: 0, vz: 0, spin: 0 };
    var shotBall = null;
    var netRipple = 0;
    var feedbackText = '';
    var feedbackColor = '#DF2935';
    var feedbackTimer = 0;
    var foulFlash = 0;
    var dribblePhase = 0;

    function showFeedback(txt, col) {
      feedbackText = txt;
      feedbackColor = col || '#DF2935';
      feedbackTimer = 0.78;
    }

    function startShot(fromObj, missProb, is3, forcedAndOne) {
      var willMiss = !forcedAndOne && Math.random() < missProb;
      phase = 'shot_flight';
      var t = 0.68;
      var tx = R.HOOP_X + (willMiss ? 20 : 0);
      var ty = R.HOOP_Y + (willMiss ? 8 : 0);
      shotBall = {
        x: fromObj.x, y: fromObj.y, z: 26,
        vx: (tx - fromObj.x) / t, vy: (ty - fromObj.y) / t,
        vz: ((R.RIM_Z - 26) + 0.5 * R.GRAVITY * t * t) / t,
        spin: 0, willMiss: willMiss, is3: Boolean(is3), andOne: Boolean(forcedAndOne), t: 0
      };
      if (audio) audio.pass();
    }

    function onSmartAction() {
      if (env.isFinished() || me.stumbleTimer > 0) return;

      // 1. SMART KICKOUT INTERCEPT during kickout_flight!
      if (phase === 'kickout_flight') {
        me.lungeFlash = 0.26;
        if (R.dist(me.x, me.y, ball.x, ball.y) <= 34 + (defSkill / 99) * 14) {
          R.spawnBurst(env.particles, ball.x, ball.y, '#F6AE2D', 26);
          if (audio) audio.swish();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 1.0,
            triggersFastbreak: true,
            commentary: 'LESTE O DRIVE & KICK!! Intercetaste o passe para o canto — CONTRA-ATAQUE!!'
          }, 'ROUBO NO KICKOUT!!', '#F6AE2D');
          return;
        }
        me.stumbleTimer = 0.80;
        showFeedback('PASSOU POR TI!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      // 2. SMART RIM BLOCK / CONTEST during rim_gather!
      if (phase === 'rim_gather') {
        me.jumpZ = 26;
        var dRim = R.dist(me.x, me.y, slasher.x, slasher.y);
        me.contestTimed = true;
        if (dRim <= 40 + (defSkill / 99) * 10) {
          R.spawnBurst(env.particles, slasher.x, R.projectY(slasher.y, 26), '#F6AE2D', 30);
          if (audio) audio.block();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 1.08,
            triggersFastbreak: Math.random() < 0.40,
            commentary: 'PROTEÇÃO DE ARO DE ELITE!! Ajuda perfeita e ABAFÃO no garrafão!!'
          }, 'ABAFÃO NA AJUDA!!', '#F6AE2D');
          return;
        }
        if (dRim <= 58) {
          showFeedback('AJUDA FORTE!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        me.stumbleTimer = 0.65;
        showFeedback('FORA DE ALCANCE!', '#F59E0B');
        return;
      }

      // 3. SMART CORNER CLOSEOUT BLOCK during corner_shoot!
      if (phase === 'corner_shoot') {
        me.jumpZ = 26;
        var dCor = R.dist(me.x, me.y, cornerShooter.x, cornerShooter.y);
        me.contestTimed = true;
        if (dCor <= 40 + (defSkill / 99) * 8) {
          R.spawnBurst(env.particles, cornerShooter.x, R.projectY(cornerShooter.y, 24), '#F6AE2D', 26);
          if (audio) audio.block();
          env.finish({
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 1.0,
            commentary: 'ROTAÇÃO PERFEITA!! Fechaste no canto e abafaste o triplo!'
          }, 'ABAFÃO NO CANTO!', '#F6AE2D');
          return;
        }
        if (dCor <= 58) {
          showFeedback('BOM CLOSEOUT!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        me.stumbleTimer = 0.65;
        showFeedback('TARDE NO CANTO!', '#F59E0B');
        return;
      }

      // 4. JUMPED / REACHED EARLY DURING DRIVE -> HARSH BLOCKING / SHOOTING FOUL RISK!
      me.jumpZ = 22;
      var dDrive = R.dist(me.x, me.y, slasher.x, slasher.y);
      if (dDrive <= 48 && Math.random() < R.clamp(0.55 - (defSkill / 99) * 0.18, 0.30, 0.55)) {
        foulFlash = 0.45;
        if (audio) audio.whistle();
        R.spawnBurst(env.particles, slasher.x, slasher.y, '#EF4444', 20);
        if (slasher.y <= 156 && Math.random() < 0.36) {
          slasher.jumpZ = 18;
          showFeedback('FALTA! AND-ONE!!', '#EF4444');
          startShot(slasher, 0, false, true);
          return;
        }
        var ftPts = rollOppFreeThrows(env.oppRating, 2);
        env.finish({
          success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
          steal: 0, block: 0, rebound: 0, drive: 0,
          oppPoints: ftPts,
          ftaOpp: 2,
          ftmOpp: ftPts,
          committedFoul: true,
          foulGuaranteed: true,
          foulType: 'shooting_foul',
          ratingDelta: -0.66,
          commentary: 'SALTASTE CEDO NO GARRAFÃO! Falta de bloqueio — rival converte ' + ftPts + '/2 lances livres!'
        }, 'FALTA NA AJUDA!', '#DF2935');
        return;
      }

      me.stumbleTimer = 0.82;
      showFeedback('SALTO CEDO!', '#DF2935');
      if (audio) audio.miss();
    }

    var cleanupControls = bindDefenseGestures(env, R, canvas, me, onSmartAction);

    return {
      update: function (dt) {
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (me.stumbleTimer > 0) me.stumbleTimer = Math.max(0, me.stumbleTimer - dt);
        if (me.lungeFlash > 0) me.lungeFlash = Math.max(0, me.lungeFlash - dt);
        if (me.tapPulse > 0) me.tapPulse = Math.max(0, me.tapPulse - dt);
        if (me.jumpZ > 0) me.jumpZ = Math.max(0, me.jumpZ - dt * 40);
        if (slasher.jumpZ > 0 && phase !== 'rim_gather') slasher.jumpZ = Math.max(0, slasher.jumpZ - dt * 36);
        if (cornerShooter.jumpZ > 0 && phase !== 'corner_shoot') cornerShooter.jumpZ = Math.max(0, cornerShooter.jumpZ - dt * 36);

        if (env.isFinished()) return;

        var timeScale = (phase === 'rim_gather' || phase === 'kickout_flight' || phase === 'corner_shoot') ? 0.64 : 1.0;
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'kickout_flight') env.setPadCue('steal', '⚡ TOCA AGORA: INTERCETAR!');
          else if (phase === 'rim_gather' || phase === 'corner_shoot') env.setPadCue('contest', '🛡️ TOCA AGORA: ABAFAR!');
          else env.setPadCue('idle', 'ARRASTA: AJUDA / CANTO · TOCA: ABAFAR / ROUBAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R);

        if (phase === 'drive') {
          dribblePhase += effDt * 15;
          var ang = Math.atan2((R.HOOP_Y + 26) - slasher.y, R.HOOP_X - slasher.x);
          var spd = (84 + (env.oppRating - 55) * 0.88) * atkSpdMult;
          slasher.x += Math.cos(ang) * spd * effDt;
          slasher.y += Math.sin(ang) * spd * effDt;
          ball.x = slasher.x + 10; ball.y = slasher.y - 3; ball.z = Math.abs(Math.sin(dribblePhase)) * 10 + 4;

          if (!decisionMade && slasher.y <= 156) {
            decisionMade = true;
            var helperInPaint = R.dist(me.x, me.y, R.HOOP_X, 118) < 58;
            if (helperInPaint && Math.random() < 0.60) {
              phase = 'kickout_flight';
              var kdx = cornerShooter.x - slasher.x, kdy = cornerShooter.y - slasher.y;
              var kLen = Math.max(1, Math.hypot(kdx, kdy));
              ball.x = slasher.x; ball.y = slasher.y; ball.z = 16;
              ball.vx = (kdx / kLen) * 200;
              ball.vy = (kdy / kLen) * 200;
              if (audio) audio.pass();
              return;
            }
          }

          if (slasher.y <= 114) {
            phase = 'rim_gather';
            phaseTimer = 0.58;
            slasher.jumpZ = 22;
            if (audio) audio.click();
          }
        } else if (phase === 'rim_gather') {
          ball.x = slasher.x; ball.y = slasher.y; ball.z = 24 + slasher.jumpZ;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dR = R.dist(me.x, me.y, slasher.x, slasher.y);
            var missP = (me.contestTimed && dR < 58) ? 0.82 : (dR < 38 ? 0.42 : 0.10);
            startShot(slasher, missP, false, false);
          }
        } else if (phase === 'kickout_flight') {
          ball.x += ball.vx * effDt; ball.y += ball.vy * effDt; ball.spin += effDt * 14;
          if (me.stumbleTimer <= 0 && R.dist(me.x, me.y, ball.x, ball.y) < 17) {
            R.spawnBurst(env.particles, ball.x, ball.y, '#F6AE2D', 24);
            if (audio) audio.swish();
            env.finish({
              success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 1.0,
              triggersFastbreak: true,
              commentary: 'ROUBO DE BOLA NA ROTAÇÃO!! Cortaste o passe para o canto!'
            }, 'INTERCEÇÃO!!', '#F6AE2D');
            return;
          }
          if (R.dist(ball.x, ball.y, cornerShooter.x, cornerShooter.y) < 18) {
            phase = 'corner_shoot';
            phaseTimer = 0.64;
            cornerShooter.jumpZ = 20;
            if (audio) audio.click();
          }
        } else if (phase === 'corner_shoot') {
          ball.x = cornerShooter.x; ball.y = cornerShooter.y; ball.z = 24 + cornerShooter.jumpZ;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dC = R.dist(me.x, me.y, cornerShooter.x, cornerShooter.y);
            var missP = (me.contestTimed && dC < 58) ? 0.80 : (dC < 40 ? 0.40 : 0.15);
            startShot(cornerShooter, missP, true, false);
          }
        } else if (phase === 'shot_flight' && shotBall) {
          shotBall.t += dt;
          shotBall.x += shotBall.vx * dt; shotBall.y += shotBall.vy * dt;
          shotBall.vz -= R.GRAVITY * dt; shotBall.z = Math.max(0, shotBall.z + shotBall.vz * dt);
          if (shotBall.t >= 0.68) {
            if (shotBall.willMiss) {
              if (audio) audio.rimHit();
              env.finish({
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.78,
                commentary: 'Ajuda defensiva certeira! Forçaste o erro e ganhaste o ressalto!'
              }, 'STOP NA AJUDA!', '#2EAD4B');
            } else {
              netRipple = 1.0;
              if (audio) audio.swish();
              if (shotBall.andOne) {
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, block: 0, rebound: 0, drive: 0,
                  oppPoints: 3,
                  ftaOpp: 1,
                  ftmOpp: 1,
                  committedFoul: true,
                  foulGuaranteed: true,
                  foulType: 'and_one',
                  ratingDelta: -0.80,
                  commentary: 'AND-ONE NO GARRAFÃO!! Falta na ajuda e cesto rival (+3 PTS)!'
                }, 'AND-ONE! (+3 RIVAL)', '#DF2935');
              } else {
                var ptsOpp = shotBall.is3 ? 3 : 2;
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, block: 0, rebound: 0, drive: 0,
                  oppPoints: ptsOpp,
                  ratingDelta: -0.45,
                  commentary: shotBall.is3
                    ? 'Drive & Kick letal! O atirador do canto cravou o triplo (+3 PTS)!'
                    : 'Faltou timing na rotação defensiva — o ataque finalizou no aro (+2 PTS)!'
                }, shotBall.is3 ? 'TRIPLO NO CANTO!' : 'CESTO RIVAL!', '#DF2935');
              }
            }
          }
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx);

        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 128, 20);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 128, 20);
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('🛡️ AJUDA & ARO', 18, 18);

        var rTxt = phase === 'rim_gather' ? '🛡️ TOCA: ABAFA!' : (phase === 'corner_shoot' ? '🛡️ TOCA: CANTO!' : (phase === 'kickout_flight' ? '⚡ KICKOUT!' : 'VEL ' + speedSkill + ' · ROTAÇÃO'));
        ctx.fillStyle = (phase === 'rim_gather' || phase === 'corner_shoot') ? '#0284C7' : (phase === 'kickout_flight' ? '#F6AE2D' : 'rgba(15,23,34,0.88)');
        ctx.fillRect(R.W - 134, 8, 122, 20);
        ctx.strokeStyle = '#0F1722'; ctx.strokeRect(R.W - 134, 8, 122, 20);
        ctx.fillStyle = phase === 'kickout_flight' ? '#0F1722' : '#FFFFFF';
        ctx.textAlign = 'right';
        ctx.fillText(rTxt, R.W - 17, 18);

        if (phase === 'rim_gather') {
          var rProg = R.clamp(phaseTimer / 0.58, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(slasher.x, R.projectY(slasher.y, slasher.jumpZ), 15 + rProg * 18, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'corner_shoot') {
          var kProg = R.clamp(phaseTimer / 0.64, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(cornerShooter.x, R.projectY(cornerShooter.y, cornerShooter.jumpZ), 15 + kProg * 18, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'kickout_flight') {
          ctx.strokeStyle = '#F6AE2D';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(ball.x, R.projectY(ball.y, ball.z), 15, 0, Math.PI * 2);
          ctx.stroke();
        }

        drawTapPulse(ctx, me);

        R.drawPlayerSprite(ctx, beatenAlly.x, beatenAlly.y, '#475569', 'COL', 9.5);
        R.drawPlayerSprite(ctx, cornerShooter.x, cornerShooter.y, '#DF2935', '3PT', 11, phase === 'corner_shoot' ? '#38BDF8' : null, null, cornerShooter.jumpZ);
        R.drawPlayerSprite(ctx, slasher.x, slasher.y, '#DF2935', 'ATK', 11.5, phase === 'rim_gather' ? '#38BDF8' : null, Math.atan2(R.HOOP_Y - slasher.y, R.HOOP_X - slasher.x), slasher.jumpZ);
        R.drawPlayerSprite(ctx, me.x, me.y, me.stumbleTimer > 0 ? '#64748B' : '#24A0ED', 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', null, me.jumpZ);

        R.drawBasketAndBall(ctx, shotBall || ball, netRipple, 0);

        if (foulFlash > 0) {
          ctx.fillStyle = 'rgba(239, 68, 68, ' + (foulFlash * 0.45) + ')';
          ctx.fillRect(0, 0, R.W, R.H);
        }

        if (feedbackTimer > 0 && feedbackText) {
          ctx.fillStyle = feedbackColor;
          ctx.fillRect(R.clamp(me.x - 58, 6, R.W - 122), Math.max(32, me.y - 34), 116, 16);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(feedbackText, R.clamp(me.x, 64, R.W - 64), Math.max(40, me.y - 26));
        } else if (!env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ AJUDAR NO ARO OU CANTO · TOCA P/ ABAFAR!', R.W / 2, R.H - 15);
        }
      },

      destroy: cleanupControls
    };
  }
})(window.NSB);
