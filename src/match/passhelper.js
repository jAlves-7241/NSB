(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * SHARED PASSING, BOUNCE-PASS, ALLEY-OOP & ASSIST FINISH HELPER
   * =========================================================================
   * Powers rich pass visuals and real animated Catch-and-Finish sequences
   * across passingMode.js, mixedAttackMode.js, and trainingDrill.js:
   * - Teammate cut-direction arrows + pulsing aerial ★ ALLEY halo
   * - Motion ribbon trails behind flying passes + parquet bounce ripples
   * - 3 Pass Styles controlled by the Mini-Ball:
   *     * spinY < -0.22 -> ⬇ PASSE PICADO (real floor bounce + parquet ring!)
   *     * spinY >  0.22 -> ★ LOB / ALLEY-OOP (high arc clearing defenders!)
   *     * middle        -> ➡ PASSE DIRETO (crisp fast chest pass)
   * - Live animated teammate finishes after catch:
   *     * alley_oop       : Teammate leaps mid-air to rim height, snags lob, slams dunk + shockwave + micro-shake!
   *     * layup           : Teammate glides to hoop, leaps, lays it smoothly off glass / through net!
   *     * catch_and_shoot : Teammate rises on perimeter/wing (Drive & Kick!) and drains a real 2.5D parabolic jumper!
   */

  var CANCEL_PULL_RADIUS = 18;
  var CANCEL_MOVED_MIN = 20;

  var PASS_STYLES = {
    bounce: { id: 'bounce', label: '⬇ PASSE PICADO', shortLabel: '⬇ PICADO', color: '#38BDF8' },
    lob: { id: 'lob', label: '★ LOB / ALLEY-OOP', shortLabel: '★ LOB', color: '#F6AE2D' },
    chest: { id: 'chest', label: '➡ PASSE DIRETO', shortLabel: '➡ DIRETO', color: '#2EAD4B' }
  };

  function getPassStyle(spinYOrId) {
    if (typeof spinYOrId === 'string' && PASS_STYLES[spinYOrId]) {
      return PASS_STYLES[spinYOrId];
    }
    var spinY = typeof spinYOrId === 'number' ? spinYOrId : 0;
    if (spinY < -0.22) return PASS_STYLES.bounce;
    if (spinY > 0.22) return PASS_STYLES.lob;
    return PASS_STYLES.chest;
  }

  function isCancelZone(dx, dy, movedDist) {
    var pullLen = Math.hypot(dx || 0, dy || 0);
    return (movedDist || 0) >= CANCEL_MOVED_MIN && pullLen < CANCEL_PULL_RADIUS;
  }

  function drawCancelCue(ctx, anchorX, anchorY) {
    var R = NSB.match.renderer;
    var x = R.clamp(anchorX, 42, R.W - 42);
    var y = R.clamp(anchorY, 34, R.H - 36);
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(x, y, CANCEL_PULL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    var py = Math.max(20, y - 30);
    ctx.fillStyle = 'rgba(15, 23, 34, 0.92)';
    ctx.fillRect(x - 44, py - 9, 88, 18);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 44, py - 9, 88, 18);
    ctx.fillStyle = '#FCA5A5';
    ctx.font = 'bold 8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕ CANCELAR', x, py);
    ctx.restore();
  }

  function teammateAimDot(origin, dirX, dirY, tm) {
    var R = NSB.match.renderer;
    var rawX = tm.x - origin.x;
    var rawY = tm.y - origin.y;
    var rawLen = Math.max(1, Math.hypot(rawX, rawY));
    var rawDot = dirX * (rawX / rawLen) + dirY * (rawY / rawLen);

    var leadX = R.clamp(tm.x + (tm.vx || 0) * 0.18, 18, R.W - 18) - origin.x;
    var leadY = R.clamp(tm.y + (tm.vy || 0) * 0.18, R.BASELINE_Y + 6, R.H - 18) - origin.y;
    var leadLen = Math.max(1, Math.hypot(leadX, leadY));
    var leadDot = dirX * (leadX / leadLen) + dirY * (leadY / leadLen);

    return Math.max(rawDot, leadDot);
  }

  function findPassTarget(origin, dirX, dirY, teammates, prevTargetTm) {
    var list = teammates || [];
    var bestTm = null;
    var bestScore = 0.84; // ~33° cone for pass-only modes
    for (var i = 0; i < list.length; i++) {
      var tm = list[i];
      if (!tm) continue;
      var dot = teammateAimDot(origin, dirX, dirY, tm);
      var bonus = (prevTargetTm && prevTargetTm === tm) ? 0.015 : 0;
      if (dot + bonus > bestScore) {
        bestScore = dot + bonus;
        bestTm = tm;
      }
    }
    return bestTm;
  }

  function classifyShotOrPass(origin, dirX, dirY, teammates, prevIntent, prevTargetTm) {
    var R = NSB.match.renderer;
    var list = teammates || [];
    if (!list.length) return null;

    var toHX = R.HOOP_X - origin.x;
    var toHY = R.HOOP_Y - origin.y;
    var hLen = Math.max(1, Math.hypot(toHX, toHY));
    var hoopDot = dirX * (toHX / hLen) + dirY * (toHY / hLen);

    var bestTm = null;
    var bestDot = 0.87; // ~29.5° cone
    var bestStickyScore = -1;

    for (var i = 0; i < list.length; i++) {
      var tm = list[i];
      if (!tm) continue;
      var dot = teammateAimDot(origin, dirX, dirY, tm);
      var sticky = (prevIntent === 'pass' && prevTargetTm === tm) ? 0.018 : 0;
      if (dot >= (0.87 - sticky) && (dot + sticky) > bestStickyScore) {
        bestStickyScore = dot + sticky;
        bestDot = dot;
        bestTm = tm;
      }
    }

    if (!bestTm) return null;

    // Anti-hijack protection: never steal a clear straight-at-the-rim shot!
    var requiredEdge;
    if (hoopDot >= 0.965) {
      requiredEdge = 0.018;
    } else if (prevIntent === 'pass' && prevTargetTm === bestTm) {
      requiredEdge = -0.012;
    } else if (prevIntent === 'shoot') {
      requiredEdge = 0.018;
    } else {
      requiredEdge = 0.008;
    }

    return (bestDot > hoopDot + requiredEdge) ? bestTm : null;
  }

  function pickAutoPassStyle(origin, dirX, dirY, pullLen, teammates, defenders, targetTm) {
    var R = NSB.match.renderer;
    var tm = targetTm || findPassTarget(origin, dirX, dirY, teammates, null);
    var ox = origin.x;
    var oy = origin.y;
    var segLen;
    var ux = dirX;
    var uy = dirY;

    if (tm) {
      var leadX = R.clamp(tm.x + (tm.vx || 0) * 0.22, 18, R.W - 18);
      var leadY = R.clamp(tm.y + (tm.vy || 0) * 0.22, R.BASELINE_Y + 6, R.H - 18);
      var tx = leadX - ox;
      var ty = leadY - oy;
      segLen = Math.max(24, Math.hypot(tx, ty));
      ux = tx / segLen;
      uy = ty / segLen;
    } else {
      segLen = R.clamp(pullLen * 1.9, 60, 210);
    }

    var defs = defenders || [];
    var blockCount = 0;
    var nearPasserBlock = false;
    var tightLaneBlock = false;

    for (var i = 0; i < defs.length; i++) {
      var df = defs[i];
      if (!df || df.beaten) continue;
      var dfX = typeof df.curX === 'number' ? df.curX : df.x;
      var dfY = typeof df.curY === 'number' ? df.curY : df.y;
      var rx = dfX - ox;
      var ry = dfY - oy;
      var proj = rx * ux + ry * uy;
      if (proj < 10 || proj > segLen - 6) continue;
      var perp = Math.abs(rx * (-uy) + ry * ux);
      if (perp < 22) {
        blockCount += 1;
        if (proj / segLen < 0.45) nearPasserBlock = true;
        if (perp < 16) tightLaneBlock = true;
      }
    }

    var distTmHoop = tm ? R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y) : 999;

    // 1. Alley-Oop / Lob: cutting ★ teammate near rim, explicit alley_oop receiver, or double-team blocking the pass lane
    if (tm && tm.onReceive === 'alley_oop' && distTmHoop < 155) {
      return PASS_STYLES.lob;
    }
    if (tm && tm.alley && distTmHoop < 135 && (blockCount >= 1 || segLen > 88)) {
      return PASS_STYLES.lob;
    }
    if (blockCount >= 2 && distTmHoop < 160) {
      return PASS_STYLES.lob;
    }

    // 2. Bounce Pass: single defender crowding the passing corridor
    if (blockCount >= 1 || nearPasserBlock || tightLaneBlock) {
      return PASS_STYLES.bounce;
    }

    // 3. Chest Pass: clean open corridor -> fastest crisp delivery
    return PASS_STYLES.chest;
  }

  function computePassLaunch(dx, dy, spinYOrStyle, maxPull) {
    var R = NSB.match.renderer;
    var px = -dx, py = -dy;
    var rawLen = Math.hypot(px, py);
    if (rawLen < CANCEL_PULL_RADIUS) return null;
    var len = R.clamp(rawLen, 0, maxPull || 140);

    var dirX = px / rawLen;
    var dirY = py / rawLen;
    var style = getPassStyle(spinYOrStyle);
    var spinY = typeof spinYOrStyle === 'number' ? spinYOrStyle : (style.id === 'lob' ? 0.52 : (style.id === 'bounce' ? -0.5 : 0));

    if (style.id === 'bounce') {
      var bSpd = 215 * (len / 80);
      return {
        style: style,
        isLob: false,
        isBounce: true,
        vx: dirX * bSpd,
        vy: dirY * bSpd,
        vz: -52,
        gravityMult: 0.72,
        canBounce: true,
        power: R.clamp(len / 120, 0, 1)
      };
    }

    if (style.id === 'lob') {
      var lSpd = 174 * (len / 80);
      var lVz = 132 + Math.max(0, spinY - 0.22) * 50;
      return {
        style: style,
        isLob: true,
        isBounce: false,
        vx: dirX * lSpd,
        vy: dirY * lSpd,
        vz: lVz,
        gravityMult: 0.86,
        canBounce: false,
        power: R.clamp(len / 120, 0, 1)
      };
    }

    var cSpd = 225 * (len / 80);
    return {
      style: style,
      isLob: false,
      isBounce: false,
      vx: dirX * cSpd,
      vy: dirY * cSpd,
      vz: 46 + spinY * 35,
      gravityMult: 0.85,
      canBounce: false,
      power: R.clamp(len / 120, 0, 1)
    };
  }

  function computeAutoPassLaunch(origin, dx, dy, teammates, defenders, maxPull, targetTmOverride, prevTargetTm) {
    var R = NSB.match.renderer;
    var px = -dx, py = -dy;
    var rawLen = Math.hypot(px, py);
    if (rawLen < CANCEL_PULL_RADIUS) return null;
    var len = R.clamp(rawLen, 0, maxPull || 140);

    var dirX = px / rawLen;
    var dirY = py / rawLen;
    var tm = targetTmOverride || findPassTarget(origin, dirX, dirY, teammates, prevTargetTm);
    var style = pickAutoPassStyle(origin, dirX, dirY, len, teammates, defenders, tm);
    var launch = computePassLaunch(dx, dy, style.id, maxPull);
    if (!launch) return null;
    launch.targetTm = tm;
    launch.auto = true;
    return launch;
  }

  function drawIntentReticle(ctx, intent, targetTm, passStyle, ts) {
    var R = NSB.match.renderer;
    var now = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
    var pulse = 1 + Math.sin(now * 0.012) * 0.1;

    ctx.save();
    if (intent === 'pass' && targetTm) {
      var col = (passStyle && passStyle.color) || '#2EAD4B';
      var r = 17 * pulse;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(targetTm.x, targetTm.y, r, 0, Math.PI * 2);
      ctx.stroke();

      var tag = (passStyle && passStyle.shortLabel) || 'PASSE';
      var ty = Math.max(20, targetTm.y - 25);
      ctx.fillStyle = 'rgba(15, 23, 34, 0.9)';
      ctx.fillRect(targetTm.x - 28, ty - 7.5, 56, 15);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(targetTm.x - 28, ty - 7.5, 56, 15);
      ctx.fillStyle = col;
      ctx.font = 'bold 7px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, targetTm.x, ty);
    } else if (intent === 'shoot') {
      var hy = R.projectY(R.HOOP_Y, R.RIM_Z);
      var hr = 14 * pulse;
      ctx.strokeStyle = '#F26419';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(R.HOOP_X, hy, hr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function pushTrail(trail, ball) {
    if (!ball) return;
    trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 1.0 });
    if (trail.length > 16) trail.shift();
  }

  function resolveReceivePlan(tm, ball, opts) {
    var R = NSB.match.renderer;
    opts = opts || {};
    var dHoop = R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y);
    var pref = (tm && tm.onReceive) || 'auto';
    var catchZ = typeof opts.catchZ === 'number' ? opts.catchZ : (ball ? (ball.z || 0) : 16);
    var hasBounced = Boolean(opts.isBouncePass || (ball && ball.hasBounced));
    var isPutback = Boolean(opts.isPutback || (ball && ((ball.rimHits || 0) > 0 || ball.banked)));
    var isAerial = !hasBounced && (catchZ >= 22 || Boolean(opts.isAlleyOop) || (ball && (ball.styleId === 'lob' || (ball.peakZ || 0) >= 34)));
    var isThree = (typeof R.isBehindThreePointLine === 'function')
      ? R.isBehindThreePointLine(tm.x, tm.y)
      : (dHoop >= 140);

    if (pref === 'shoot') {
      return { kind: 'catch_and_shoot', points: isThree ? 3 : 2, isAlleyOop: false, isPutback: false };
    }
    if (pref === 'drive_dunk') {
      if (isAerial && dHoop < 92) {
        return { kind: 'alley_oop', points: 2, isAlleyOop: true, isPutback: isPutback };
      }
      return { kind: 'drive_dunk', points: 2, isAlleyOop: false, isPutback: isPutback };
    }
    if (pref === 'drive_layup') {
      return { kind: 'layup', points: 2, isAlleyOop: false, isPutback: false };
    }
    if (pref === 'alley_oop') {
      if (isAerial && dHoop < 128) {
        return { kind: 'alley_oop', points: 2, isAlleyOop: true, isPutback: isPutback };
      }
      // Received off-position or low -> keep driving smoothly to the basket to dunk!
      return { kind: 'drive_dunk', points: 2, isAlleyOop: false, isPutback: isPutback };
    }

    // 'auto' — outcome-driven default (compatible with all stock plays + smart off-target lob grabs!)
    if (opts.isAlleyOop && dHoop < 130) {
      return { kind: 'alley_oop', points: 2, isAlleyOop: true, isPutback: isPutback };
    }
    if (isAerial && dHoop < 125 && (tm.alley || dHoop < 90 || isPutback)) {
      return { kind: 'alley_oop', points: 2, isAlleyOop: true, isPutback: isPutback };
    }
    if (dHoop < 112) {
      return { kind: tm.alley ? 'drive_dunk' : 'layup', points: 2, isAlleyOop: false, isPutback: isPutback };
    }
    return { kind: 'catch_and_shoot', points: isThree ? 3 : 2, isAlleyOop: false, isPutback: false };
  }

  function classifyCatch(tm, ball) {
    var plan = resolveReceivePlan(tm, ball, {});
    return { kind: plan.kind, points: plan.points };
  }

  function predictRimCrossing(ball, gravityMult) {
    var R = NSB.match.renderer;
    var g = R.GRAVITY * (typeof gravityMult === 'number' && gravityMult > 0 ? gravityMult : (ball.gravityMult || 1.0));
    var z0 = typeof ball.z === 'number' ? ball.z : 16;
    var vz0 = typeof ball.vz === 'number' ? ball.vz : 0;
    var disc = vz0 * vz0 + 2 * g * (z0 - R.RIM_Z);
    if (disc < 0) {
      return { willCross: false, tRim: -1, x: ball.x, y: ball.y, distToHoop: 999, isSwishBound: false };
    }
    var tRim = (vz0 + Math.sqrt(disc)) / g;
    if (tRim <= 0) {
      return { willCross: false, tRim: -1, x: ball.x, y: ball.y, distToHoop: 999, isSwishBound: false };
    }
    var rx = ball.x + (ball.vx || 0) * tRim;
    var ry = ball.y + (ball.vy || 0) * tRim;
    var dHoop = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
    var isSwishBound = (dHoop <= 13.5 && !(ball.rimHits > 0));
    return { willCross: true, tRim: tRim, x: rx, y: ry, distToHoop: dHoop, isSwishBound: isSwishBound };
  }

  function predictBallSpot(ball, gravityMult, targetZ) {
    var R = NSB.match.renderer;
    var g = R.GRAVITY * (typeof gravityMult === 'number' && gravityMult > 0 ? gravityMult : (ball.gravityMult || 1.0));
    var z0 = typeof ball.z === 'number' ? ball.z : 16;
    var vz0 = typeof ball.vz === 'number' ? ball.vz : 0;
    var tz = typeof targetZ === 'number' ? targetZ : 16;
    var t = 0.22;
    var disc = vz0 * vz0 + 2 * g * (z0 - tz);
    if (disc >= 0) {
      var tDown = (vz0 + Math.sqrt(disc)) / g;
      if (tDown > 0.03) t = R.clamp(tDown, 0.04, 0.85);
      else t = 0.06;
    } else {
      // Ball peaks below targetZ -> meet at apex or soon
      t = R.clamp(vz0 > 0 ? (vz0 / g) : 0.14, 0.04, 0.60);
    }
    return {
      t: t,
      x: R.clamp(ball.x + (ball.vx || 0) * t, 20, R.W - 20),
      y: R.clamp(ball.y + (ball.vy || 0) * t, R.BASELINE_Y + 14, R.HALFCOURT_Y - 12),
      z: Math.max(0, z0 + vz0 * t - 0.5 * g * t * t)
    };
  }

  function updateTeammatePursuit(teammates, ball, dt, opts) {
    var R = NSB.match.renderer;
    if (!teammates || !teammates.length || !ball || !ball.flying || ball.scored) return null;
    opts = opts || {};
    var flightT = typeof ball.flightTime === 'number' ? ball.flightTime : (typeof ball.t === 'number' ? ball.t : 0);
    if (flightT < 0.06) return null;

    var g = R.GRAVITY * (typeof ball.gravityMult === 'number' && ball.gravityMult > 0 ? ball.gravityMult : 1.0);
    var rim = predictRimCrossing(ball, ball.gravityMult);
    var allowShoot = opts.allowShoot !== false;
    var defaultMaxDist = opts.maxPursuitDist || 56;
    var defaultSpd = opts.pursuitSpeed || 92;
    var minY = typeof opts.minY === 'number' ? opts.minY : (R.BASELINE_Y + 16);
    var maxY = typeof opts.maxY === 'number' ? opts.maxY : (R.HALFCOURT_Y - 12);
    var hSpdSq = (ball.vx || 0) * (ball.vx || 0) + (ball.vy || 0) * (ball.vy || 0);

    var bestTm = null;
    var bestSpot = null;
    var bestMoveSpd = defaultSpd;
    var bestIsAlleyJump = false;
    var bestDist = 9999;

    for (var i = 0; i < teammates.length; i++) {
      var tm = teammates[i];
      if (!tm) continue;
      // Never steal a pure swish-bound shot unless this specific teammate was explicitly targeted on a pass
      if (allowShoot && rim.isSwishBound && ball.targetTm !== tm) continue;

      var isTargeted = Boolean(ball.targetTm && ball.targetTm === tm);
      var tmPursuitR = typeof tm.pursuitRadius === 'number' ? tm.pursuitRadius : defaultMaxDist;
      var tmSpd = (typeof tm.maxSpeed === 'number' && tm.maxSpeed > 0)
        ? tm.maxSpeed
        : ((tm._script && tm._script.speed) ? tm._script.speed : defaultSpd);
      var isAlleyReceiver = Boolean(tm.alley || tm.onReceive === 'alley_oop' || tm.onReceive === 'drive_dunk');
      var tmHoopD = R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y);
      var canAlley = isAlleyReceiver && tmHoopD < 130 && !ball.hasBounced;

      // Check ball height as it passes closest to this teammate: ignore balls soaring way over their head!
      var tClosest = 0.08;
      if (hSpdSq > 16) {
        tClosest = R.clamp((((tm.x - ball.x) * ball.vx) + ((tm.y - ball.y) * ball.vy)) / hSpdSq, 0.02, 0.78);
      }
      var zAtClosest = Math.max(0, (ball.z || 0) + (ball.vz || 0) * tClosest - 0.5 * g * tClosest * tClosest);
      var maxTrackZ = canAlley ? (R.RIM_Z + 14) : 30;
      if (!isTargeted && zAtClosest > maxTrackZ && (ball.z || 0) > maxTrackZ) continue;

      // Predict aerial rendezvous spot for alley-oop receivers vs chest-height spot for ground receivers
      var targetCatchZ = canAlley ? (R.RIM_Z - 4) : 14;
      var spot = predictBallSpot(ball, ball.gravityMult, targetCatchZ);
      var spotHoopD = R.dist(spot.x, spot.y, R.HOOP_X, R.HOOP_Y);
      var alleyTakeoffReady = canAlley && spotHoopD < 108 && spot.t <= 0.42 && spot.z >= 20 && spot.z <= (R.RIM_Z + 14);

      if (!alleyTakeoffReady && tmPursuitR <= 0) continue;

      var dSpot = R.dist(tm.x, tm.y, spot.x, spot.y);
      var dNow = R.dist(tm.x, tm.y, ball.x, ball.y);
      var effD = alleyTakeoffReady ? dSpot : Math.min(dSpot, dNow);
      var allowedR = isTargeted ? Math.max(tmPursuitR, 68) : (alleyTakeoffReady ? Math.max(tmPursuitR, tmSpd * spot.t + 26) : tmPursuitR);

      if (effD <= allowedR && effD < bestDist) {
        bestDist = effD;
        bestTm = tm;
        bestSpot = (!alleyTakeoffReady && dNow < dSpot) ? { x: ball.x, y: ball.y, z: ball.z, t: 0.05 } : spot;
        bestMoveSpd = tmSpd;
        bestIsAlleyJump = alleyTakeoffReady;
      }
    }

    // Gently return any non-leaping teammate's jumpZ to floor
    for (var j = 0; j < teammates.length; j++) {
      var other = teammates[j];
      if (other && other !== bestTm && (other.jumpZ || 0) > 0) {
        other.jumpZ = Math.max(0, other.jumpZ - 85 * dt);
      }
    }

    if (!bestTm || !bestSpot) return null;

    var dx = bestSpot.x - bestTm.x;
    var dy = bestSpot.y - bestTm.y;
    var d = Math.hypot(dx, dy);

    // Smooth "Jump INTO the Ball" alley-oop takeoff:
    // Player launches diagonally upward BEFORE arriving underneath the ball so horizontal stride + vertical leap merge into one arc!
    if (bestIsAlleyJump && bestSpot.t <= 0.36 && d <= bestMoveSpd * Math.max(0.18, bestSpot.t) + 34) {
      var jumpHorizSpd = Math.max(bestMoveSpd, Math.min(125, d / Math.max(0.10, bestSpot.t)));
      if (d > 1.5) {
        var jStep = Math.min(d, jumpHorizSpd * dt);
        bestTm.vx = (dx / d) * jumpHorizSpd;
        bestTm.vy = (dy / d) * jumpHorizSpd;
        bestTm.x = R.clamp(bestTm.x + (dx / d) * jStep, 20, R.W - 20);
        bestTm.y = R.clamp(bestTm.y + (dy / d) * jStep, minY, maxY);
      }
      var progress = 1 - R.clamp(bestSpot.t / 0.36, 0, 1);
      var targetJump = R.clamp((bestSpot.z - 10) * (0.25 + 0.75 * progress), 0, Math.max(0, R.RIM_Z - 10));
      var curJ = bestTm.jumpZ || 0;
      bestTm.jumpZ = curJ + (targetJump - curJ) * Math.min(1, dt * 15);
      return bestTm;
    }

    if (d > 2) {
      var step = Math.min(d, bestMoveSpd * dt);
      bestTm.vx = (dx / d) * bestMoveSpd;
      bestTm.vy = (dy / d) * bestMoveSpd;
      bestTm.x = R.clamp(bestTm.x + (dx / d) * step, 20, R.W - 20);
      bestTm.y = R.clamp(bestTm.y + (dy / d) * step, minY, maxY);
    }

    if ((bestTm.jumpZ || 0) > 0) {
      bestTm.jumpZ = Math.max(0, bestTm.jumpZ - 85 * dt);
    }

    return bestTm;
  }

  function tryTeammateCatch(teammates, ball, opts) {
    var R = NSB.match.renderer;
    if (!teammates || !teammates.length || !ball || !ball.flying || ball.scored) return null;
    opts = opts || {};
    var flightT = typeof ball.flightTime === 'number' ? ball.flightTime : (typeof ball.t === 'number' ? ball.t : 0);
    if (flightT < 0.07) return null;

    var origin = opts.origin || null;
    if (origin && flightT < 0.14 && R.dist(ball.x, ball.y, origin.x, origin.y) < 28) return null;

    var rim = predictRimCrossing(ball, ball.gravityMult);
    var allowShoot = opts.allowShoot !== false;
    var baseCatchR = opts.catchR || 24;

    var bestTm = null;
    var bestD = 9999;

    for (var i = 0; i < teammates.length; i++) {
      var tm = teammates[i];
      if (!tm) continue;
      // Protect clean swish shots from being intercepted by a teammate standing in the lane
      if (allowShoot && rim.isSwishBound && ball.targetTm !== tm) continue;

      var isTargeted = Boolean(ball.targetTm && ball.targetTm === tm);
      var dHoop = R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y);
      var isAlleyReceiver = Boolean(tm.alley || tm.onReceive === 'alley_oop' || tm.onReceive === 'drive_dunk');
      var tmJump = tm.jumpZ || 0;
      var vzNow = typeof ball.vz === 'number' ? ball.vz : 0;

      // Realistic 3D vertical catch reach (RIM_Z = 42):
      // - Standing / ground players reach up to z = 28 (+ jumpZ) so high shots & over-the-top lobs pass cleanly overhead!
      // - Aerial alley-oop receivers near the rim can snag descending/apex balls up to RIM_Z + 10 (52), never z=78!
      var canAlleyGrab = (isAlleyReceiver || dHoop < 82) && dHoop < 118 && !ball.hasBounced && vzNow <= 45;
      var maxZ;
      if (canAlleyGrab) {
        maxZ = Math.min(R.RIM_Z + 10, Math.max(36, 32 + tmJump * 1.15));
        if (tmJump >= 6 || (ball.z <= R.RIM_Z + 8 && vzNow <= 28)) {
          maxZ = Math.max(maxZ, R.RIM_Z + 10);
        }
      } else {
        maxZ = 28 + tmJump * 0.9;
      }

      // Realistic horizontal reach: generous for targeted pass receiver, tight arm-reach for non-targeted balls
      var effR = isTargeted
        ? Math.min(27, baseCatchR)
        : (canAlleyGrab ? 21 : 17.5);

      var d = R.dist(ball.x, ball.y, tm.x, tm.y);
      if (d <= effR && ball.z <= maxZ && d < bestD) {
        bestD = d;
        bestTm = tm;
      }
    }

    if (!bestTm) return null;

    var plan = resolveReceivePlan(bestTm, ball, {
      catchZ: ball.z,
      isBouncePass: Boolean(ball.hasBounced),
      isPutback: Boolean((ball.rimHits || 0) > 0 || ball.banked)
    });
    return {
      teammate: bestTm,
      plan: plan
    };
  }

  function drawTeammateCue(ctx, tm, ts, highlightAlley) {
    var R = NSB.match.renderer;
    var now = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
    var dt = (typeof tm._cueTs === 'number' && now >= tm._cueTs)
      ? R.clamp((now - tm._cueTs) / 1000, 0.001, 0.05)
      : 0.016;
    tm._cueTs = now;

    var spd = Math.hypot(tm.vx || 0, tm.vy || 0);
    var moving = spd > 4;

    if (moving) {
      var targetAng = Math.atan2(tm.vy, tm.vx);
      if (typeof tm._cueAngle !== 'number' || !isFinite(tm._cueAngle)) {
        tm._cueAngle = targetAng;
      } else {
        var diff = targetAng - tm._cueAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        var turnBlend = 1 - Math.exp(-8.5 * dt);
        tm._cueAngle += diff * turnBlend;
      }
    }

    var targetAlpha = moving ? 1 : 0;
    if (typeof tm._cueAlpha !== 'number' || !isFinite(tm._cueAlpha)) {
      tm._cueAlpha = targetAlpha;
    } else {
      tm._cueAlpha += (targetAlpha - tm._cueAlpha) * (1 - Math.exp(-10 * dt));
    }

    if (tm._cueAlpha > 0.04 && typeof tm._cueAngle === 'number') {
      var ang = tm._cueAngle;
      var ux = Math.cos(ang);
      var uy = Math.sin(ang);
      var len = 14 + 6 * tm._cueAlpha;
      var ax = tm.x + ux * 16;
      var ay = tm.y + uy * 16;
      var tipX = tm.x + ux * (16 + len);
      var tipY = tm.y + uy * (16 + len);
      var pulse = (0.55 + Math.sin(now * 0.008) * 0.25) * tm._cueAlpha;

      ctx.save();
      ctx.strokeStyle = tm.alley
        ? 'rgba(246, 174, 45, ' + pulse.toFixed(2) + ')'
        : 'rgba(134, 239, 172, ' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = R.clamp(tm._cueAlpha, 0, 1);
      ctx.fillStyle = tm.alley ? '#F6AE2D' : '#86EFAC';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(ang - 0.5) * 7, tipY - Math.sin(ang - 0.5) * 7);
      ctx.lineTo(tipX - Math.cos(ang + 0.5) * 7, tipY - Math.sin(ang + 0.5) * 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (tm.alley) {
      var aerialY = R.projectY(tm.y, 34);
      var rPulse = 12 + Math.sin(now * 0.009) * 2.5;
      ctx.save();
      ctx.strokeStyle = highlightAlley ? '#FFFFFF' : 'rgba(246, 174, 45, 0.85)';
      ctx.lineWidth = highlightAlley ? 2.6 : 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(tm.x, aerialY, rPulse, rPulse * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = highlightAlley ? '#FFFFFF' : '#F6AE2D';
      ctx.font = 'bold 7.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★LOB', tm.x, aerialY - 12);
      ctx.restore();
    }
  }

  function drawCutterHints(ctx, teammates, aimedTm, lobSelected) {
    var now = performance.now ? performance.now() : Date.now();
    (teammates || []).forEach(function (tm) {
      drawTeammateCue(ctx, tm, now, lobSelected || aimedTm === tm);
    });
  }

  function drawPassPreview(ctx, a, b, c, d, e) {
    // Supports BOTH signatures:
    // 1) (ctx, originObj, pr, spinX, steps, isLob)
    // 2) (ctx, startX, startY, launch, spinX, steps)
    var R = NSB.match.renderer;
    var startX, startY, launch, spinX, steps, isLob;
    if (typeof a === 'object' && a !== null) {
      startX = a.x;
      startY = a.y;
      launch = b;
      spinX = c || 0;
      steps = d || 10;
      isLob = Boolean(e || (launch && launch.isLob));
    } else {
      startX = a;
      startY = b;
      launch = c;
      spinX = d || 0;
      steps = e || 10;
      isLob = Boolean(launch && (launch.isLob || (launch.style && launch.style.id === 'lob')));
    }
    if (!launch) return;

    var isBounce = Boolean(launch.isBounce || launch.canBounce || (launch.style && launch.style.id === 'bounce'));
    var gMult = launch.gravityMult || 0.86;
    var sx = startX, sy = startY, sz = 14;
    var svx = launch.vx, svy = launch.vy, svz = launch.vz;
    var bounced = false;
    var stepDt = 0.048;

    for (var k = 1; k <= steps; k++) {
      svx += (-spinX * 42) * stepDt;
      sx += svx * stepDt;
      sy += svy * stepDt;
      svz -= R.GRAVITY * gMult * stepDt;
      sz += svz * stepDt;

      if (sz <= 0) {
        sz = 0;
        if (isBounce && !bounced) {
          bounced = true;
          svz = Math.abs(svz) * 0.85 + 65;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 7.5, 4.2, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          svz = 0;
        }
      }

      var alpha = R.clamp(1 - k / (steps + 2), 0.2, 0.95);
      var col = isLob
        ? 'rgba(246, 174, 45, ' + alpha.toFixed(2) + ')'
        : (isBounce
          ? 'rgba(56, 189, 248, ' + alpha.toFixed(2) + ')'
          : 'rgba(74, 222, 128, ' + alpha.toFixed(2) + ')');

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, R.projectY(sy, sz), 3.1 - k * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function updateRings(rings, dt) {
    for (var i = rings.length - 1; i >= 0; i--) {
      rings[i].life -= dt * 2.1;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
  }

  function drawBounceRings(ctx, rings) {
    rings.forEach(function (rg) {
      var prog = 1 - rg.life;
      var rx = 5 + prog * 18;
      var ry = 3 + prog * 10;
      ctx.save();
      ctx.globalAlpha = Math.max(0, rg.life);
      ctx.strokeStyle = rg.color || '#38BDF8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(rg.x, rg.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  function updateAndDrawEffects(ctx, trail, ripples, shockwaves, dt, trailColor) {
    var R = NSB.match.renderer;
    var d = dt || 0.016;

    // 1. Motion trail behind ball
    for (var i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= d * 3.8;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    if (trail.length > 1) {
      for (var t = 0; t < trail.length; t++) {
        var pt = trail[t];
        var frac = (t + 1) / trail.length;
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life * 0.55 * frac);
        ctx.fillStyle = trailColor || '#4ADE80';
        ctx.beginPath();
        ctx.arc(pt.x, R.projectY(pt.y, pt.z), 2.0 + frac * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Floor bounce ripples
    updateRings(ripples, d);
    drawBounceRings(ctx, ripples);

    // 3. Dunk / Swish shockwaves
    for (var s = shockwaves.length - 1; s >= 0; s--) {
      shockwaves[s].life -= d * 2.2;
      if (shockwaves[s].life <= 0) shockwaves.splice(s, 1);
    }
    shockwaves.forEach(function (sw) {
      var prog = 1 - sw.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life);
      ctx.strokeStyle = sw.color || '#F6AE2D';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 10 + prog * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  /**
   * Drives the live animated Teammate Finish Sequence!
   * Used directly by passingMode.js & trainingDrill.js (mutates passed `ball` in place)
   * AND wrapped cleanly by createAssistSequence for mixedAttackMode.js.
   */
  function createFinishSequence(opts) {
    opts = opts || {};
    var R = NSB.match.renderer;
    var tm = opts.teammate;
    var ball = opts.ball || { x: tm.x, y: tm.y, z: 20, spin: 0 };
    var kind = opts.kind || 'layup'; // 'alley_oop' | 'drive_dunk' | 'layup' | 'catch_and_shoot'
    var pts = opts.points || 2;
    var isBounce = Boolean(opts.isBouncePass || ball.bounced);
    var wasDriveKick = Boolean(opts.wasDriveKick);
    var isPutback = Boolean(opts.isPutback);
    var audio = opts.audio;
    var particles = opts.particles;
    var shockwaves = opts.shockwaves || [];
    var onNetHit = opts.onNetHit;
    var onComplete = opts.onComplete;
    var triggerShake = opts.triggerShake || null;

    var startX = tm.x;
    var startY = tm.y;
    var startJumpZ = Math.max(0, tm.jumpZ || 0);
    var dStartHoop = R.dist(startX, startY, R.HOOP_X, R.HOOP_Y + 6);
    var tmRunSpd = (typeof tm.maxSpeed === 'number' && tm.maxSpeed > 0) ? Math.max(70, tm.maxSpeed * 1.45) : 165;
    var elapsed = 0;
    var totalDur = kind === 'alley_oop'
      ? (startJumpZ >= 12 ? R.clamp(0.34 + dStartHoop / 260, 0.36, 0.50) : R.clamp(0.44 + dStartHoop / 240, 0.46, 0.60))
      : (kind === 'drive_dunk'
        ? R.clamp(0.44 + dStartHoop / Math.max(95, tmRunSpd), 0.56, 1.35)
        : (kind === 'layup'
          ? R.clamp(0.46 + dStartHoop / Math.max(95, tmRunSpd), 0.58, 1.30)
          : 0.78));
    var scored = false;
    var shakeTimer = 0;

    if (audio) audio.click();

    function shooterJumpZ(progress, apexT, peak) {
      var p = R.clamp(progress, 0, 1);
      if (p <= apexT) {
        var rise = R.clamp(p / apexT, 0, 1);
        return peak * (1 - Math.pow(1 - rise, 2));
      }
      var fall = R.clamp((p - apexT) / (1 - apexT), 0, 1);
      return Math.max(0, peak * (1 - fall * fall));
    }

    function buildOutcome() {
      if (kind === 'alley_oop') {
        if (isPutback) {
          return {
            banner: 'PUTBACK DUNK!! 💥',
            color: '#F6AE2D',
            result: {
              success: true, quality: 'perfect', points: 2,
              made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: wasDriveKick ? 1 : 0,
              ratingDelta: 1.10,
              commentary: 'PUTBACK DUNK MONSTRUOSO!! O colega apanhou o ressalto no ar e AFUNDOU com força! (+2 Equipa)'
            }
          };
        }
        return {
          banner: 'ALLEY-OOP!! 💥',
          color: '#F6AE2D',
          result: {
            success: true, quality: 'perfect', points: 2,
            made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: wasDriveKick ? 1 : 0,
            ratingDelta: 1.15,
            commentary: 'ALLEY-OOP ESPETACULAR!! Apanhou no ar e AFUNDOU com estrondo! (+2 Equipa)'
          }
        };
      }
      if (kind === 'drive_dunk') {
        return {
          banner: isPutback ? 'PUTBACK DUNK!! 💥' : 'DRIVE & DUNK!! 💥',
          color: '#F6AE2D',
          result: {
            success: true, quality: 'perfect', points: 2,
            made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: wasDriveKick ? 1 : 0,
            ratingDelta: 1.05,
            commentary: 'RECEÇÃO E AFUNDANÇO!! O colega atacou o cesto com força e afundou no aro! (+2 Equipa)'
          }
        };
      }
      if (wasDriveKick) {
        return {
          banner: pts === 3 ? 'DRIVE & KICK +3!' : 'DRIVE & KICK!',
          color: '#F6AE2D',
          result: {
            success: true, quality: 'perfect', points: pts,
            made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: 1,
            ratingDelta: pts === 3 ? 1.05 : 0.95,
            commentary: pts === 3
              ? 'DRIVE & KICK DE MESTRE!! O colega recebe sozinho no arco e crava o TRIPLO! (+3 Equipa)'
              : 'DRIVE & KICK PERFEITO!! Assistência limpa para o colega finalizar! (+2 Equipa)'
          }
        };
      }
      if (isBounce) {
        return {
          banner: 'PASSE PICADO! ✨',
          color: '#38BDF8',
          result: {
            success: true, quality: 'perfect', points: pts,
            made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: 0,
            ratingDelta: 0.95,
            commentary: 'PASSE PICADO DE GÉNIO!! A bola passa pela defesa e o colega finaliza limpo! (+' + pts + ' Equipa)'
          }
        };
      }
      return {
        banner: pts === 3 ? 'ASSISTÊNCIA +3!' : 'ASSISTÊNCIA!',
        color: '#2EAD4B',
        result: {
          success: true, quality: 'good', points: pts,
          made2: 0, made3: 0, assist: 1, steal: 0, rebound: 0, drive: 0,
          ratingDelta: pts === 3 ? 0.85 : 0.75,
          commentary: pts === 3
            ? 'Passe teleguiado para o perímetro — SWISH de 3 pontos do colega! (+3 Equipa)'
            : 'Passe certeiro em movimento! O colega ataca o cesto e converte! (+2 Equipa)'
        }
      };
    }

    return {
      update: function (dt) {
        elapsed += dt;
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        var t = R.clamp(elapsed / totalDur, 0, 1);

        if (kind === 'alley_oop') {
          var slamT = startJumpZ >= 12 ? 0.60 : 0.70;
          var peakJump = Math.max(startJumpZ + 4, R.RIM_Z - 10);
          if (t < slamT) {
            var rise = R.clamp(t / slamT, 0, 1);
            var hEase = 1 - Math.pow(1 - rise, 2);
            tm.x = startX + (R.HOOP_X - startX) * hEase;
            tm.y = startY + ((R.HOOP_Y + 5) - startY) * hEase;
            // Continue smoothly upward from startJumpZ (ZERO snap back to ground!) straight into the rim slam!
            tm.jumpZ = startJumpZ + (peakJump - startJumpZ) * (1 - Math.pow(1 - rise, 2));
            ball.x = tm.x;
            ball.y = tm.y - 3;
            ball.z = Math.max(14, tm.jumpZ + 12);
          } else {
            var fall = R.clamp((t - slamT) / Math.max(0.01, 1 - slamT), 0, 1);
            tm.x = R.HOOP_X;
            tm.y = R.HOOP_Y + 5 + fall * 5;
            tm.jumpZ = Math.max(0, peakJump * (1 - fall * fall));
            ball.x = R.HOOP_X;
            ball.y = R.HOOP_Y;
            ball.z = Math.max(4, R.RIM_Z - fall * 42);
          }
          ball.spin += dt * 16;

          if (!scored && t >= slamT) {
            scored = true;
            shakeTimer = 0.20;
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 1.0, color: '#F6AE2D' });
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 0.75, color: '#FFFFFF' });
            if (particles) R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 34);
            if (onNetHit) onNetHit(1.0, 0.85, 7);
            if (audio) {
              if (typeof audio.dunkSlam === 'function') audio.dunkSlam();
              else if (typeof audio.rimHit === 'function') audio.rimHit();
              if (typeof audio.swish === 'function') audio.swish();
            }
            if (triggerShake) triggerShake(4.8, 0.20);
            var outA = buildOutcome();
            if (onComplete) onComplete(outA.result, outA.banner, outA.color, outA);
          }
        } else if (kind === 'drive_dunk') {
          var gatherT = dStartHoop > 52 ? R.clamp(0.32 + (dStartHoop - 52) / 360, 0.34, 0.56) : 0.22;
          var slamDunkT = 0.80;
          var dirHX = R.HOOP_X - startX;
          var dirHY = (R.HOOP_Y + 6) - startY;
          var dirHL = Math.max(1, Math.hypot(dirHX, dirHY));
          var takeDist = Math.min(26, dirHL * 0.45);
          var takeX = R.HOOP_X - (dirHX / dirHL) * takeDist;
          var takeY = (R.HOOP_Y + 6) - (dirHY / dirHL) * takeDist;
          var peakDunkZ = Math.max(0, R.RIM_Z - 10);

          if (t < gatherT) {
            var driveP = R.clamp(t / Math.max(0.01, gatherT), 0, 1);
            tm.x = startX + (takeX - startX) * driveP;
            tm.y = startY + (takeY - startY) * driveP;
            tm.jumpZ = 0;
            ball.x = tm.x + (startX < R.HOOP_X ? 8 : -8);
            ball.y = tm.y - 2;
            ball.z = 5 + Math.abs(Math.sin(elapsed * 16)) * 10;
          } else if (t < slamDunkT) {
            var leapP = R.clamp((t - gatherT) / Math.max(0.01, slamDunkT - gatherT), 0, 1);
            var leapEase = 1 - Math.pow(1 - leapP, 2);
            tm.x = takeX + (R.HOOP_X - takeX) * leapEase;
            tm.y = takeY + ((R.HOOP_Y + 5) - takeY) * leapEase;
            tm.jumpZ = peakDunkZ * (1 - Math.pow(1 - leapP, 2));
            ball.x = tm.x;
            ball.y = tm.y - 3;
            ball.z = Math.max(16, tm.jumpZ + 12);
          } else {
            var landP = R.clamp((t - slamDunkT) / Math.max(0.01, 1 - slamDunkT), 0, 1);
            tm.x = R.HOOP_X;
            tm.y = R.HOOP_Y + 5 + landP * 6;
            tm.jumpZ = Math.max(0, peakDunkZ * (1 - landP * landP));
            ball.x = R.HOOP_X;
            ball.y = R.HOOP_Y;
            ball.z = Math.max(4, R.RIM_Z - landP * 44);
          }
          ball.spin += dt * 15;

          if (!scored && t >= slamDunkT) {
            scored = true;
            shakeTimer = 0.20;
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 1.0, color: '#F6AE2D' });
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 0.75, color: '#FFFFFF' });
            if (particles) R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 32);
            if (onNetHit) onNetHit(1.0, 0.85, 7);
            if (audio) {
              if (typeof audio.dunkSlam === 'function') audio.dunkSlam();
              else if (typeof audio.rimHit === 'function') audio.rimHit();
              if (typeof audio.swish === 'function') audio.swish();
            }
            if (triggerShake) triggerShake(4.6, 0.20);
            var outD = buildOutcome();
            if (onComplete) onComplete(outD.result, outD.banner, outD.color, outD);
          }
        } else if (kind === 'layup') {
          var moveT = R.clamp(t / 0.78, 0, 1);
          tm.x = startX + ((R.HOOP_X + (startX < R.HOOP_X ? -12 : 12)) - startX) * moveT;
          tm.y = startY + ((R.HOOP_Y + 14) - startY) * moveT;
          var layupGatherT = dStartHoop > 75 ? 0.42 : 0.0;
          if (t < layupGatherT) {
            tm.jumpZ = 0;
            ball.x = tm.x + (startX < R.HOOP_X ? 8 : -8);
            ball.y = tm.y - 2;
            ball.z = 5 + Math.abs(Math.sin(elapsed * 15)) * 10;
          } else {
            var airP = R.clamp((t - layupGatherT) / Math.max(0.01, 1 - layupGatherT), 0, 1);
            tm.jumpZ = shooterJumpZ(airP, 0.55, Math.max(0, R.RIM_Z - 14));
            if (t < 0.68) {
              ball.x = tm.x + (startX < R.HOOP_X ? 8 : -8);
              ball.y = tm.y - 2;
              ball.z = 14 + tm.jumpZ;
            } else {
              var dropP = R.clamp((t - 0.68) / 0.32, 0, 1);
              ball.x = tm.x + (R.HOOP_X - tm.x) * dropP;
              ball.y = tm.y + (R.HOOP_Y - tm.y) * dropP;
              ball.z = R.RIM_Z + 12 * Math.sin(dropP * Math.PI) - dropP * 20;
            }
          }
          ball.spin += dt * 12;

          if (!scored && t >= 0.88) {
            scored = true;
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 0.9, color: '#2EAD4B' });
            if (particles) R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#2EAD4B', 24);
            if (onNetHit) onNetHit(0.95, 0.4, 0);
            if (audio) audio.swish();
            var outL = buildOutcome();
            if (onComplete) onComplete(outL.result, outL.banner, outL.color, outL);
          }
        } else {
          // Catch & Shoot Jumper -> real parabolic arc into hoop!
          if (t < 0.22) {
            tm.jumpZ = shooterJumpZ(t, 0.22, Math.max(0, R.RIM_Z - 32));
            ball.x = tm.x; ball.y = tm.y; ball.z = 16 + tm.jumpZ;
          } else {
            var fT = R.clamp((t - 0.22) / 0.72, 0, 1);
            tm.jumpZ = shooterJumpZ(t, 0.22, Math.max(0, R.RIM_Z - 32));
            ball.x = startX + (R.HOOP_X - startX) * fT;
            ball.y = startY + (R.HOOP_Y - startY) * fT;
            ball.z = 26 * (1 - fT) + R.RIM_Z * fT + Math.sin(fT * Math.PI) * 52;
          }
          ball.spin += dt * 14;

          if (!scored && t >= 0.94) {
            scored = true;
            var col = pts === 3 ? '#F6AE2D' : '#2EAD4B';
            shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 0.95, color: col });
            if (particles) R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), col, 26);
            if (onNetHit) onNetHit(1.0, 0, 0);
            if (audio) audio.swish();
            var outJ = buildOutcome();
            if (onComplete) onComplete(outJ.result, outJ.banner, outJ.color, outJ);
          }
        }
      },

      getBall: function () { return ball; },

      getShake: function () {
        if (shakeTimer <= 0) return { x: 0, y: 0 };
        var mag = shakeTimer * 18;
        return { x: (Math.random() - 0.5) * mag, y: (Math.random() - 0.5) * mag };
      },

      drawEffects: function (ctx) {
        shockwaves.forEach(function (sw) {
          var p = 1 - sw.life;
          ctx.save();
          ctx.globalAlpha = Math.max(0, sw.life);
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, 10 + p * 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
      }
    };
  }

  function createAssistSequence(opts) {
    var tm = opts.teammate;
    var plan = opts.plan || resolveReceivePlan(tm, opts.ball || null, {
      isAlleyOop: opts.isAlleyOop,
      isBouncePass: opts.isBouncePass,
      isPutback: opts.isPutback,
      catchZ: opts.catchZ
    });
    var kind = opts.kind || plan.kind;
    var pts = typeof opts.points === 'number' ? opts.points : plan.points;
    var isAlley = kind === 'alley_oop';
    var localShocks = [];

    var seq = createFinishSequence({
      triggerShake: opts && opts.triggerShake,
      teammate: tm,
      ball: { x: tm.x, y: tm.y, z: typeof opts.catchZ === 'number' ? Math.max(12, opts.catchZ) : (isAlley ? 34 : 16), spin: 0 },
      kind: kind,
      points: pts,
      isBouncePass: opts.isBouncePass,
      isPutback: Boolean(opts.isPutback || plan.isPutback),
      wasDriveKick: opts.wasDriveKick,
      audio: opts.audio,
      particles: opts.particles,
      shockwaves: localShocks,
      onNetHit: function () { if (opts.onNetScore) opts.onNetScore(); },
      onComplete: function (_res, _ban, _col, fullOut) {
        if (opts.onComplete) opts.onComplete(fullOut);
      }
    });

    var origUpdate = seq.update;
    seq.update = function (dt) {
      for (var i = localShocks.length - 1; i >= 0; i--) {
        localShocks[i].life -= dt * 2.2;
        if (localShocks[i].life <= 0) localShocks.splice(i, 1);
      }
      origUpdate(dt);
    };

    return seq;
  }

  NSB.match.passHelper = {
    CANCEL_PULL_RADIUS: CANCEL_PULL_RADIUS,
    isCancelZone: isCancelZone,
    drawCancelCue: drawCancelCue,
    getPassStyle: getPassStyle,
    findPassTarget: findPassTarget,
    classifyShotOrPass: classifyShotOrPass,
    pickAutoPassStyle: pickAutoPassStyle,
    computePassLaunch: computePassLaunch,
    computeAutoPassLaunch: computeAutoPassLaunch,
    drawIntentReticle: drawIntentReticle,
    pushTrail: pushTrail,
    resolveReceivePlan: resolveReceivePlan,
    classifyCatch: classifyCatch,
    predictRimCrossing: predictRimCrossing,
    predictBallSpot: predictBallSpot,
    updateTeammatePursuit: updateTeammatePursuit,
    tryTeammateCatch: tryTeammateCatch,
    drawTeammateCue: drawTeammateCue,
    drawCutterHints: drawCutterHints,
    drawPassPreview: drawPassPreview,
    updateRings: updateRings,
    drawBounceRings: drawBounceRings,
    updateAndDrawEffects: updateAndDrawEffects,
    createFinishSequence: createFinishSequence,
    createAssistSequence: createAssistSequence
  };
})(window.NSB);
