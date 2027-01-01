(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  function defenseShake(env, mag, dur) {
    if (env && typeof env.triggerShake === 'function') env.triggerShake(mag, dur);
  }

  function defenseSqueak(audio) {
    if (audio && typeof audio.squeak === 'function') audio.squeak();
  }

  function moveActorToward(R, obj, tx, ty, spd, dt, minY, maxY) {
    if (!obj) return;
    var dx = tx - obj.x;
    var dy = ty - obj.y;
    var d = Math.hypot(dx, dy);
    if (d > 1.5) {
      var step = Math.min(d, spd * dt);
      obj.x = R.clamp(obj.x + (dx / d) * step, 28, R.W - 28);
      obj.y = R.clamp(obj.y + (dy / d) * step,
        minY !== undefined ? minY : R.HOOP_Y + 20,
        maxY !== undefined ? maxY : R.H - 36);
    }
  }

  // Shared loose-ball scramble controller for all defense variants using NSB.match.looseBall.
  function createLooseBallController(env, R) {
    var LB = NSB.match.looseBall;
    var scramble = null;
    var ballObj = null;
    var actors = [];
    var elapsed = 0;
    var recoverElapsed = 0;
    var duration = 0.72;
    var pending = null;

    function start(kind, ballPos, players, result, banner, color) {
      if (scramble || env.isFinished()) return false;
      var pos = ballPos || {};
      var px = typeof pos.x === 'number' ? pos.x : (R.HOOP_X || R.W / 2);
      var py = typeof pos.y === 'number' ? pos.y : 180;
      var pz = typeof pos.z === 'number' ? pos.z : 10;
      ballObj = {
        x: px, y: py, z: pz,
        vx: typeof pos.vx === 'number' ? pos.vx : ((Math.random() - 0.5) * 68),
        vy: typeof pos.vy === 'number' ? pos.vy : (22 + Math.random() * 34),
        vz: typeof pos.vz === 'number' ? pos.vz : 36,
        spin: 0
      };
      actors = [];
      for (var i = 0; i < (players || []).length; i++) {
        var p = players[i];
        if (!p || typeof p.x !== 'number') continue;
        actors.push({ ref: p, team: p.isDefender ? 'def' : 'off', speed: p.isDefender ? 104 : 96 });
      }
      if (LB && typeof LB.createScramble === 'function') {
        scramble = LB.createScramble();
        LB.activate(scramble, ballObj, kind || 'loose');
      } else {
        scramble = { active: true, recovered: false };
      }
      elapsed = 0;
      recoverElapsed = 0;
      pending = { result: result, banner: banner, color: color };
      return true;
    }

    function update(dt) {
      if (!scramble || !ballObj) return false;
      elapsed += dt;
      if (!scramble.recovered) {
        ballObj.x = R.clamp(ballObj.x + ballObj.vx * dt, 20, R.W - 20);
        ballObj.y = R.clamp(ballObj.y + ballObj.vy * dt, R.BASELINE_Y + 12, (R.COURT_BOTTOM || R.H) - 18);
        ballObj.vz -= R.GRAVITY * dt;
        ballObj.z += ballObj.vz * dt;
        if (ballObj.z <= 0) {
          ballObj.z = 0;
          if (ballObj.vz < -16) {
            ballObj.vz = Math.abs(ballObj.vz) * 0.44 + 12;
            if (env.audio && env.audio.bounce) env.audio.bounce();
          } else {
            ballObj.vz = 0;
          }
          ballObj.vx *= 0.82;
          ballObj.vy *= 0.82;
        }
        ballObj.spin += dt * 10;
      }
      if (LB && typeof LB.updateScramble === 'function') {
        LB.updateScramble(scramble, ballObj, actors, dt, { audio: env.audio, particles: env.particles });
      }
      if (scramble.recovered) recoverElapsed += dt;
      if ((scramble.recovered && recoverElapsed >= 0.30) || elapsed >= duration) {
        var pf = pending;
        scramble = null;
        ballObj = null;
        actors = [];
        pending = null;
        elapsed = 0;
        recoverElapsed = 0;
        if (pf && !env.isFinished()) env.finish(pf.result, pf.banner, pf.color);
        return false;
      }
      return true;
    }

    return {
      start: start,
      update: update,
      active: function () { return Boolean(scramble); },
      draw: function (c) {
        if (scramble && LB && typeof LB.drawScrambleEffects === 'function') {
          LB.drawScrambleEffects(c, scramble);
        }
      },
      getBall: function (fallbackBall) {
        return (scramble && ballObj) ? ballObj : fallbackBall;
      },
      getScramble: function () { return scramble; },
      destroy: function () {
        scramble = null;
        ballObj = null;
        actors = [];
        pending = null;
      }
    };
  }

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
    var cl = sp.customLayout || env.customLayout || null;
    var defMode = sp.defVariant || '1v1_duel';
    var atkSpdMult = sp.attackerSpeedMult || 1.0;
    var exposeMult = sp.exposeMult || 1.0;

    if (cl && cl.player && typeof cl.player.x === 'number') {
      return create1v1DuelDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult, exposeMult);
    }
    if (defMode === 'passing_lane') {
      return createPassingLaneDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
    }
    if (defMode === 'help_rim') {
      return createHelpRimDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
    }
    if (defMode === 'closeout_shooter') {
      return createCloseoutShooterDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
    }
    if (defMode === 'pnr_defense') {
      return createPnrDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult);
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
  function moveDefender(me, speedSkill, defSkill, energyFactor, dt, R, audio) {
    if (me.clipTimer > 0) me.clipTimer = Math.max(0, me.clipTimer - dt);
    if (me._squeakCooldown > 0) me._squeakCooldown = Math.max(0, me._squeakCooldown - dt);
    var stumbled = me.stumbleTimer > 0;
    var clipped = me.clipTimer > 0;
    // Max speed strictly limited by Speed (80%) + Defense footwork (20%) + Energy
    var maxSpd = (102 + speedSkill * 1.16 + defSkill * 0.24) * energyFactor * (stumbled ? 0.16 : 1.0) * (clipped ? 0.56 : 1.0);
    // Lateral acceleration / inertia: slow players feel genuinely heavier changing direction!
    var accel = (410 + speedSkill * 5.6 + defSkill * 1.6) * energyFactor * (stumbled ? 0.35 : 1.0) * (clipped ? 0.72 : 1.0);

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
      // Squeak on rapid defensive direction reversals!
      if (md > 9 && Math.hypot(desVx, desVy) > 12) {
        var dirSign = Math.abs(mdx) >= Math.abs(mdy) ? (mdx > 0 ? 1 : -1) : (mdy > 0 ? 3 : -3);
        if (me._lastDirSign && dirSign !== me._lastDirSign && me._squeakCooldown <= 0 && !stumbled) {
          defenseSqueak(audio);
          me._squeakCooldown = 0.26;
        }
        me._lastDirSign = dirSign;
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
    var loose = createLooseBallController(env, R);
    var cl = (env.situationParams && env.situationParams.customLayout) || env.customLayout || null;
    function allowAct(k) { return !env.isActionAllowed || env.isActionAllowed(k); }
    var startXOptions = [92, 170, 248];
    var startX = startXOptions[Math.floor(Math.random() * startXOptions.length)];

    var clOff = (cl && Array.isArray(cl.offense) && cl.offense.length) ? cl.offense : null;
    var clDef = (cl && Array.isArray(cl.defense)) ? cl.defense : null;
    var atkCfg = clOff ? clOff[0] : null;
    var extraOffActors = clOff ? clOff.slice(1).map(function (o, idx) {
      var a = { label: o.label || ('A' + (idx + 2)), isDefender: false, x: R.clamp(o.x, 26, R.W - 26), y: R.clamp(o.y, R.HOOP_Y + 20, R.HALFCOURT_Y - 14), jumpZ: 0 };
      if (R.attachScript) R.attachScript(a, o);
      return a;
    }) : [];
    var extraAllyDefs = clDef ? clDef.map(function (d, idx) {
      var a = { label: d.label || ('COL' + (idx + 1)), isDefender: true, x: R.clamp(d.x, 26, R.W - 26), y: R.clamp(d.y, R.HOOP_Y + 20, R.HALFCOURT_Y - 14), jumpZ: 0 };
      if (R.attachScript) R.attachScript(a, d);
      return a;
    }) : [];

    var attacker = {
      label: (atkCfg && atkCfg.label) || 'ATK',
      isDefender: false,
      x: atkCfg ? R.clamp(atkCfg.x, 28, R.W - 28) : startX,
      y: atkCfg ? R.clamp(atkCfg.y, R.HOOP_Y + 24, R.HALFCOURT_Y - 14) : 252,
      targetX: 170,
      moveTimer: 0.45,
      dribblePhase: 0,
      jumpZ: 0,
      blowByBoost: 0,
      usedPumpFake: false
    };
    if (atkCfg && R.attachScript) R.attachScript(attacker, atkCfg);

    var me = {
      label: 'TU',
      isDefender: true,
      x: (cl && cl.player && typeof cl.player.x === 'number') ? R.clamp(cl.player.x, 28, R.W - 28) : R.clamp(startX + (R.HOOP_X - startX) * 0.25, 44, R.W - 44),
      y: (cl && cl.player && typeof cl.player.y === 'number') ? R.clamp(cl.player.y, R.HOOP_Y + 18, R.HALFCOURT_Y - 16) : 204,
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
      if (env.isFinished() || loose.active() || phase === 'ball_flight' || me.stumbleTimer > 0) return;
      var d = R.dist(me.x, me.y, attacker.x, attacker.y);

      // 1. SMART STEAL WINDOW (Ball exposed during crossover!)
      if (phase === 'expose') {
        if (!allowAct('steal')) return;
        me.lungeFlash = 0.26;
        var stealReach = 44 + (defSkill / 99) * 16;
        if (d <= stealReach) {
          defenseShake(env, 2.6, 0.12);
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
        if (!allowAct('block')) return;
        me.jumpZ = 24;
        me.contestTimed = true;
        var blockReach = 38 + (defSkill / 99) * 12;
        var perfectTiming = phaseTimer >= 0.06 && phaseTimer <= 0.44;
        if (d <= blockReach && perfectTiming) {
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, attacker.x, R.projectY(attacker.y, 26), '#F6AE2D', 28);
          if (audio) audio.block();
          loose.start('block', {
            x: attacker.x, y: attacker.y, z: 26,
            vx: (attacker.x - me.x) * 0.3, vy: 22, vz: 28
          }, [attacker, me], {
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
        var underRim = attacker.y <= 178 && R.dist(attacker.x, attacker.y, R.HOOP_X, R.HOOP_Y) <= 68 && d <= 54;

        if (underRim) {
          // Immediate referee whistle under/near the rim -> Shooting Foul or AND-ONE!
          defenseShake(env, 3.0, 0.14);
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
          defenseShake(env, 3.0, 0.14);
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

        if (loose.update(dt)) return;
        if (env.isFinished()) return;

        // Tactical micro-slowmo during decision windows so 1-thumb mobile play feels responsive!
        var timeScale = phase === 'shooting' ? 0.62 : (phase === 'pump_fake' ? 0.68 : (phase === 'expose' ? 0.72 : 1.0));
        var effDt = dt * timeScale;

        // Update thumb-pad diegetic visual cue (Pump Fake ALSO pulses cyan as a bait!)
        if (env.setPadCue) {
          var dTapParts = [];
          if (allowAct('steal')) dTapParts.push('ROUBAR');
          if (allowAct('block')) dTapParts.push('ABAFAR');
          var dIdleHint = 'ARRASTA: MOVER' + (dTapParts.length ? (' · TOCA: ' + dTapParts.join(' / ')) : '');
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'expose' && allowAct('steal')) env.setPadCue('steal', '⚡ TOCA AGORA: ROUBAR!');
          else if ((phase === 'shooting' || phase === 'pump_fake') && allowAct('block')) env.setPadCue('contest', '🛡️ LÊ O CORPO · TOCA SE SALTAR!');
          else env.setPadCue('idle', dIdleHint);
        }

        // Defender moves with slightly higher responsiveness during micro-slowmo
        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.82 : 1.0), R, audio);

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
              loose.start('rim_miss', {
                x: shotBall.x, y: shotBall.y, z: Math.max(0, shotBall.z),
                vx: shotBall.vx * 0.22, vy: shotBall.vy * 0.22 + 18, vz: 26
              }, [attacker, me], {
                success: true, quality: shotBall.quality === 'great' ? 'perfect' : 'good',
                points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0,
                ratingDelta: shotBall.quality === 'great' ? 0.82 : 0.62,
                commentary: shotBall.quality === 'great'
                  ? 'DEFESA DE FERRO! Contestaste no timing exato e ganhaste o ressalto!'
                  : 'Lançamento forçado falha no aro! Ressalto defensivo!'
              }, 'STOP + RESSALTO!', '#2EAD4B');
              return;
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
                  committedFoul: false,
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
        var defEvs = {
          aiming: Boolean(me.tapPulse > 0 || me.lungeFlash > 0),
          released: Boolean(phase === 'shooting' || phase === 'ball_flight'),
          dribbled: Boolean(phase === 'expose' || phase === 'stepback'),
          driving: Boolean(Math.hypot(me.vx || 0, me.vy || 0) > 15),
          player: me
        };
        extraOffActors.forEach(function (eo) { if (eo._script && R.stepScriptedActor) R.stepScriptedActor(eo, effDt, { minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14, events: defEvs }); });
        extraAllyDefs.forEach(function (ed) { if (ed._script && R.stepScriptedActor) R.stepScriptedActor(ed, effDt, { minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14, events: defEvs }); });
        var distNow = R.dist(me.x, me.y, attacker.x, attacker.y);
        var angHoop = Math.atan2(R.HOOP_Y - attacker.y, R.HOOP_X - attacker.x);
        var idealX = attacker.x + Math.cos(angHoop) * 32;
        var idealY = attacker.y + Math.sin(angHoop) * 32;
        var inFront = R.dist(me.x, me.y, idealX, idealY) < 35 && me.stumbleTimer <= 0;

        if (phase === 'dribble' || phase === 'expose') {
          var isScriptedAtk = Boolean(attacker._script && R.stepScriptedActor && R.stepScriptedActor(attacker, effDt, { minY: R.HOOP_Y + 24, maxY: R.HALFCOURT_Y - 14, events: defEvs }));
          if (isScriptedAtk) {
            // driven by scripted route or waiting on trigger
          } else {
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
            // Avoid walking straight through the defender: steer laterally around TU's hip!
            if (distNow < 36 && attacker.y > me.y - 6) {
              var evadeDir = (attacker.x >= me.x) ? 1 : -1;
              if (attacker.x < 52) evadeDir = 1;
              else if (attacker.x > R.W - 52) evadeDir = -1;
              attacker.x = R.clamp(attacker.x + evadeDir * atkSpdX * 0.85 * effDt, 34, R.W - 34);
            }
            var blockFactor = (distNow < 30 && attacker.y > me.y - 2 && Math.abs(attacker.x - me.x) < 22) ? 0.08 : (inFront ? 0.42 : 1.28);
            attacker.y -= atkSpdY * blockFactor * effDt;
          }

          if (R.resolvePlayerSpacing) {
            var spList = [{ ref: me, r: 12, pinned: true }, { ref: attacker, r: 11.5, pinned: false }];
            extraOffActors.forEach(function (eo) { spList.push({ ref: eo, r: 10.5, pinned: false }); });
            extraAllyDefs.forEach(function (ed) { spList.push({ ref: ed, r: 10, pinned: false }); });
            R.resolvePlayerSpacing(
              spList,
              { passes: 2, pad: 3.0, minDist: 26.0, minX: 28, maxX: R.W - 28, minY: R.HOOP_Y + 24, maxY: R.HALFCOURT_Y - 14 }
            );
          }

          phaseTimer -= effDt;
          if (phase === 'dribble' && phaseTimer <= 0) {
            var roll = Math.random();
            if (distNow > 56 && attacker.y < 238 && roll < 0.54) {
              phase = 'stepback';
              phaseTimer = 0.34;
              defenseSqueak(audio);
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

          // Reached near the rim -> pump fake trap chance or rise up! (Scripted routes finish first unless very close)
          var rimShootTrig = isScriptedAtk ? (attacker._script.done || attacker.y <= 98) : (attacker.y <= 134);
          if (rimShootTrig) {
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
        if (R.resolvePlayerSpacing && phase !== 'ball_flight') {
          R.resolvePlayerSpacing(
            [{ ref: me, r: 12, pinned: true }, { ref: attacker, r: 11.5, pinned: false }],
            { passes: 2, pad: 3.0, minDist: 26.0, minX: 28, maxX: R.W - 28, minY: R.HOOP_Y + 24, maxY: R.HALFCOURT_Y - 14 }
          );
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx, env.courtTheme);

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

        extraOffActors.forEach(function (eo) {
          R.drawPlayerSprite(ctx, eo.x, eo.y, '#DF2935', eo.label, 10.5, null, Math.atan2(R.HOOP_Y - eo.y, R.HOOP_X - eo.x), eo.jumpZ);
        });
        extraAllyDefs.forEach(function (ed) {
          R.drawPlayerSprite(ctx, ed.x, ed.y, '#1D4ED8', ed.label, 10, null, Math.atan2(attacker.y - ed.y, attacker.x - ed.x), ed.jumpZ);
        });
        var myCol = me.stumbleTimer > 0 ? '#64748B' : '#24A0ED';
        R.drawPlayerSprite(ctx, me.x, me.y, myCol, 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', Math.atan2(attacker.y - me.y, attacker.x - me.x), me.jumpZ);
        R.drawPlayerSprite(ctx, attacker.x, attacker.y, '#DF2935', attacker.label || 'ATK', 11.5, phase === 'expose' ? '#F6AE2D' : null, Math.atan2(R.HOOP_Y - attacker.y, R.HOOP_X - attacker.x), attacker.jumpZ);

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
        R.drawBasketAndBall(ctx, loose.getBall(ballObj), netRipple, 0);
        loose.draw(ctx);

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
        } else if (!env.isFinished() && phase !== 'ball_flight' && !loose.active()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ MOVER · TOCA P/ ROUBAR OU ABAFAR (LÊ FINTAS!)', R.W / 2, R.H - 15);
        }
      },

      destroy: function () {
        loose.destroy();
        cleanupControls();
      }
    };
  }

  // =========================================================================
  // MODE 2: PASSING LANE INTERCEPTION (Gesture-Only, Speed-Limited!)
  // =========================================================================
  function createPassingLaneDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var loose = createLooseBallController(env, R);
    var pg = { label: 'PG', isDefender: false, x: 170, y: 248 };
    var allyDef = { label: 'COL', isDefender: true, x: 170, y: 214 };
    var cutters = [
      { id: 'L', label: 'A1', isDefender: false, x: 56, y: 158, vx: 18 * atkSpdMult, vy: -16 * atkSpdMult, minX: 34, maxX: 118, minY: 96, maxY: 196, jumpZ: 0 },
      { id: 'R', label: 'A2', isDefender: false, x: 284, y: 158, vx: -18 * atkSpdMult, vy: -16 * atkSpdMult, minX: 222, maxX: 306, minY: 96, maxY: 196, jumpZ: 0 }
    ];
    var me = {
      label: 'TU', isDefender: true,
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
      if (env.isFinished() || loose.active() || me.stumbleTimer > 0) return;

      // 1. SMART INTERCEPT during pass_flight!
      if (phase === 'pass_flight') {
        me.lungeFlash = 0.26;
        var reach = 32 + (defSkill / 99) * 16 * env.energyFactor;
        if (R.dist(me.x, me.y, passBall.x, passBall.y) <= reach) {
          defenseShake(env, 2.6, 0.12);
          R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 28);
          if (audio) audio.swish();
          loose.start('tip_pass', {
            x: passBall.x, y: passBall.y, z: passBall.z || 16,
            vx: passBall.vx * 0.25, vy: passBall.vy * 0.25, vz: 26
          }, [pg, me].concat(cutters), {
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
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, shooter.x, R.projectY(shooter.y, 24), '#F6AE2D', 26);
          if (audio) audio.block();
          loose.start('block', {
            x: shooter.x, y: shooter.y, z: 24,
            vx: (shooter.x - me.x) * 0.3, vy: 20, vz: 28
          }, [pg, me].concat(cutters), {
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

        if (loose.update(dt)) return;
        if (env.isFinished()) return;

        var timeScale = (phase === 'pass_flight' || phase === 'catch_shoot') ? 0.66 : 1.0;
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'pass_flight') env.setPadCue('steal', '⚡ TOCA AGORA: INTERCETAR!');
          else if (phase === 'catch_shoot') env.setPadCue('contest', '🛡️ TOCA AGORA: ABAFAR!');
          else env.setPadCue('idle', 'ARRASTA: POSICIONA · TOCA: INTERCETAR / ABAFAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R, audio);

        if (R.resolvePlayerSpacing) {
          R.resolvePlayerSpacing(
            [
              { ref: me, r: 12, pinned: true },
              { ref: pg, r: 11, pinned: true },
              { ref: allyDef, r: 10, pinned: false },
              { ref: cutters[0], r: 11, pinned: false },
              { ref: cutters[1], r: 11, pinned: false }
            ],
            { passes: 2, pad: 3.0, minDist: 25.0, minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14 }
          );
        }

        if (phase === 'fake_look' || phase === 'telegraph') {
          cutters.forEach(function (c) {
            c.x += c.vx * effDt; c.y += c.vy * effDt;
            if (c.x < c.minX) { c.x = c.minX; c.vx = Math.abs(c.vx); defenseSqueak(audio); }
            else if (c.x > c.maxX) { c.x = c.maxX; c.vx = -Math.abs(c.vx); defenseSqueak(audio); }
            if (c.y < c.minY) { c.y = c.minY; c.vy = Math.abs(c.vy); defenseSqueak(audio); }
            else if (c.y > c.maxY) { c.y = c.maxY; c.vy = -Math.abs(c.vy); defenseSqueak(audio); }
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
            defenseShake(env, 2.6, 0.12);
            R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 24);
            if (audio) audio.swish();
            loose.start('tip_pass', {
              x: passBall.x, y: passBall.y, z: passBall.z || 16,
              vx: passBall.vx * 0.25, vy: passBall.vy * 0.25, vz: 26
            }, [pg, me].concat(cutters), {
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
              loose.start('rim_miss', {
                x: shotBall.x, y: shotBall.y, z: Math.max(0, shotBall.z),
                vx: shotBall.vx * 0.22, vy: shotBall.vy * 0.22 + 16, vz: 24
              }, [pg, me].concat(cutters), {
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.74,
                commentary: 'Recuperação a tempo! Contestaste o lançamento após o passe!'
              }, 'STOP NO CLOSEOUT!', '#2EAD4B');
              return;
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
        R.drawHalfCourt(ctx, env.courtTheme);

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

        R.drawBasketAndBall(ctx, loose.getBall(shotBall || passBall), netRipple, 0);
        loose.draw(ctx);

        if (feedbackTimer > 0 && feedbackText) {
          ctx.fillStyle = feedbackColor;
          ctx.fillRect(R.clamp(me.x - 58, 6, R.W - 122), Math.max(32, me.y - 34), 116, 16);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(feedbackText, R.clamp(me.x, 64, R.W - 64), Math.max(40, me.y - 26));
        } else if (!env.isFinished() && !loose.active()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ FECHAR LINHA · TOCA P/ INTERCETAR OU ABAFAR!', R.W / 2, R.H - 15);
        }
      },

      destroy: function () {
        loose.destroy();
        cleanupControls();
      }
    };
  }

  // =========================================================================
  // MODE 3: HELP DEFENSE & RIM PROTECTION (Gesture-Only, Speed-Limited!)
  // =========================================================================
  function createHelpRimDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var loose = createLooseBallController(env, R);
    var cornerSide = Math.random() < 0.5 ? -1 : 1;
    var cornerX = cornerSide < 0 ? 34 : 306;
    var slasher = { label: 'ATK', isDefender: false, x: 170 - cornerSide * 26, y: 244, jumpZ: 0 };
    var beatenAlly = { label: 'COL', isDefender: true, x: 170 - cornerSide * 46, y: 222 };
    var cornerShooter = { label: '3PT', isDefender: false, x: cornerX, y: 112, jumpZ: 0 };
    var me = {
      label: 'TU', isDefender: true,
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
      if (env.isFinished() || loose.active() || me.stumbleTimer > 0) return;

      // 1. SMART KICKOUT INTERCEPT during kickout_flight!
      if (phase === 'kickout_flight') {
        me.lungeFlash = 0.26;
        if (R.dist(me.x, me.y, ball.x, ball.y) <= 34 + (defSkill / 99) * 14) {
          defenseShake(env, 2.6, 0.12);
          R.spawnBurst(env.particles, ball.x, ball.y, '#F6AE2D', 26);
          if (audio) audio.swish();
          loose.start('tip_pass', {
            x: ball.x, y: ball.y, z: ball.z || 16,
            vx: ball.vx * 0.25, vy: ball.vy * 0.25, vz: 26
          }, [slasher, cornerShooter, beatenAlly, me], {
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
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, slasher.x, R.projectY(slasher.y, 26), '#F6AE2D', 30);
          if (audio) audio.block();
          loose.start('block', {
            x: slasher.x, y: slasher.y, z: 26,
            vx: (slasher.x - me.x) * 0.3, vy: 20, vz: 30
          }, [slasher, cornerShooter, beatenAlly, me], {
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
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, cornerShooter.x, R.projectY(cornerShooter.y, 24), '#F6AE2D', 26);
          if (audio) audio.block();
          loose.start('block', {
            x: cornerShooter.x, y: cornerShooter.y, z: 24,
            vx: (cornerShooter.x - me.x) * 0.3, vy: 20, vz: 28
          }, [slasher, cornerShooter, beatenAlly, me], {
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
        defenseShake(env, 3.0, 0.14);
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

        if (loose.update(dt)) return;
        if (env.isFinished()) return;

        var timeScale = (phase === 'rim_gather' || phase === 'kickout_flight' || phase === 'corner_shoot') ? 0.64 : 1.0;
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'kickout_flight') env.setPadCue('steal', '⚡ TOCA AGORA: INTERCETAR!');
          else if (phase === 'rim_gather' || phase === 'corner_shoot') env.setPadCue('contest', '🛡️ TOCA AGORA: ABAFAR!');
          else env.setPadCue('idle', 'ARRASTA: AJUDA / CANTO · TOCA: ABAFAR / ROUBAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R, audio);

        if (R.resolvePlayerSpacing && phase !== 'shot_flight') {
          var slasherMoving = phase === 'drive';
          R.resolvePlayerSpacing(
            [
              { ref: me, r: 12, pinned: slasherMoving },
              { ref: cornerShooter, r: 11, pinned: true },
              { ref: slasher, r: 11.5, pinned: !slasherMoving },
              { ref: beatenAlly, r: 9.5, pinned: false }
            ],
            { passes: 3, pad: 3.0, minDist: 25.5, minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14 }
          );
        }

        if (phase === 'drive') {
          dribblePhase += effDt * 15;
          var ang = Math.atan2((R.HOOP_Y + 26) - slasher.y, R.HOOP_X - slasher.x);
          var spd = (84 + (env.oppRating - 55) * 0.88) * atkSpdMult;
          slasher.x += Math.cos(ang) * spd * effDt;
          slasher.y += Math.sin(ang) * spd * effDt;
          if (R.resolvePlayerSpacing) {
            R.resolvePlayerSpacing(
              [
                { ref: me, r: 12, pinned: true },
                { ref: cornerShooter, r: 11, pinned: true },
                { ref: slasher, r: 11.5, pinned: false },
                { ref: beatenAlly, r: 9.5, pinned: false }
              ],
              { passes: 3, pad: 3.0, minDist: 25.5, minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14 }
            );
          }
          ball.x = slasher.x + 10; ball.y = slasher.y - 3; ball.z = Math.abs(Math.sin(dribblePhase)) * 10 + 4;

          if (!decisionMade && slasher.y <= 156) {
            decisionMade = true;
            defenseSqueak(audio);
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
            defenseShake(env, 2.6, 0.12);
            R.spawnBurst(env.particles, ball.x, ball.y, '#F6AE2D', 24);
            if (audio) audio.swish();
            loose.start('tip_pass', {
              x: ball.x, y: ball.y, z: ball.z || 16,
              vx: ball.vx * 0.25, vy: ball.vy * 0.25, vz: 26
            }, [slasher, cornerShooter, beatenAlly, me], {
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
              loose.start('rim_miss', {
                x: shotBall.x, y: shotBall.y, z: Math.max(0, shotBall.z),
                vx: shotBall.vx * 0.22, vy: shotBall.vy * 0.22 + 16, vz: 24
              }, [slasher, cornerShooter, beatenAlly, me], {
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.78,
                commentary: 'Ajuda defensiva certeira! Forçaste o erro e ganhaste o ressalto!'
              }, 'STOP NA AJUDA!', '#2EAD4B');
              return;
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
        R.drawHalfCourt(ctx, env.courtTheme);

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

        R.drawBasketAndBall(ctx, loose.getBall(shotBall || ball), netRipple, 0);
        loose.draw(ctx);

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
        } else if (!env.isFinished() && !loose.active()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ AJUDAR NO ARO OU CANTO · TOCA P/ ABAFAR!', R.W / 2, R.H - 15);
        }
      },

      destroy: function () {
        loose.destroy();
        cleanupControls();
      }
    };
  }

  // =========================================================================
  // MODE 4: CLOSEOUT AO TRIPLO · 3v3 (Gesture-Only!)
  //   PG swings a live pass to a 3PT sniper, weakside cutter + AJD1/AJD2 rotate.
  //   TU starts shaded in help (~70px away), sprints out to close out, then
  //   reads quick-trigger 3PT vs pump-fake drive if tapping early.
  // =========================================================================
  function createCloseoutShooterDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var loose = createLooseBallController(env, R);
    var side = Math.random() < 0.5 ? -1 : 1;
    var sniperY = R.clamp(R.HOOP_Y + 88, R.HOOP_Y + 62, R.HALFCOURT_Y - 34);
    var sniper = {
      label: 'ATK', isDefender: false,
      x: side < 0 ? 44 : R.W - 44,
      y: sniperY,
      jumpZ: 0, blowByBoost: 0
    };
    var pg = {
      label: 'PG', isDefender: false,
      x: R.HOOP_X + side * 6,
      y: R.clamp(R.HALFCOURT_Y - 32, 216, 258),
      jumpZ: 0, dribblePhase: 0
    };
    var cutter = {
      label: 'A3', isDefender: false,
      x: R.clamp(R.HOOP_X - side * 90, 44, R.W - 44),
      y: R.clamp(R.HOOP_Y + 148, 190, 252),
      targetX: R.clamp(R.HOOP_X - side * 38, 46, R.W - 46),
      targetY: R.HOOP_Y + 48,
      jumpZ: 0
    };
    var ajd1 = {
      label: 'AJD1', isDefender: true,
      x: R.HOOP_X + side * 4,
      y: R.clamp(R.HOOP_Y + 124, 170, 224),
      targetX: R.HOOP_X - side * 4,
      targetY: R.clamp(R.HOOP_Y + 106, 150, 208),
      jumpZ: 0
    };
    var ajd2 = {
      label: 'AJD2', isDefender: true,
      x: R.clamp(cutter.x + side * 18, 40, R.W - 40),
      y: R.clamp(cutter.y - 26, R.HOOP_Y + 56, 198),
      jumpZ: 0
    };
    // Help position ~70px from the sniper toward the paint.
    var hdx = (R.HOOP_X + side * 10) - sniper.x;
    var hdy = (R.HOOP_Y + 38) - sniper.y;
    var hLen = Math.max(1, Math.hypot(hdx, hdy));
    var me = {
      label: 'TU', isDefender: true,
      x: R.clamp(sniper.x + (hdx / hLen) * 70, 42, R.W - 42),
      y: R.clamp(sniper.y + (hdy / hLen) * 70, R.HOOP_Y + 30, R.HALFCOURT_Y - 22),
      vx: 0, vy: 0, targetX: null, targetY: null,
      stumbleTimer: 0, clipTimer: 0, lungeFlash: 0, tapPulse: 0, jumpZ: 0, contestTimed: false
    };

    var phase = 'swing'; // 'swing' -> 'pass_flight' -> 'closeout' -> 'shooting' | 'pump_fake' -> 'drive' -> 'shot_flight'
    var phaseTimer = 0.55;
    var passDur = 0.34;
    var readTimer = 0;
    var driveTimer = 0;
    var decision = null;
    var passBall = { x: pg.x, y: pg.y, z: 16, vx: 0, vy: 0, spin: 0 };
    var shotBall = null;
    var netRipple = 0;
    var feedbackText = '';
    var feedbackColor = '#F59E0B';
    var feedbackTimer = 0;
    var foulFlash = 0;
    var dribblePhase = 0;
    var shotWindup = 0.56;

    function showFeedback(txt, col) {
      feedbackText = txt;
      feedbackColor = col || '#DF2935';
      feedbackTimer = 0.82;
    }

    function beginDrive() {
      decision = 'drive';
      phase = 'drive';
      driveTimer = 0.58;
      sniper.blowByBoost = 1.6;
      defenseSqueak(audio);
    }

    function startShot(fromObj, missProb, is3, isDrive) {
      var willMiss = Math.random() < missProb;
      phase = 'shot_flight';
      var t = 0.68;
      var tx = R.HOOP_X + (willMiss ? (Math.random() > 0.5 ? 22 : -22) : 0);
      var ty = R.HOOP_Y + (willMiss ? 8 : 0);
      shotBall = {
        x: fromObj.x, y: fromObj.y, z: 26,
        vx: (tx - fromObj.x) / t,
        vy: (ty - fromObj.y) / t,
        vz: ((R.RIM_Z - 26) + 0.5 * R.GRAVITY * t * t) / t,
        spin: 0, willMiss: willMiss, is3: Boolean(is3), isDrive: Boolean(isDrive), t: 0
      };
      if (audio) audio.pass();
    }

    function onSmartAction() {
      if (env.isFinished() || loose.active() || me.stumbleTimer > 0) return;
      var d = R.dist(me.x, me.y, sniper.x, sniper.y);

      if (phase === 'pass_flight') {
        me.lungeFlash = 0.26;
        var tipReach = 30 + (defSkill / 99) * 14;
        if (R.dist(me.x, me.y, passBall.x, passBall.y) <= tipReach) {
          defenseShake(env, 2.6, 0.12);
          R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 26);
          if (audio) audio.swish();
          loose.start('tip_pass', {
            x: passBall.x, y: passBall.y, z: passBall.z || 16,
            vx: passBall.vx * 0.25, vy: passBall.vy * 0.25, vz: 26
          }, [pg, cutter, sniper, ajd1, ajd2, me], {
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 0.98,
            triggersFastbreak: true,
            commentary: 'LESTE O PASSE DO PG!! Tocaste na linha e desviaste para o contra-ataque!'
          }, 'TOQUE NA LINHA → 1v0!!', '#F6AE2D');
          return;
        }
        showFeedback('LÊ O PASSE!', '#F59E0B');
        return;
      }

      if (phase === 'swing') {
        me.lungeFlash = 0.20;
        if (d <= 58) {
          me.stumbleTimer = 0.40;
          showFeedback('CEDO DEMAIS!', '#DF2935');
        } else {
          showFeedback('FECHA O ESPAÇO!', '#F59E0B');
        }
        return;
      }

      if (phase === 'closeout') {
        me.lungeFlash = 0.26;
        if (d <= 58) {
          // Tapped as you arrived -> sniper reads your momentum, pump-fakes & blows by!
          me.jumpZ = 24;
          me.stumbleTimer = 1.0;
          sniper.jumpZ = 1.5;
          showFeedback('FINTA!! NÃO SALTES!', '#DF2935');
          if (audio) audio.click();
          beginDrive();
        } else {
          me.stumbleTimer = 0.35;
          showFeedback('FECHA O ESPAÇO PRIMEIRO!', '#F59E0B');
        }
        return;
      }

      if (phase === 'pump_fake') {
        // Bit on pump fake -> drive past!
        me.jumpZ = 26;
        me.stumbleTimer = 1.05;
        showFeedback('CAÍSTE NA FINTA!!', '#DF2935');
        if (audio) audio.miss();
        beginDrive();
        return;
      }

      if (phase === 'shooting') {
        me.jumpZ = 24;
        me.contestTimed = true;
        var blockReach = 38 + (defSkill / 99) * 12;
        var perfectTiming = phaseTimer >= 0.06 && phaseTimer <= 0.42;
        if (d <= blockReach && perfectTiming) {
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, sniper.x, R.projectY(sniper.y, 26), '#F6AE2D', 28);
          if (audio) audio.block();
          loose.start('block', {
            x: sniper.x, y: sniper.y, z: 26,
            vx: (sniper.x - me.x) * 0.3, vy: 20, vz: 28
          }, [pg, cutter, sniper, ajd1, ajd2, me], {
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 1.04,
            triggersFastbreak: Math.random() < 0.42,
            commentary: 'ABAFÃO NO CLOSEOUT!! Chegaste a tempo e negaste o triplo do atirador!'
          }, 'ABAFÃO NO TRIPLO!!', '#F6AE2D');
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

      if (phase === 'drive') {
        me.lungeFlash = 0.22;
        me.stumbleTimer = Math.max(me.stumbleTimer, 0.55);
        showFeedback('JÁ PASSOU!', '#DF2935');
        return;
      }
      me.lungeFlash = 0.2;
    }

    var cleanupControls = bindDefenseGestures(env, R, canvas, me, onSmartAction);

    function currentBall() {
      if (phase === 'shot_flight' && shotBall) return shotBall;
      if (phase === 'pass_flight') return passBall;
      if (phase === 'swing') {
        return { x: pg.x + 10, y: pg.y - 3, z: Math.abs(Math.sin(pg.dribblePhase)) * 10 + 4, spin: pg.dribblePhase };
      }
      if (phase === 'pump_fake') {
        return { x: sniper.x + (side < 0 ? 8 : -8), y: sniper.y - 2, z: 17, spin: 0 };
      }
      if (phase === 'shooting') {
        return { x: sniper.x + 4, y: sniper.y - 2, z: 26 + sniper.jumpZ, spin: 0 };
      }
      if (phase === 'drive') {
        return { x: sniper.x + 10, y: sniper.y - 3, z: Math.abs(Math.sin(dribblePhase)) * 10 + 4, spin: dribblePhase };
      }
      return { x: sniper.x + (side < 0 ? 9 : -9), y: sniper.y - 2, z: 14 + Math.abs(Math.sin(dribblePhase)) * 6, spin: dribblePhase };
    }

    return {
      update: function (dt) {
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (me.stumbleTimer > 0) me.stumbleTimer = Math.max(0, me.stumbleTimer - dt);
        if (me.lungeFlash > 0) me.lungeFlash = Math.max(0, me.lungeFlash - dt);
        if (me.tapPulse > 0) me.tapPulse = Math.max(0, me.tapPulse - dt);
        if (me.jumpZ > 0) me.jumpZ = Math.max(0, me.jumpZ - dt * 40);
        if (sniper.jumpZ > 0 && phase !== 'shooting' && phase !== 'pump_fake') sniper.jumpZ = Math.max(0, sniper.jumpZ - dt * 36);
        if (cutter.jumpZ > 0) cutter.jumpZ = Math.max(0, cutter.jumpZ - dt * 36);

        if (loose.update(dt)) return;
        if (env.isFinished()) return;

        var timeScale = (phase === 'shooting' || phase === 'pump_fake') ? 0.64 : (phase === 'drive' ? 0.78 : (phase === 'pass_flight' ? 0.82 : 1.0));
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'pass_flight') env.setPadCue('steal', '⚡ CORTA O PASSE! TOCA!');
          else if (phase === 'shooting') env.setPadCue('contest', '🛡️ TOCA AGORA: CONTESTAR / ABAFAR!');
          else if (phase === 'pump_fake') env.setPadCue('contest', '🛑 NÃO SALTES! É FINTA!');
          else if (phase === 'closeout') env.setPadCue('contest', '🏃 ARRASTA: FECHA O TRIPLO!');
          else if (phase === 'drive') env.setPadCue('stumble', '⚠️ PASSOU-TE!');
          else env.setPadCue('idle', 'ARRASTA: FECHAR TRIPLO · TOCA: CONTESTAR / INTERCETAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R, audio);

        // Weakside cutter + two help defenders rotating at clean defensive cushion.
        moveActorToward(R, cutter, cutter.targetX, cutter.targetY, 56 * atkSpdMult, effDt, R.HOOP_Y + 34, R.HALFCOURT_Y - 24);
        var chx = R.HOOP_X - cutter.x;
        var chy = R.HOOP_Y - cutter.y;
        var chl = Math.max(1, Math.hypot(chx, chy));
        var c2tx = R.clamp(cutter.x + (chx / chl) * 30, 36, R.W - 36);
        var c2ty = R.clamp(cutter.y + (chy / chl) * 30, R.HOOP_Y + 34, 214);
        moveActorToward(R, ajd2, c2tx, c2ty, 58 * atkSpdMult, effDt, R.HOOP_Y + 30, R.HALFCOURT_Y - 24);
        moveActorToward(R, ajd1, ajd1.targetX, ajd1.targetY, 48 * atkSpdMult, effDt, R.HOOP_Y + 40, R.HALFCOURT_Y - 24);
        if (R.resolvePlayerSpacing) {
          R.resolvePlayerSpacing(
            [
              { ref: me, r: 12, pinned: true },
              { ref: pg, r: 10.5, pinned: true },
              { ref: sniper, r: 11.5, pinned: phase !== 'drive' },
              { ref: cutter, r: 10.5, pinned: false },
              { ref: ajd1, r: 9.5, pinned: false },
              { ref: ajd2, r: 9.5, pinned: false }
            ],
            { passes: 3, pad: 3.0, minDist: 25.0, minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 24, maxY: R.HALFCOURT_Y - 14 }
          );
        }
        pg.dribblePhase += effDt * 12;
        dribblePhase += effDt * 12;

        if (phase === 'swing') {
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dx = sniper.x - pg.x;
            var dy = sniper.y - pg.y;
            var len = Math.max(1, Math.hypot(dx, dy));
            var spd = 220 + (env.oppRating - 55) * 1.2;
            passBall.x = pg.x; passBall.y = pg.y; passBall.z = 16;
            passBall.vx = (dx / len) * spd;
            passBall.vy = (dy / len) * spd;
            passBall.spin = 0;
            passDur = Math.max(0.20, len / spd);
            phaseTimer = passDur;
            phase = 'pass_flight';
            defenseSqueak(audio);
            if (audio) audio.pass();
          }
        } else if (phase === 'pass_flight') {
          passBall.x += passBall.vx * effDt;
          passBall.y += passBall.vy * effDt;
          passBall.spin += effDt * 14;
          phaseTimer -= effDt;
          var pProg = R.clamp(1 - phaseTimer / Math.max(0.01, passDur), 0, 1);
          passBall.z = 16 + Math.sin(pProg * Math.PI) * 16;
          if (phaseTimer <= 0 || R.dist(passBall.x, passBall.y, sniper.x, sniper.y) < 20) {
            sniper.jumpZ = 16;
            phase = 'closeout';
            readTimer = 1.35;
            if (audio) audio.click();
          }
        } else if (phase === 'closeout') {
          readTimer -= effDt;
          var dClose = R.dist(me.x, me.y, sniper.x, sniper.y);
          if (dClose <= 50 || readTimer <= 0) {
            var spdMag = Math.hypot(me.vx, me.vy);
            var fakeProb = R.clamp(0.40 + spdMag / 700 + (dClose < 34 ? 0.08 : 0), 0.34, 0.72);
            decision = (dClose > 58) ? 'shoot' : (Math.random() < fakeProb ? 'pump_fake' : 'shoot');
            if (decision === 'pump_fake') {
              phase = 'pump_fake';
              phaseTimer = 0.52;
              sniper.jumpZ = 1.5;
              if (audio) audio.click();
            } else {
              phase = 'shooting';
              phaseTimer = shotWindup;
              sniper.jumpZ = 22;
              if (audio) audio.click();
            }
          }
        } else if (phase === 'pump_fake') {
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            if (me.stumbleTimer > 0) {
              beginDrive();
            } else {
              phase = 'shooting';
              phaseTimer = shotWindup;
              sniper.jumpZ = 22;
              if (audio) audio.click();
            }
          }
        } else if (phase === 'drive') {
          driveTimer -= effDt;
          var dAng = Math.atan2((R.HOOP_Y + 24) - sniper.y, R.HOOP_X - sniper.x);
          var dSpd = (150 + (env.oppRating - 50) * 1.4) * atkSpdMult * (sniper.blowByBoost || 1.0);
          sniper.x = R.clamp(sniper.x + Math.cos(dAng) * dSpd * effDt, 30, R.W - 30);
          sniper.y = R.clamp(sniper.y + Math.sin(dAng) * dSpd * effDt, R.HOOP_Y + 24, R.HALFCOURT_Y - 20);
          if (driveTimer <= 0 || R.dist(sniper.x, sniper.y, R.HOOP_X, R.HOOP_Y) < 50) {
            startShot(sniper, 0.16, false, true);
          }
        } else if (phase === 'shooting') {
          var shootProg = 1 - (phaseTimer / shotWindup);
          sniper.jumpZ = 14 + Math.sin(R.clamp(shootProg, 0, 1) * Math.PI * 0.85) * 14;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dF = R.dist(me.x, me.y, sniper.x, sniper.y);
            var q = (me.contestTimed && dF < 58) ? 'great' : (me.stumbleTimer <= 0 && dF < 44 ? 'light' : 'open');
            var missP = q === 'great'
              ? R.clamp(0.80 + (defSkill - env.oppRating) * 0.003, 0.68, 0.90)
              : (q === 'light' ? 0.44 : 0.16);
            startShot(sniper, missP, true, false);
          }
        } else if (phase === 'shot_flight' && shotBall) {
          shotBall.t += dt;
          shotBall.x += shotBall.vx * dt;
          shotBall.y += shotBall.vy * dt;
          shotBall.vz -= R.GRAVITY * dt;
          shotBall.z = Math.max(0, shotBall.z + shotBall.vz * dt);
          shotBall.spin += dt * 10;
          if (shotBall.t >= 0.68) {
            if (shotBall.willMiss) {
              if (audio) audio.rimHit();
              loose.start('rim_miss', {
                x: shotBall.x, y: shotBall.y, z: Math.max(0, shotBall.z),
                vx: shotBall.vx * 0.22, vy: shotBall.vy * 0.22 + 16, vz: 26
              }, [pg, cutter, sniper, ajd1, ajd2, me], {
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.78,
                commentary: 'CLOSEOUT SUFICIENTE! Forçaste o erro do atirador e ganhaste o ressalto!'
              }, 'STOP NO TRIPLO!', '#2EAD4B');
              return;
            }
            netRipple = 1.0;
            if (audio) audio.swish();
            if (shotBall.isDrive) {
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 0, drive: 0,
                oppPoints: 2, ratingDelta: -0.62,
                commentary: 'CAÍSTE NA FINTA E O ATACANTE PASSOU A TIRO PARA A BANDEJA (+2 PTS)!'
              }, 'BANDEJA RIVAL!', '#DF2935');
            } else {
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 0, drive: 0,
                oppPoints: 3, ratingDelta: me.contestTimed ? -0.24 : -0.48,
                commentary: me.contestTimed
                  ? 'Boa contestação, mas o sniper meteu um triplo difícil (+3 PTS)!'
                  : 'Chegaste tarde ao closeout! O sniper cravou o triplo (+3 PTS)!'
              }, 'TRIPLO RIVAL!', '#DF2935');
            }
          }
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx, env.courtTheme);

        // Swing / live pass telegraph line from PG to sniper.
        if (phase === 'swing' || phase === 'pass_flight') {
          ctx.save();
          ctx.strokeStyle = phase === 'pass_flight' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255,255,255,0.22)';
          ctx.lineWidth = phase === 'pass_flight' ? 2.2 : 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(pg.x, pg.y);
          ctx.lineTo(sniper.x, sniper.y);
          ctx.stroke();
          ctx.restore();
        }

        // Top-left status.
        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 146, 20);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 146, 20);
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('🎯 CLOSEOUT 3PT · 3v3', 18, 18);

        var rTxt = phase === 'shooting'
          ? '🛡️ TOCA: ABAFAR!'
          : (phase === 'pump_fake'
            ? '🛑 FINTA! NÃO SALTES!'
            : (phase === 'pass_flight'
              ? '⚡ CORTA O PASSE!'
              : (phase === 'closeout'
                ? '🏃 FECHA O TRIPLO!'
                : (phase === 'drive' ? '⚠️ PASSOU-TE!' : (phase === 'shot_flight' ? '🎯 TRIPLO...' : '⚡ PASSE AO ATIRADOR!')))));
        var rBg = (phase === 'shooting') ? '#0284C7' : (phase === 'pump_fake' ? '#B45309' : (phase === 'pass_flight' ? '#F6AE2D' : 'rgba(15,23,34,0.88)'));
        ctx.fillStyle = rBg;
        ctx.fillRect(R.W - 142, 8, 130, 20);
        ctx.strokeStyle = '#0F1722'; ctx.strokeRect(R.W - 142, 8, 130, 20);
        ctx.fillStyle = (phase === 'pass_flight') ? '#0F1722' : '#FFFFFF';
        ctx.textAlign = 'right';
        ctx.fillText(rTxt, R.W - 17, 18);

        if (phase === 'shooting') {
          var sProg = R.clamp(phaseTimer / shotWindup, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(sniper.x, R.projectY(sniper.y, sniper.jumpZ), 15 + sProg * 19, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'pump_fake') {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(sniper.x, sniper.y, 17, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (phase === 'pass_flight') {
          ctx.strokeStyle = '#F6AE2D';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(passBall.x, R.projectY(passBall.y, passBall.z), 15, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'closeout') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.70)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(sniper.x, sniper.y, 19, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        drawTapPulse(ctx, me);

        R.drawPlayerSprite(ctx, pg.x, pg.y, '#DF2935', 'PG', 10.5, null, Math.atan2(sniper.y - pg.y, sniper.x - pg.x), pg.jumpZ);
        R.drawPlayerSprite(ctx, cutter.x, cutter.y, '#DF2935', 'A3', 10.5, null, Math.atan2(R.HOOP_Y - cutter.y, R.HOOP_X - cutter.x), cutter.jumpZ);
        R.drawPlayerSprite(ctx, sniper.x, sniper.y, '#DF2935', 'ATK', 11.5, (phase === 'shooting' || phase === 'pump_fake' || phase === 'closeout') ? '#38BDF8' : null, Math.atan2(R.HOOP_Y - sniper.y, R.HOOP_X - sniper.x), sniper.jumpZ);
        R.drawPlayerSprite(ctx, ajd1.x, ajd1.y, '#1D4ED8', 'AJD1', 9.5);
        R.drawPlayerSprite(ctx, ajd2.x, ajd2.y, '#1D4ED8', 'AJD2', 9.5);
        R.drawPlayerSprite(ctx, me.x, me.y, me.stumbleTimer > 0 ? '#64748B' : '#24A0ED', 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', Math.atan2(sniper.y - me.y, sniper.x - me.x), me.jumpZ);

        R.drawBasketAndBall(ctx, loose.getBall(currentBall()), netRipple, 0);
        loose.draw(ctx);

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
        } else if (!env.isFinished() && !loose.active()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 146, R.H - 24, 292, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ FECHAR O TRIPLO · TOCA P/ CONTESTAR (LÊ A FINTA!)', R.W / 2, R.H - 15);
        }
      },

      destroy: function () {
        loose.destroy();
        cleanupControls();
      }
    };
  }

  // =========================================================================
  // MODE 5: DEFENDER NO PICK & ROLL · 3v3 (Gesture-Only!)
  //   ATK comes off a live physical screen from SCR (who rolls to the rim),
  //   C3 spaces weakside and AJD plays drop coverage. TU navigates around
  //   SCR (clipping on contact) and taps to contest pull-up/drive or jump
  //   the pocket pass to the rolling big.
  // =========================================================================
  function createPnrDefense(env, R, canvas, ctx, audio, defSkill, speedSkill, pxPerM, atkSpdMult) {
    var loose = createLooseBallController(env, R);
    var side = Math.random() < 0.5 ? -1 : 1;
    var atk = {
      label: 'ATK', isDefender: false,
      x: R.clamp(R.HOOP_X + side * 56, 62, R.W - 62),
      y: R.clamp(R.HOOP_Y + 176, 228, 262),
      jumpZ: 0, blowByBoost: 1.0
    };
    var scr = {
      label: 'SCR', isDefender: false,
      x: R.clamp(R.HOOP_X + side * 78, 50, R.W - 50),
      y: R.clamp(R.HOOP_Y + 160, 210, 246),
      jumpZ: 0, screening: true, screenHold: 0
    };
    var me = {
      label: 'TU', isDefender: true,
      x: R.clamp(atk.x + (R.HOOP_X - atk.x) * 0.16, 44, R.W - 44),
      y: R.clamp(atk.y - 50, R.HOOP_Y + 90, 224),
      vx: 0, vy: 0, targetX: null, targetY: null,
      stumbleTimer: 0, clipTimer: 0, lungeFlash: 0, tapPulse: 0, jumpZ: 0, contestTimed: false,
      clipCooldown: 0
    };
    var screenPoint = {
      x: R.clamp(me.x - side * 12, 52, R.W - 52),
      y: R.clamp(me.y - 2, R.HOOP_Y + 76, 224)
    };
    var ajd = {
      label: 'AJD', isDefender: true,
      x: R.clamp(R.HOOP_X + side * 10, 70, R.W - 70),
      y: R.clamp(R.HOOP_Y + 80, 126, 168),
      jumpZ: 0
    };
    var c3 = {
      label: 'C3', isDefender: false,
      x: side > 0 ? 34 : R.W - 34,
      y: R.clamp(R.HOOP_Y + 86, R.HOOP_Y + 64, R.HOOP_Y + 114),
      jumpZ: 0
    };

    var phase = 'setup'; // 'setup' -> 'live' -> 'shooting' | 'drive' -> 'rim_gather' | 'pocket_pass' -> 'roll_finish' -> 'shot_flight'
    var phaseTimer = 0.48;
    var liveTimer = 0.72;
    var driveTimer = 0;
    var passDur = 0.30;
    var passBall = { x: atk.x, y: atk.y, z: 16, vx: 0, vy: 0, spin: 0 };
    var shotBall = null;
    var netRipple = 0;
    var feedbackText = '';
    var feedbackColor = '#DF2935';
    var feedbackTimer = 0;
    var foulFlash = 0;
    var dribblePhase = 0;
    var shotWindup = 0.56;
    var rollTargetX = R.clamp(R.HOOP_X + side * 26, 70, R.W - 70);
    var rollTargetY = R.HOOP_Y + 40;
    var offTargetX = R.clamp(R.HOOP_X - side * 22, 74, R.W - 74);
    var offTargetY = R.HOOP_Y + 104;

    function showFeedback(txt, col) {
      feedbackText = txt;
      feedbackColor = col || '#DF2935';
      feedbackTimer = 0.82;
    }

    function launchPassToRoll() {
      var pdx = scr.x - atk.x;
      var pdy = scr.y - atk.y;
      var pLen = Math.max(1, Math.hypot(pdx, pdy));
      var pSpd = 214 + (env.oppRating - 55) * 1.0;
      passBall.x = atk.x; passBall.y = atk.y; passBall.z = 18;
      passBall.vx = (pdx / pLen) * pSpd;
      passBall.vy = (pdy / pLen) * pSpd;
      passBall.spin = 0;
      passDur = Math.max(0.16, pLen / pSpd);
      phaseTimer = passDur;
      phase = 'pocket_pass';
      if (audio) audio.pass();
    }

    function startShot(fromObj, missProb, is3, context) {
      var willMiss = Math.random() < missProb;
      phase = 'shot_flight';
      var t = 0.68;
      var tx = R.HOOP_X + (willMiss ? (Math.random() > 0.5 ? 22 : -22) : 0);
      var ty = R.HOOP_Y + (willMiss ? 8 : 0);
      shotBall = {
        x: fromObj.x, y: fromObj.y, z: 26,
        vx: (tx - fromObj.x) / t,
        vy: (ty - fromObj.y) / t,
        vz: ((R.RIM_Z - 26) + 0.5 * R.GRAVITY * t * t) / t,
        spin: 0, willMiss: willMiss, is3: Boolean(is3), context: context || 'pullup', t: 0
      };
      if (audio) audio.pass();
    }

    function onSmartAction() {
      if (env.isFinished() || loose.active() || me.stumbleTimer > 0) return;
      var dAtk = R.dist(me.x, me.y, atk.x, atk.y);

      if (phase === 'pocket_pass') {
        me.lungeFlash = 0.26;
        var reach = 32 + (defSkill / 99) * 14;
        if (R.dist(me.x, me.y, passBall.x, passBall.y) <= reach) {
          defenseShake(env, 2.6, 0.12);
          R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 26);
          if (audio) audio.swish();
          loose.start('tip_pass', {
            x: passBall.x, y: passBall.y, z: passBall.z || 16,
            vx: passBall.vx * 0.25, vy: passBall.vy * 0.25, vz: 26
          }, [atk, scr, c3, ajd, me], {
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 1.02,
            triggersFastbreak: true,
            commentary: 'LESTE O POCKET PASS!! Saltaste na linha e intercetaste o passe para o roll!'
          }, 'POCKET PASS ROUBADO → 1v0!!', '#F6AE2D');
          return;
        }
        me.stumbleTimer = 0.62;
        showFeedback('PASSE PASSOU!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      if (phase === 'shooting') {
        me.jumpZ = 24;
        me.contestTimed = true;
        var blockReach = 38 + (defSkill / 99) * 12;
        var perfectTiming = phaseTimer >= 0.06 && phaseTimer <= 0.42;
        if (dAtk <= blockReach && perfectTiming) {
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, atk.x, R.projectY(atk.y, 26), '#F6AE2D', 28);
          if (audio) audio.block();
          loose.start('block', {
            x: atk.x, y: atk.y, z: 26,
            vx: (atk.x - me.x) * 0.3, vy: 20, vz: 28
          }, [atk, scr, c3, ajd, me], {
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: 1.04,
            triggersFastbreak: Math.random() < 0.40,
            commentary: 'ABAFÃO NO PULL-UP!! Desceste bem no P&R e negaste o lançamento!'
          }, 'ABAFÃO NO P&R!!', '#F6AE2D');
          return;
        }
        if (dAtk <= 56) {
          showFeedback('BOA CONTESTAÇÃO!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        showFeedback('FORA DE ALCANCE!', '#F59E0B');
        return;
      }

      if (phase === 'rim_gather' || phase === 'roll_finish') {
        var target = phase === 'rim_gather' ? atk : scr;
        var dT = R.dist(me.x, me.y, target.x, target.y);
        me.jumpZ = 26;
        me.contestTimed = true;
        var blockReach2 = 40 + (defSkill / 99) * 10;
        var perfectTiming2 = phaseTimer >= 0.05 && phaseTimer <= 0.40;
        if (dT <= blockReach2 && perfectTiming2) {
          defenseShake(env, 4.0, 0.16);
          R.spawnBurst(env.particles, target.x, R.projectY(target.y, 24), '#F6AE2D', 28);
          if (audio) audio.block();
          loose.start('block', {
            x: target.x, y: target.y, z: 24,
            vx: (target.x - me.x) * 0.3, vy: 18, vz: 28
          }, [atk, scr, c3, ajd, me], {
            success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, block: 1, rebound: 1, drive: 0, ratingDelta: phase === 'roll_finish' ? 1.08 : 1.0,
            triggersFastbreak: Math.random() < 0.42,
            commentary: phase === 'roll_finish'
              ? 'LESTE O ROLL!! Fechaste o pocket pass e abafaste o homem alto no aro!'
              : 'PROTEÇÃO DE ARO NO P&R!! Contestaste o drive no timing exato!'
          }, phase === 'roll_finish' ? 'ABAFÃO NO ROLL!!' : 'ABAFÃO NO DRIVE!!', '#F6AE2D');
          return;
        }
        if (dT <= 58) {
          showFeedback('BOA CONTESTAÇÃO!', '#2EAD4B');
          if (audio) audio.click();
          return;
        }
        me.stumbleTimer = 0.62;
        showFeedback('TARDE DEMAIS!', '#F59E0B');
        return;
      }

      if (phase === 'drive') {
        me.lungeFlash = 0.22;
        me.stumbleTimer = 0.62;
        showFeedback('SALTO CEDO!', '#DF2935');
        if (audio) audio.miss();
        return;
      }

      if (phase === 'setup' || phase === 'live') {
        me.lungeFlash = 0.22;
        if (dAtk <= 46) {
          var reachFoulProb = R.clamp(0.50 - (defSkill / 99) * 0.22, 0.26, 0.50);
          if (Math.random() < reachFoulProb) {
            foulFlash = 0.45;
            defenseShake(env, 3.0, 0.14);
            if (audio) audio.whistle();
            R.spawnBurst(env.particles, atk.x, atk.y, '#EF4444', 18);
            var inBonus = Boolean(env.inBonus || (typeof env.teamFoulsMy === 'number' && env.teamFoulsMy >= 4));
            if (inBonus) {
              var reachPts = rollOppFreeThrows(env.oppRating, 2);
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 0, drive: 0,
                oppPoints: reachPts, ftaOpp: 2, ftmOpp: reachPts, bonusFT: true,
                committedFoul: true, foulGuaranteed: true, foulType: 'reach_in',
                ratingDelta: -0.62,
                commentary: 'FALTA DE ROUBO EM BÓNUS NO P&R! O rival converte ' + reachPts + '/2 lances livres (+' + reachPts + ' PTS)!'
              }, 'FALTA DE ROUBO! (+' + reachPts + ' LIVRES)', '#DF2935');
            } else {
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 0, drive: 0,
                oppPoints: 0, ftaOpp: 0, ftmOpp: 0, bonusFT: false,
                committedFoul: true, foulGuaranteed: true, foulType: 'reach_in',
                ratingDelta: -0.62,
                commentary: 'FALTA DE ROUBO! Toco cedo no P&R — reposição lateral para o rival (fora do bónus).'
              }, 'FALTA DE ROUBO!', '#DF2935');
            }
            return;
          }
          me.stumbleTimer = 0.62;
          showFeedback('ROUBO FALHADO!', '#DF2935');
          if (audio) audio.miss();
          return;
        }
        me.stumbleTimer = 0.60;
        showFeedback('ESPERA O CORTE!', '#DF2935');
        if (audio) audio.miss();
        return;
      }
      me.lungeFlash = 0.2;
    }

    var cleanupControls = bindDefenseGestures(env, R, canvas, me, onSmartAction);

    function currentBall() {
      if (phase === 'shot_flight' && shotBall) return shotBall;
      if (phase === 'pocket_pass') return passBall;
      if (phase === 'shooting') {
        return { x: atk.x + 4, y: atk.y - 2, z: 26 + atk.jumpZ, spin: 0 };
      }
      if (phase === 'rim_gather') {
        return { x: atk.x + 8, y: atk.y - 2, z: 24 + atk.jumpZ, spin: 0 };
      }
      if (phase === 'roll_finish') {
        return { x: scr.x + 8, y: scr.y - 2, z: 24 + scr.jumpZ, spin: 0 };
      }
      return { x: atk.x + 10, y: atk.y - 3, z: Math.abs(Math.sin(dribblePhase)) * 10 + 4, spin: dribblePhase };
    }

    return {
      update: function (dt) {
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (me.stumbleTimer > 0) me.stumbleTimer = Math.max(0, me.stumbleTimer - dt);
        if (me.lungeFlash > 0) me.lungeFlash = Math.max(0, me.lungeFlash - dt);
        if (me.tapPulse > 0) me.tapPulse = Math.max(0, me.tapPulse - dt);
        if (me.jumpZ > 0) me.jumpZ = Math.max(0, me.jumpZ - dt * 40);
        if (me.clipCooldown > 0) me.clipCooldown = Math.max(0, me.clipCooldown - dt);
        if (atk.jumpZ > 0 && phase !== 'shooting' && phase !== 'rim_gather') atk.jumpZ = Math.max(0, atk.jumpZ - dt * 36);
        if (scr.jumpZ > 0 && phase !== 'roll_finish') scr.jumpZ = Math.max(0, scr.jumpZ - dt * 36);

        if (loose.update(dt)) return;
        if (env.isFinished()) return;

        var timeScale = (phase === 'shooting' || phase === 'rim_gather' || phase === 'roll_finish' || phase === 'pocket_pass')
          ? 0.64
          : (phase === 'drive' ? 0.80 : 1.0);
        var effDt = dt * timeScale;

        if (env.setPadCue) {
          if (me.stumbleTimer > 0) env.setPadCue('stumble', 'DESEQUILIBRADO...');
          else if (phase === 'pocket_pass') env.setPadCue('steal', '⚡ TOCA AGORA: POCKET PASS!');
          else if (phase === 'shooting' || phase === 'rim_gather' || phase === 'roll_finish') env.setPadCue('contest', '🛡️ TOCA AGORA: CONTESTAR / ABAFAR!');
          else if (phase === 'drive') env.setPadCue('contest', '🏃 CONTÉM O DRIVE!');
          else env.setPadCue('idle', 'ARRASTA: PASSAR O BLOQUEIO · TOCA: CONTESTAR / ROUBAR');
        }

        moveDefender(me, speedSkill, defSkill, env.energyFactor, dt * (timeScale < 1 ? 0.84 : 1.0), R, audio);
        dribblePhase += effDt * 14;

        // AJD drop coverage: sinks cleanly toward the rim opposite the ball-handler's pull-up pocket.
        var ajdY = (phase === 'setup') ? R.clamp(R.HOOP_Y + 78, 124, 166) : R.clamp(R.HOOP_Y + 44, 102, 138);
        var ajdX = R.clamp(R.HOOP_X + side * 2 + (atk.x - R.HOOP_X) * 0.08, 70, R.W - 70);
        moveActorToward(R, ajd, ajdX, ajdY, 54 * atkSpdMult, effDt, R.HOOP_Y + 32, 190);

        if (phase === 'setup') {
          moveActorToward(R, scr, screenPoint.x, screenPoint.y, 98 * atkSpdMult, effDt, R.HOOP_Y + 52, 244);
          // physical screen clip check while navigating around SCR (at non-overlapping 25.5px radius!)
          var dScr = R.dist(me.x, me.y, scr.x, scr.y);
          if (dScr < 25.5 && scr.screening) {
            me.clipTimer = Math.max(me.clipTimer, 0.30);
            if (me.clipCooldown <= 0) {
              showFeedback('TELA DE SCR! CONTORNA!', '#F59E0B');
              defenseSqueak(audio);
              me.clipCooldown = 0.65;
            }
            var pdx1 = me.x - scr.x, pdy1 = me.y - scr.y;
            var pd1 = Math.max(1, Math.hypot(pdx1, pdy1));
            me.x = R.clamp(scr.x + (pdx1 / pd1) * 26.0, 26, R.W - 26);
            me.y = R.clamp(scr.y + (pdy1 / pd1) * 26.0, R.HOOP_Y + 20, R.HALFCOURT_Y - 18);
          }
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            phase = 'live';
            liveTimer = 0.72;
            scr.screenHold = 0.22;
            scr.screening = true;
            defenseSqueak(audio);
            if (audio) audio.click();
          }
        } else if (phase === 'live') {
          if (scr.screenHold > 0) {
            moveActorToward(R, scr, screenPoint.x, screenPoint.y, 98 * atkSpdMult, effDt, R.HOOP_Y + 52, 244);
            scr.screenHold = Math.max(0, scr.screenHold - effDt);
            if (scr.screenHold <= 0) {
              scr.screening = false;
              defenseSqueak(audio);
            }
            var dScr2 = R.dist(me.x, me.y, scr.x, scr.y);
            if (dScr2 < 25.5 && scr.screening) {
              me.clipTimer = Math.max(me.clipTimer, 0.30);
              if (me.clipCooldown <= 0) {
                showFeedback('TELA DE SCR! CONTORNA!', '#F59E0B');
                defenseSqueak(audio);
                me.clipCooldown = 0.65;
              }
              var pdx2 = me.x - scr.x, pdy2 = me.y - scr.y;
              var pd2 = Math.max(1, Math.hypot(pdx2, pdy2));
              me.x = R.clamp(scr.x + (pdx2 / pd2) * 26.0, 26, R.W - 26);
              me.y = R.clamp(scr.y + (pdy2 / pd2) * 26.0, R.HOOP_Y + 20, R.HALFCOURT_Y - 18);
            }
          } else {
            // SCR rolls hard to the rim!
            moveActorToward(R, scr, rollTargetX, rollTargetY, 80 * atkSpdMult, effDt, R.HOOP_Y + 28, R.HALFCOURT_Y - 24);
          }
          // ATK comes off the screen toward the pull-up/drive pocket.
          moveActorToward(R, atk, offTargetX, offTargetY, (112 + (env.oppRating - 55) * 0.9) * atkSpdMult, effDt, R.HOOP_Y + 58, R.HALFCOURT_Y - 22);
          liveTimer -= effDt;
          if (liveTimer <= 0 || R.dist(atk.x, atk.y, offTargetX, offTargetY) < 13) {
            var dMe = R.dist(me.x, me.y, atk.x, atk.y);
            var roll = Math.random();
            var pick;
            if (dMe > 54 && roll < 0.55) pick = 'pullup';
            else if (roll < 0.36) pick = 'pullup';
            else if (roll < 0.70) pick = 'drive';
            else pick = 'pocket';
            if (pick === 'pullup') {
              phase = 'shooting';
              phaseTimer = shotWindup;
              atk.jumpZ = 22;
              if (audio) audio.click();
            } else if (pick === 'drive') {
              phase = 'drive';
              driveTimer = 0.56;
              atk.blowByBoost = 1.3;
              defenseSqueak(audio);
              if (audio) audio.click();
            } else {
              launchPassToRoll();
            }
          }
        } else if (phase === 'shooting') {
          var shootProg = 1 - (phaseTimer / shotWindup);
          atk.jumpZ = 14 + Math.sin(R.clamp(shootProg, 0, 1) * Math.PI * 0.85) * 14;
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dF = R.dist(me.x, me.y, atk.x, atk.y);
            var q = (me.contestTimed && dF < 58) ? 'great' : (me.stumbleTimer <= 0 && dF < 42 ? 'light' : 'open');
            var missP = q === 'great'
              ? R.clamp(0.80 + (defSkill - env.oppRating) * 0.003, 0.68, 0.90)
              : (q === 'light' ? 0.44 : 0.16);
            startShot(atk, missP, is3PointSpot(R, atk.x, atk.y), 'pullup');
          }
        } else if (phase === 'drive') {
          driveTimer -= effDt;
          moveActorToward(R, atk, R.HOOP_X + side * 4, R.HOOP_Y + 28, (158 + (env.oppRating - 50) * 1.5) * atkSpdMult * (atk.blowByBoost || 1.0), effDt, R.HOOP_Y + 24, R.HALFCOURT_Y - 20);
          moveActorToward(R, scr, rollTargetX, rollTargetY, 82 * atkSpdMult, effDt, R.HOOP_Y + 28, R.HALFCOURT_Y - 24);
          if (driveTimer <= 0 || R.dist(atk.x, atk.y, R.HOOP_X, R.HOOP_Y) < 50) {
            phase = 'rim_gather';
            phaseTimer = 0.50;
            atk.jumpZ = 22;
            if (audio) audio.click();
          }
        } else if (phase === 'rim_gather') {
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dRim = R.dist(me.x, me.y, atk.x, atk.y);
            var missRim = (me.contestTimed && dRim < 58) ? 0.82 : (dRim < 40 ? 0.42 : 0.12);
            startShot(atk, missRim, false, 'drive');
          }
        } else if (phase === 'pocket_pass') {
          passBall.x += passBall.vx * effDt;
          passBall.y += passBall.vy * effDt;
          passBall.spin += effDt * 14;
          phaseTimer -= effDt;
          var pProg = R.clamp(1 - phaseTimer / Math.max(0.01, passDur), 0, 1);
          passBall.z = 16 + Math.sin(pProg * Math.PI) * 12;
          // Automatic tip if you're sitting in the pocket-pass lane.
          if (me.stumbleTimer <= 0 && R.dist(me.x, me.y, passBall.x, passBall.y) < 17) {
            defenseShake(env, 2.6, 0.12);
            R.spawnBurst(env.particles, passBall.x, passBall.y, '#F6AE2D', 24);
            if (audio) audio.swish();
            loose.start('tip_pass', {
              x: passBall.x, y: passBall.y, z: passBall.z || 16,
              vx: passBall.vx * 0.25, vy: passBall.vy * 0.25, vz: 26
            }, [atk, scr, c3, ajd, me], {
              success: true, quality: 'perfect', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 1, block: 0, rebound: 0, drive: 0, ratingDelta: 1.0,
              triggersFastbreak: true,
              commentary: 'INTERCETASTE O POCKET PASS!! Antecipaste a linha e saíste em contra-ataque!'
            }, 'POCKET PASS ROUBADO → 1v0!!', '#F6AE2D');
            return;
          }
          if (phaseTimer <= 0 || R.dist(passBall.x, passBall.y, scr.x, scr.y) < 18) {
            phase = 'roll_finish';
            phaseTimer = 0.50;
            scr.jumpZ = 20;
            if (audio) audio.click();
          }
        } else if (phase === 'roll_finish') {
          phaseTimer -= effDt;
          if (phaseTimer <= 0) {
            var dRoll = R.dist(me.x, me.y, scr.x, scr.y);
            var missRoll = (me.contestTimed && dRoll < 58) ? 0.82 : (dRoll < 40 ? 0.42 : 0.14);
            startShot(scr, missRoll, false, 'roll');
          }
        } else if (phase === 'shot_flight' && shotBall) {
          shotBall.t += dt;
          shotBall.x += shotBall.vx * dt;
          shotBall.y += shotBall.vy * dt;
          shotBall.vz -= R.GRAVITY * dt;
          shotBall.z = Math.max(0, shotBall.z + shotBall.vz * dt);
          shotBall.spin += dt * 10;
          if (shotBall.t >= 0.68) {
            if (shotBall.willMiss) {
              if (audio) audio.rimHit();
              loose.start('rim_miss', {
                x: shotBall.x, y: shotBall.y, z: Math.max(0, shotBall.z),
                vx: shotBall.vx * 0.22, vy: shotBall.vy * 0.22 + 16, vz: 26
              }, [atk, scr, c3, ajd, me], {
                success: true, quality: 'good', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, block: 0, rebound: 1, drive: 0, ratingDelta: 0.80,
                commentary: 'DEFESA DE PICK & ROLL! Forçaste o erro e ganhaste o ressalto!'
              }, 'STOP NO P&R!', '#2EAD4B');
              return;
            }
            netRipple = 1.0;
            if (audio) audio.swish();
            var ptsOpp = shotBall.is3 ? 3 : 2;
            var makeCommentary = shotBall.context === 'roll'
              ? 'POCKET PASS LETAL! O roll man finalizou no aro (+' + ptsOpp + ' PTS)!'
              : (shotBall.context === 'drive'
                ? 'Drive forte após o P&R — o rival finalizou no aro (+' + ptsOpp + ' PTS)!'
                : 'O ball-handler saiu do bloqueio e cravou o pull-up (+' + ptsOpp + ' PTS)!');
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, block: 0, rebound: 0, drive: 0,
              oppPoints: ptsOpp,
              ratingDelta: me.contestTimed ? -0.24 : -0.48,
              commentary: makeCommentary
            }, shotBall.is3 ? 'TRIPLO RIVAL!' : 'CESTO RIVAL!', '#DF2935');
          }
        }
        if (R.resolvePlayerSpacing && phase !== 'shot_flight') {
          R.resolvePlayerSpacing(
            [
              { ref: me, r: 12, pinned: true },
              { ref: c3, r: 10.5, pinned: true },
              { ref: scr, r: 11.5, pinned: Boolean(scr.screening && (phase === 'setup' || phase === 'live')) },
              { ref: atk, r: 11.5, pinned: false },
              { ref: ajd, r: 10, pinned: false }
            ],
            { passes: 3, pad: 3.0, minDist: 25.0, minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 22, maxY: R.HALFCOURT_Y - 14 }
          );
        }
      },

      draw: function () {
        R.drawHalfCourt(ctx, env.courtTheme);

        // Screen marker around SCR while the screen is live.
        if (scr.screening && (phase === 'setup' || phase === 'live')) {
          ctx.save();
          ctx.strokeStyle = 'rgba(246, 174, 45, 0.75)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(scr.x, scr.y, 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('🧱 ECRÃ', scr.x, Math.max(34, scr.y - 27));
          ctx.restore();
        }

        // Pocket pass lane telegraph.
        if (phase === 'pocket_pass') {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(atk.x, atk.y);
          ctx.lineTo(scr.x, scr.y);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 146, 20);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 146, 20);
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('🧱 PICK & ROLL · 3v3', 18, 18);

        var rTxt = phase === 'shooting'
          ? '🛡️ TOCA: CONTESTAR!'
          : (phase === 'rim_gather' || phase === 'roll_finish'
            ? '🛡️ TOCA: ABAFAR!'
            : (phase === 'pocket_pass'
              ? '⚡ TOCA: POCKET PASS!'
              : (phase === 'drive'
                ? '⚠️ CONTÉM O DRIVE!'
                : (phase === 'shot_flight' ? '🎯 LANÇAMENTO...' : '🧱 CONTORNA O SCR!'))));
        var rBg = (phase === 'shooting') ? '#0284C7'
          : (phase === 'rim_gather' || phase === 'roll_finish' ? '#0284C7'
            : (phase === 'pocket_pass' ? '#F6AE2D' : 'rgba(15,23,34,0.88)'));
        ctx.fillStyle = rBg;
        ctx.fillRect(R.W - 142, 8, 130, 20);
        ctx.strokeStyle = '#0F1722'; ctx.strokeRect(R.W - 142, 8, 130, 20);
        ctx.fillStyle = phase === 'pocket_pass' ? '#0F1722' : '#FFFFFF';
        ctx.textAlign = 'right';
        ctx.fillText(rTxt, R.W - 17, 18);

        if (phase === 'shooting') {
          var sProg = R.clamp(phaseTimer / shotWindup, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(atk.x, R.projectY(atk.y, atk.jumpZ), 15 + sProg * 19, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'rim_gather') {
          var rProg = R.clamp(phaseTimer / 0.50, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(atk.x, R.projectY(atk.y, atk.jumpZ), 15 + rProg * 18, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'roll_finish') {
          var rfProg = R.clamp(phaseTimer / 0.50, 0, 1);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(scr.x, R.projectY(scr.y, scr.jumpZ), 15 + rfProg * 18, 0, Math.PI * 2);
          ctx.stroke();
        } else if (phase === 'pocket_pass') {
          ctx.strokeStyle = '#F6AE2D';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(passBall.x, R.projectY(passBall.y, passBall.z), 15, 0, Math.PI * 2);
          ctx.stroke();
        }

        drawTapPulse(ctx, me);

        R.drawPlayerSprite(ctx, c3.x, c3.y, '#DF2935', 'C3', 10.5, null, Math.atan2(R.HOOP_Y - c3.y, R.HOOP_X - c3.x));
        R.drawPlayerSprite(ctx, ajd.x, ajd.y, '#1D4ED8', 'AJD', 10);
        R.drawPlayerSprite(ctx, scr.x, scr.y, '#DF2935', 'SCR', 11.5, (scr.screening && (phase === 'setup' || phase === 'live')) ? '#F6AE2D' : null, Math.atan2(R.HOOP_Y - scr.y, R.HOOP_X - scr.x), scr.jumpZ);
        R.drawPlayerSprite(ctx, atk.x, atk.y, '#DF2935', 'ATK', 11.5, (phase === 'shooting' || phase === 'rim_gather' || phase === 'drive') ? '#38BDF8' : null, Math.atan2(R.HOOP_Y - atk.y, R.HOOP_X - atk.x), atk.jumpZ);
        R.drawPlayerSprite(ctx, me.x, me.y, me.stumbleTimer > 0 ? '#64748B' : (me.clipTimer > 0 ? '#94A3B8' : '#24A0ED'), 'TU', 12, me.lungeFlash > 0 ? '#F6AE2D' : '#FFFFFF', Math.atan2(atk.y - me.y, atk.x - me.x), me.jumpZ);

        R.drawBasketAndBall(ctx, loose.getBall(currentBall()), netRipple, 0);
        loose.draw(ctx);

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
        } else if (!env.isFinished() && !loose.active()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 146, R.H - 24, 292, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('ARRASTA P/ PASSAR O BLOQUEIO · TOCA P/ CONTESTAR / ROUBAR!', R.W / 2, R.H - 15);
        }
      },

      destroy: function () {
        loose.destroy();
        cleanupControls();
      }
    };
  }
})(window.NSB);
