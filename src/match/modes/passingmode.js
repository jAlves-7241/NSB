(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * Upgraded Passing Mode (powered by NSB.match.passHelper):
   * - Animated cut-direction arrows + pulsing aerial ★LOB halo over Alley-Oop cutter
   * - 3 distinct Pass Styles via Mini-Ball: ⬇ PASSE PICADO (real floor bounce!), ➡ PASSE DIRETO, ★ LOB / ALLEY-OOP
   * - Real post-catch live Finish Sequence: mid-air Alley-Oop Slam Dunk (with shockwave & shake),
   *   paint Cut Layup, or perimeter Catch-and-Shoot Jumper (+2 or +3 PTS for team)!
   */
  NSB.match.modes.passing = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var passSkill = env.skills.passing;

    var origins = [
      { x: 170, y: 248 },
      { x: 64, y: 212 },
      { x: 276, y: 212 }
    ];
    var passer = origins[Math.floor(Math.random() * origins.length)];

    var sp = env.situationParams || {};
    var defSpdMult = sp.defSpeedMult || 1.0;
    var passDefsCount = typeof sp.passDefsCount === 'number' ? sp.passDefsCount : 2;
    var catchBonus = sp.catchRadiusBonus || 0;

    var teammates = [
      { id: 'safe', label: 'C1', x: 74, y: 158, vx: 26, vy: -10, minX: 46, maxX: 138, minY: 96, maxY: 186, alley: false, jumpZ: 0 },
      { id: 'alley', label: '★', x: 252, y: 112, vx: -38, vy: -14, minX: 146, maxX: 280, minY: 76, maxY: 142, alley: true, jumpZ: 0 }
    ];
    var passDefs = [
      { x: 118, y: 186, curX: 118, curY: 186, phase: 0.4, amp: 26, speed: (1.9 + (env.oppRating - 50) * 0.03) * defSpdMult, jumpZ: 0 }
    ];
    if (passDefsCount >= 2) {
      passDefs.push({ x: 214, y: 152, curX: 214, curY: 152, phase: 2.1, amp: 34, speed: (2.1 + (env.oppRating - 50) * 0.035) * defSpdMult, jumpZ: 0 });
    }

    var pDrag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, movedDist: 0 };
    var pBall = {
      x: passer.x, y: passer.y, z: 14,
      vx: 0, vy: 0, vz: 0,
      flying: false, spin: 0, t: 0,
      styleId: 'chest', gravityMult: 0.85, canBounce: false, hasBounced: false
    };
    var bounceRings = [];
    var trail = [];
    var assistSeq = null;
    var netRipple = 0;
    var clockMs = 0;
    var previewLaunch = null;

    env.setStatus('Passe automático: arrasta na direção do corte! Volta ao início para cancelar.');

    canvas.addEventListener('pointerdown', function (e) {
      if (env.isFinished() || pBall.flying || assistSeq) return;
      var pt = R.getCanvasPos(canvas, e);
      pDrag.active = true;
      pDrag.sx = pt.x; pDrag.sy = pt.y;
      pDrag.cx = pt.x; pDrag.cy = pt.y;
      pDrag.movedDist = 0;
      previewLaunch = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!pDrag.active || pBall.flying || assistSeq || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      pDrag.movedDist += Math.hypot(pt.x - pDrag.cx, pt.y - pDrag.cy);
      pDrag.cx = pt.x; pDrag.cy = pt.y;
    });
    function releasePass() {
      if (!pDrag.active || pBall.flying || assistSeq || env.isFinished()) return;
      var dx = pDrag.cx - pDrag.sx;
      var dy = pDrag.cy - pDrag.sy;
      var moved = pDrag.movedDist;
      var prevTm = previewLaunch ? previewLaunch.targetTm : null;
      pDrag.active = false;
      previewLaunch = null;
      if (env.setPadCue) env.setPadCue('idle', '');
      if (PH.isCancelZone(dx, dy, moved)) return;
      var l = PH.computeAutoPassLaunch(passer, dx, dy, teammates, passDefs, 140, null, prevTm);
      if (!l) return;
      pBall.flying = true;
      pBall.vx = l.vx; pBall.vy = l.vy; pBall.vz = l.vz;
      pBall.styleId = l.style.id;
      pBall.gravityMult = l.gravityMult;
      pBall.canBounce = l.canBounce;
      pBall.hasBounced = false;
      pBall.t = 0;
      trail = [];
      if (audio) audio.pass();
      env.setStatus(l.style.label + ' em voo...');
    }
    canvas.addEventListener('pointerup', releasePass);
    canvas.addEventListener('pointercancel', releasePass);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        PH.updateRings(bounceRings, dt);

        passDefs.forEach(function (d) {
          if (d.jumpZ > 0) d.jumpZ = Math.max(0, d.jumpZ - dt * 36);
          if (!assistSeq) {
            d.phase += dt * d.speed;
            d.curX = d.x + Math.sin(d.phase) * d.amp;
            d.curY = d.y;
          }
        });

        // If teammate already caught the pass -> run live Catch-and-Finish Sequence!
        if (assistSeq) {
          assistSeq.update(dt);
          return;
        }

        teammates.forEach(function (tm) {
          tm.x += tm.vx * dt;
          tm.y += tm.vy * dt;
          if (tm.x < tm.minX || tm.x > tm.maxX) tm.vx = -tm.vx;
          if (tm.y < tm.minY || tm.y > tm.maxY) tm.vy = -tm.vy;
        });

        if (pBall.flying && !env.isFinished()) {
          var spin = env.getSpin();
          pBall.t += dt;
          pBall.vx += (-spin.x * 42) * dt;
          pBall.x += pBall.vx * dt;
          pBall.y += pBall.vy * dt;
          pBall.vz -= R.GRAVITY * pBall.gravityMult * dt;
          pBall.z += pBall.vz * dt;
          pBall.spin += dt * 13;

          trail.push({ x: pBall.x, y: R.projectY(pBall.y, Math.max(0, pBall.z)), life: 1.0 });
          if (trail.length > 12) trail.shift();

          // Real Bounce Pass floor bounce!
          if (pBall.z <= 0) {
            pBall.z = 0;
            if (pBall.canBounce && !pBall.hasBounced) {
              pBall.hasBounced = true;
              pBall.vz = Math.abs(pBall.vz) * 0.85 + 65;
              bounceRings.push({ x: pBall.x, y: pBall.y, life: 1.0, color: '#38BDF8' });
              if (audio) audio.bounce();
            } else {
              pBall.vz = 0;
            }
          }

          // Defender interception (lobs clear over z >= 28; bounce passes slip tighter at 11.5px!)
          var interR = pBall.styleId === 'bounce' ? 11.5 : 14.5;
          for (var i = 0; i < passDefs.length; i++) {
            var df = passDefs[i];
            if (R.dist(pBall.x, pBall.y, df.curX, df.curY) < interR && pBall.z < 28) {
              df.jumpZ = 18;
              R.spawnBurst(env.particles, pBall.x, R.projectY(pBall.y, pBall.z), '#DF2935', 16);
              if (audio) audio.block();
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, ratingDelta: -0.45,
                commentary: 'Passe intercetado pela defesa! Antecipa melhor o espaço livre!'
              }, 'INTERCETADO!', '#DF2935');
              return;
            }
          }

          // Teammate catch -> trigger real animated Finish Sequence!
          var catchR = 21 + (passSkill / 99) * 10 * env.energyFactor + catchBonus;
          for (var j = 0; j < teammates.length; j++) {
            var tm = teammates[j];
            if (R.dist(pBall.x, pBall.y, tm.x, tm.y) <= catchR && pBall.z < 68) {
              pBall.flying = false;
              var isTrueAlley = tm.alley && (pBall.styleId === 'lob' || pBall.z >= 14);
              var isBounce = pBall.hasBounced;
              R.spawnBurst(env.particles, tm.x, R.projectY(tm.y, pBall.z), isTrueAlley ? '#F6AE2D' : '#2EAD4B', 14);
              env.setStatus(isTrueAlley ? '🔥 NO AR PARA O ALLEY-OOP!!' : 'Colega recebeu! A finalizar...');

              assistSeq = PH.createAssistSequence({
                teammate: tm,
                isAlleyOop: isTrueAlley,
                isBouncePass: isBounce,
                wasDriveKick: false,
                audio: audio,
                particles: env.particles,
                onNetScore: function () { netRipple = 1.0; },
                onComplete: function (out) {
                  env.finish(out.result, out.banner, out.color);
                }
              });
              return;
            }
          }

          if (pBall.x < 8 || pBall.x > R.W - 8 || pBall.y < R.BASELINE_Y - 6 || pBall.y > R.H - 4 || pBall.t > 2.4) {
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, ratingDelta: -0.4,
              commentary: 'Passe demasiado longo! A bola saiu pela linha final.'
            }, 'PERDA DE BOLA!', '#DF2935');
          }
        }
      },

      draw: function () {
        var shake = assistSeq ? assistSeq.getShake() : { x: 0, y: 0 };
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx);
        PH.drawBounceRings(ctx, bounceRings);

        // Live Auto Pass Style HUD Pill (top-left)
        var cancelling = pDrag.active && !pBall.flying && !assistSeq && PH.isCancelZone(pDrag.cx - pDrag.sx, pDrag.cy - pDrag.sy, pDrag.movedDist);
        var curLaunch = null;
        if (pDrag.active && !pBall.flying && !assistSeq && !cancelling) {
          var prevTmDraw = previewLaunch ? previewLaunch.targetTm : null;
          curLaunch = PH.computeAutoPassLaunch(passer, pDrag.cx - pDrag.sx, pDrag.cy - pDrag.sy, teammates, passDefs, 140, null, prevTmDraw);
          previewLaunch = curLaunch;
        }
        var style = cancelling
          ? { id: 'cancel', label: '✕ SOLTA P/ CANCELAR', color: '#EF4444' }
          : (curLaunch ? curLaunch.style : (pBall.flying ? PH.getPassStyle(pBall.styleId) : { id: 'auto', label: '🤖 PASSE AUTO', color: '#94A3B8' }));
        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 134, 20);
        ctx.strokeStyle = style.color;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(12, 8, 134, 20);
        ctx.fillStyle = style.color;
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(style.label, 18, 18);

        // Cutter direction arrows & aerial ★LOB halo
        if (!assistSeq) {
          teammates.forEach(function (tm) {
            var isAimedLob = Boolean(curLaunch && curLaunch.targetTm === tm && curLaunch.style.id === 'lob');
            PH.drawTeammateCue(ctx, tm, clockMs, isAimedLob);
          });
        }

        // Motion ribbon trail behind flying pass
        if (pBall.flying && trail.length > 1) {
          var tCol = pBall.styleId === 'lob' ? '246,174,45' : (pBall.styleId === 'bounce' ? '56,189,248' : '46,173,75');
          for (var i = 0; i < trail.length; i++) {
            var frac = (i + 1) / trail.length;
            ctx.fillStyle = 'rgba(' + tCol + ',' + (frac * 0.45).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(trail[i].x, trail[i].y, 2.2 + frac * 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        teammates.forEach(function (tm) {
          R.drawPlayerSprite(ctx, tm.x, tm.y, '#2EAD4B', tm.label, 11.5, tm.alley ? '#F6AE2D' : '#86EFAC', null, tm.jumpZ);
        });
        passDefs.forEach(function (d) {
          R.drawPlayerSprite(ctx, d.curX, d.curY, '#DF2935', 'DEF', 10.5, null, null, d.jumpZ);
        });
        R.drawPlayerSprite(ctx, passer.x, passer.y, '#F26419', 'TU', 12, '#F6AE2D', -Math.PI / 2);

        if (pDrag.active && !pBall.flying && !assistSeq) {
          if (cancelling) {
            if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
            PH.drawCancelCue(ctx, passer.x, passer.y);
          } else if (curLaunch) {
            if (env.setPadCue) env.setPadCue('idle', '');
            var spin = env.getSpin();
            var steps = Math.round(R.clamp(8 + (passSkill / 99) * 8 * env.energyFactor, 7, 15));
            PH.drawIntentReticle(ctx, 'pass', curLaunch.targetTm, curLaunch.style, clockMs);
            PH.drawPassPreview(ctx, passer.x, passer.y, curLaunch, spin.x, steps);
          }
        } else if (!pBall.flying && !assistSeq && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 122, R.H - 24, 244, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.6px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PASSE AUTO: ANTECIPA A SETA · VOLTA P/ CANCELAR', R.W / 2, R.H - 15);
        }

        var activeBall = assistSeq ? assistSeq.getBall() : pBall;
        R.drawBasketAndBall(ctx, activeBall, netRipple, 0);
        if (assistSeq) assistSeq.drawEffects(ctx);

        ctx.restore();
      }
    };
  };
})(window.NSB);
