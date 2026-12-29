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

    // 1. Alley-Oop / Lob: cutting ★ teammate near rim, or double-team blocking the pass lane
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

  function classifyCatch(tm, ball) {
    var R = NSB.match.renderer;
    var dHoop = R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y);
    var isHighLob = ball.styleId === 'lob' || (!ball.hasBounced && ((ball.peakZ || 0) >= 32 || (ball.z || 0) >= 26));
    if (tm.alley && isHighLob && dHoop < 125) {
      return { kind: 'alley_oop', points: 2 };
    }
    var isThree = (typeof R.isBehindThreePointLine === 'function')
      ? R.isBehindThreePointLine(tm.x, tm.y)
      : (dHoop >= 140);
    if (isThree) {
      return { kind: 'catch_and_shoot', points: 3 };
    }
    if (dHoop >= 112) {
      return { kind: 'catch_and_shoot', points: 2 };
    }
    return { kind: 'layup', points: 2 };
  }

  function drawTeammateCue(ctx, tm, ts, highlightAlley) {
    var R = NSB.match.renderer;
    var now = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
    var spd = Math.hypot(tm.vx || 0, tm.vy || 0);

    if (spd > 4) {
      var ux = tm.vx / spd;
      var uy = tm.vy / spd;
      var ax = tm.x + ux * 16;
      var ay = tm.y + uy * 16;
      var tipX = tm.x + ux * 36;
      var tipY = tm.y + uy * 36;
      var pulse = 0.55 + Math.sin(now * 0.008) * 0.25;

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

      var ang = Math.atan2(uy, ux);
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
    var kind = opts.kind || 'layup'; // 'alley_oop' | 'layup' | 'catch_and_shoot'
    var pts = opts.points || 2;
    var isBounce = Boolean(opts.isBouncePass || ball.bounced);
    var wasDriveKick = Boolean(opts.wasDriveKick);
    var audio = opts.audio;
    var particles = opts.particles;
    var shockwaves = opts.shockwaves || [];
    var onNetHit = opts.onNetHit;
    var onComplete = opts.onComplete;
    var triggerShake = opts.triggerShake || null;

    var startX = tm.x;
    var startY = tm.y;
    var elapsed = 0;
    var totalDur = kind === 'alley_oop' ? 0.58 : (kind === 'layup' ? 0.64 : 0.78);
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
          var ease = 1 - Math.pow(1 - t, 2);
          tm.x = startX + (R.HOOP_X - startX) * ease;
          tm.y = startY + ((R.HOOP_Y + 6) - startY) * ease;

          // Smooth parabolic leap synced to arrival & slam: apex at the exact rim-slam frame.
          var slamT = 0.72;
          var peakJump = Math.max(0, R.RIM_Z - 12);
          if (t < slamT) {
            var rise = R.clamp(t / slamT, 0, 1);
            tm.jumpZ = peakJump * (1 - Math.pow(1 - rise, 2));
          } else {
            var fall = R.clamp((t - slamT) / (1 - slamT), 0, 1);
            tm.jumpZ = Math.max(0, peakJump * (1 - fall * fall));
          }

          ball.x = tm.x;
          ball.y = tm.y - 3;
          ball.z = t < slamT ? Math.max(14, tm.jumpZ + 12) : Math.max(4, R.RIM_Z - (t - slamT) * 110);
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
        } else if (kind === 'layup') {
          var moveT = R.clamp(t / 0.78, 0, 1);
          tm.x = startX + ((R.HOOP_X + (startX < R.HOOP_X ? -12 : 12)) - startX) * moveT;
          tm.y = startY + ((R.HOOP_Y + 14) - startY) * moveT;
          tm.jumpZ = shooterJumpZ(t, 0.65, Math.max(0, R.RIM_Z - 14));

          if (t < 0.65) {
            ball.x = tm.x + (startX < R.HOOP_X ? 8 : -8);
            ball.y = tm.y - 2;
            ball.z = 14 + tm.jumpZ;
          } else {
            var dropP = R.clamp((t - 0.65) / 0.35, 0, 1);
            ball.x = tm.x + (R.HOOP_X - tm.x) * dropP;
            ball.y = tm.y + (R.HOOP_Y - tm.y) * dropP;
            ball.z = R.RIM_Z + 12 * Math.sin(dropP * Math.PI) - dropP * 20;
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
    var R = NSB.match.renderer;
    var tm = opts.teammate;
    var dHoop = R.dist(tm.x, tm.y, R.HOOP_X, R.HOOP_Y);
    var kind = opts.isAlleyOop ? 'alley_oop' : (dHoop < 112 ? 'layup' : 'catch_and_shoot');
    var isThree = !opts.isAlleyOop && ((typeof R.isBehindThreePointLine === 'function')
      ? R.isBehindThreePointLine(tm.x, tm.y)
      : (dHoop >= 140));
    var pts = isThree ? 3 : 2;
    var localShocks = [];

    var seq = createFinishSequence({
      triggerShake: opts && opts.triggerShake,
      teammate: tm,
      ball: { x: tm.x, y: tm.y, z: opts.isAlleyOop ? 34 : 16, spin: 0 },
      kind: kind,
      points: pts,
      isBouncePass: opts.isBouncePass,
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
    classifyCatch: classifyCatch,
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
