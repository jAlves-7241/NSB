(function (NSB) {
  'use strict';

  NSB.match = NSB.match || {};

  function getRenderer() {
    return (NSB.match && NSB.match.renderer) || {};
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function courtBounds() {
    var R = getRenderer();
    var courtLeft = typeof R.COURT_LEFT === 'number' ? R.COURT_LEFT : 12;
    var courtRight = typeof R.COURT_RIGHT === 'number' ? R.COURT_RIGHT : 328;
    var baselineY = typeof R.BASELINE_Y === 'number' ? R.BASELINE_Y : 44;
    var courtBottom = typeof R.COURT_BOTTOM === 'number' ? R.COURT_BOTTOM : (typeof R.H === 'number' ? R.H : 436);
    return {
      left: courtLeft + 14,
      right: courtRight - 14,
      top: baselineY + 14,
      bottom: courtBottom - 18
    };
  }

  function predictLanding(ball, gravity) {
    var R = getRenderer();
    var b = ball || { x: 170, y: 120, z: 0, vx: 0, vy: 0, vz: 0 };
    var g = (typeof gravity === 'number' && gravity > 0) ? gravity : (R.GRAVITY || 250);
    var z = typeof b.z === 'number' ? b.z : 0;
    var vz = typeof b.vz === 'number' ? b.vz : 0;
    var disc = vz * vz + 2 * g * z;
    var t = disc > 0 ? (vz + Math.sqrt(disc)) / g : 0;
    if (!isFinite(t) || t < 0) t = 0;
    if (t > 1.4) t = 1.4;

    var bounds = courtBounds();
    var landX = clamp((b.x || 0) + (b.vx || 0) * t, bounds.left, bounds.right);
    var landY = clamp((b.y || 0) + (b.vy || 0) * t, bounds.top, bounds.bottom);
    return { x: landX, y: landY, t: t };
  }

  function createScramble() {
    return {
      active: false,
      reason: '',
      recovered: false,
      recoveredBy: null,
      recoveryTeam: null,
      grabRing: null,
      timer: 0,
      targetX: 170,
      targetY: 120,
      squeaked: false
    };
  }

  function activate(scramble, ball, reason) {
    if (!scramble || scramble.active) return;
    scramble.active = true;
    scramble.reason = reason || 'loose';
    scramble.recovered = false;
    scramble.recoveredBy = null;
    scramble.recoveryTeam = null;
    scramble.timer = 0;
    scramble.squeaked = false;

    if (ball) {
      var landing = predictLanding(ball);
      scramble.targetX = landing.x;
      scramble.targetY = landing.y;
    }
  }

  function updateScramble(scramble, ball, actors, dt, opts) {
    opts = opts || {};
    var step = (typeof dt === 'number' && isFinite(dt)) ? dt : 0;

    if (scramble && scramble.grabRing && scramble.grabRing.life > 0) {
      scramble.grabRing.life = Math.max(0, scramble.grabRing.life - step * 2.2);
    }

    if (!scramble || !scramble.active || scramble.recovered || !ball) {
      return {
        active: Boolean(scramble && scramble.active),
        recovered: Boolean(scramble && scramble.recovered),
        actor: scramble && scramble.recoveredBy,
        team: scramble && scramble.recoveryTeam
      };
    }

    scramble.timer += step;

    var bounds = courtBounds();
    var tx, ty;
    var ballZ = typeof ball.z === 'number' ? ball.z : 0;
    var ballVz = typeof ball.vz === 'number' ? ball.vz : 0;
    if (ballZ > 12 && ballVz !== 0) {
      var landing = predictLanding(ball);
      tx = landing.x;
      ty = landing.y;
    } else {
      tx = clamp(typeof ball.x === 'number' ? ball.x : scramble.targetX, bounds.left, bounds.right);
      ty = clamp(typeof ball.y === 'number' ? ball.y : scramble.targetY, bounds.top, bounds.bottom);
    }
    scramble.targetX = tx;
    scramble.targetY = ty;

    if (!scramble.squeaked) {
      scramble.squeaked = true;
      if (opts.audio && typeof opts.audio.squeak === 'function') opts.audio.squeak();
    }

    var rawActors = Array.isArray(actors) ? actors : [];
    var chasing = [];
    for (var i = 0; i < rawActors.length; i++) {
      var entry = rawActors[i];
      if (!entry) continue;
      var ref = entry.ref || entry;
      if (!ref) continue;

      var hasXY = typeof ref.x === 'number' && typeof ref.y === 'number';
      var hasCur = typeof ref.curX === 'number' && typeof ref.curY === 'number';
      if (!hasXY && !hasCur) continue;

      var useCurXY = Boolean(entry.useCurXY);
      var readCur = hasCur && (useCurXY || !hasXY);
      var ax = readCur ? ref.curX : (hasXY ? ref.x : ref.curX);
      var ay = readCur ? ref.curY : (hasXY ? ref.y : ref.curY);
      var speed = typeof entry.speed === 'number' ? entry.speed : (typeof ref.speed === 'number' ? ref.speed : 0);

      chasing.push({
        ref: ref,
        team: entry.team || 'def',
        speed: speed,
        useCurXY: useCurXY,
        hasXY: hasXY,
        hasCur: hasCur,
        readCur: readCur,
        x: ax,
        y: ay,
        dist: dist(ax, ay, tx, ty)
      });
    }

    chasing.sort(function (a, b) {
      return a.dist - b.dist;
    });

    var maxChaseActors = typeof opts.maxChaseActors === 'number' ? Math.max(0, Math.floor(opts.maxChaseActors)) : 6;
    if (chasing.length > maxChaseActors) chasing.length = maxChaseActors;

    for (i = 0; i < chasing.length; i++) {
      var actor = chasing[i];
      var dx = tx - actor.x;
      var dy = ty - actor.y;
      var d = Math.hypot(dx, dy);
      var speedStep = (actor.speed || 105) * step;
      if (d > 0.0001) {
        var move = Math.min(speedStep, d);
        actor.x += (dx / d) * move;
        actor.y += (dy / d) * move;
      }
    }

    // Soft separation so chasing actors never stack or visually overlap.
    var minSep = 25;
    for (var pass = 0; pass < 3; pass++) {
      for (i = 0; i < chasing.length; i++) {
        for (var j = i + 1; j < chasing.length; j++) {
          var p = chasing[i];
          var q = chasing[j];
          var sepX = q.x - p.x;
          var sepY = q.y - p.y;
          var sepD = Math.hypot(sepX, sepY);
          if (sepD < minSep) {
            if (sepD < 0.0001) {
              sepX = 1;
              sepY = 0;
              sepD = 1;
            }
            var push = (minSep - sepD) * 0.5;
            var nx = sepX / sepD;
            var ny = sepY / sepD;
            p.x -= nx * push;
            p.y -= ny * push;
            q.x += nx * push;
            q.y += ny * push;
          }
        }
      }
      for (i = 0; i < chasing.length; i++) {
        chasing[i].x = clamp(chasing[i].x, bounds.left, bounds.right);
        chasing[i].y = clamp(chasing[i].y, bounds.top, bounds.bottom);
      }
    }

    // Commit positions back onto the live actors.
    for (i = 0; i < chasing.length; i++) {
      var a = chasing[i];
      if (!a.readCur) {
        a.ref.x = a.x;
        a.ref.y = a.y;
      } else if (a.hasCur || a.useCurXY) {
        a.ref.curX = a.x;
        a.ref.curY = a.y;
      } else {
        a.ref.x = a.x;
        a.ref.y = a.y;
      }
      if ('facingAngle' in a.ref) {
        var fdx = tx - a.x;
        var fdy = ty - a.y;
        if (Math.hypot(fdx, fdy) > 0.001) {
          a.ref.facingAngle = Math.atan2(fdy, fdx);
        }
      }
    }

    var grabRadius = typeof opts.grabRadius === 'number' ? opts.grabRadius : 16;
    for (i = 0; i < chasing.length; i++) {
      a = chasing[i];
      var grabDist = dist(a.x, a.y, ball.x, ball.y);
      if (grabDist <= grabRadius && ballZ <= 24 && ballVz <= 45 && scramble.timer >= 0.14) {
        scramble.recovered = true;
        scramble.recoveredBy = a.ref;
        scramble.recoveryTeam = a.team || 'def';

        ball.x = a.x;
        ball.y = a.y;
        ball.z = 14;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;

        a.ref.jumpZ = Math.max(a.ref.jumpZ || 0, 12);
        scramble.grabRing = {
          x: a.x,
          y: a.y,
          life: 1.0,
          color: scramble.recoveryTeam === 'off' ? '#2EAD4B' : '#EF4444',
          label: scramble.reason === 'rim_miss' ? 'REB!' : 'BOLA SOLTA!'
        };

        if (opts.audio && typeof opts.audio.bounce === 'function') opts.audio.bounce();
        var R = getRenderer();
        if (opts.particles && typeof R.spawnBurst === 'function') {
          var projY = typeof R.projectY === 'function' ? R.projectY(a.y, 14) : a.y - 14 * 0.52;
          R.spawnBurst(opts.particles, a.x, projY, scramble.grabRing.color, 10);
        }
        break;
      }
    }

    return {
      active: true,
      recovered: scramble.recovered,
      actor: scramble.recoveredBy,
      team: scramble.recoveryTeam
    };
  }

  function drawScrambleEffects(ctx, scramble) {
    if (!ctx || !scramble) return;
    var R = getRenderer();
    var projectY = typeof R.projectY === 'function'
      ? R.projectY
      : function (y, z) { return y - (z || 0) * 0.52; };
    var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    if (scramble.active && !scramble.recovered) {
      var pulse = 1 + Math.sin(now * 0.009) * 0.08;
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(scramble.targetX, scramble.targetY, 15 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.beginPath();
      ctx.ellipse(scramble.targetX, scramble.targetY, 3.2 * pulse, 1.8 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var ring = scramble.grabRing;
    if (ring && ring.life > 0) {
      var life = clamp(ring.life, 0, 1);
      var prog = 1 - life;
      var color = ring.color || '#EF4444';
      var ringY = projectY(ring.y, 14);

      ctx.save();
      ctx.globalAlpha = life;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 + 2.2 * life;
      ctx.beginPath();
      ctx.ellipse(ring.x, ringY, 12 + prog * 24, (12 + prog * 24) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();

      var label = ring.label || (scramble.reason === 'rim_miss' ? 'REB!' : 'BOLA SOLTA!');
      ctx.font = 'bold 8px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var textW = ctx.measureText ? ctx.measureText(label).width : label.length * 5;
      var pillW = Math.max(34, textW + 12);
      var pillH = 14;
      var pillX = ring.x - pillW / 2;
      var pillY = ringY - 30 - prog * 8;

      ctx.globalAlpha = Math.min(1, life * 1.1);
      ctx.fillStyle = 'rgba(15, 23, 34, 0.92)';
      ctx.fillRect(pillX, pillY, pillW, pillH);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(pillX, pillY, pillW, pillH);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, ring.x, pillY + pillH / 2 + 0.5);
      ctx.restore();
    }
  }

  NSB.match.looseBall = {
    predictLanding: predictLanding,
    createScramble: createScramble,
    activate: activate,
    updateScramble: updateScramble,
    drawScrambleEffects: drawScrambleEffects
  };
})(window.NSB);
