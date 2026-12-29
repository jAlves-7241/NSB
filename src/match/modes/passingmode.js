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

    var sp = env.situationParams || {};
    var passVariant = sp.passVariant || 'passing';
    var defSpdMult = sp.defSpeedMult || 1.0;
    var passDefsCount = typeof sp.passDefsCount === 'number' ? sp.passDefsCount : 2;
    var catchBonus = sp.catchRadiusBonus || 0;
    var defRatingStep = (env.oppRating - 50) * 0.03;

    var passer;
    var teammates;
    var passDefs;

    function makeTeammate(id, label, x, y, vx, vy, halfX, halfY, alley) {
      return {
        id: id, label: label, x: x, y: y, vx: vx, vy: vy,
        minX: Math.max(16, x - halfX), maxX: Math.min(R.W - 16, x + halfX),
        minY: Math.max(R.BASELINE_Y + 12, y - halfY), maxY: Math.min(R.HALFCOURT_Y - 14, y + halfY),
        chaseSpeed: 86 + Math.random() * 14,
        scatterX: (Math.random() - 0.5) * 18,
        scatterY: (Math.random() - 0.5) * 14,
        alley: Boolean(alley), jumpZ: 0
      };
    }

    function makeDefender(x, y, phase, amp, speedMult, dir, scatterX, scatterY) {
      return {
        x: x, y: y, curX: x, curY: y,
        phase: phase, amp: amp, dir: dir || 1,
        speed: (speedMult + defRatingStep) * defSpdMult,
        scatterX: scatterX || 0, scatterY: scatterY || 0,
        jumpZ: 0
      };
    }

    if (passVariant === 'hi_lo') {
      // 3v3 Hi-Lo interior entry: high-post passer, sealing big man, weakside cutter & wing.
      passer = { x: 170, y: 224 };
      teammates = [
        makeTeammate('hi_lo_big', '★', 170, 114, 10, 2, 16, 14, true),
        makeTeammate('hi_lo_cutter', 'C1', 82, 136, 24, -12, 32, 30, false),
        makeTeammate('hi_lo_wing', '3PT', 48, 186, 8, 5, 25, 18, false)
      ];
      passDefs = [
        makeDefender(170, 146, 0.6, 15, 2.0, 1, 0, 0),
        makeDefender(118, 160, 2.2, 24, 1.85, 1, 6, 2),
        makeDefender(76, 174, 4.0, 18, 1.7, 1, -5, 3)
      ];
    } else if (passVariant === 'skip_zone') {
      // 4v4 skip pass vs shifting 2-3 zone: strongside wing passer, weakside 3PT/wing/corner + dunker spot.
      var leftSide = Math.random() < 0.5;
      var sideDir = leftSide ? 1 : -1;
      var courtMirror = function (x) { return leftSide ? x : R.W - x; };
      passer = { x: leftSide ? 56 : 284, y: 198 };
      teammates = [
        makeTeammate('zone_corner', '3PT', courtMirror(306), 82, 4 * sideDir, 3, 12, 10, false),
        makeTeammate('zone_wing', 'C1', courtMirror(272), 166, -18 * sideDir, -8, 26, 26, false),
        makeTeammate('zone_dunker', '★', courtMirror(170), 108, 10 * sideDir, -6, 18, 16, true)
      ];
      var pair1Speed = 1.9;
      var pair2Speed = 1.6;
      passDefs = [
        makeDefender(courtMirror(112), 196, 0.4, 22, pair1Speed, sideDir, 8, 0),
        makeDefender(courtMirror(192), 190, 0.4, 22, pair1Speed, sideDir, -8, 0),
        makeDefender(courtMirror(104), 134, 2.5, 18, pair2Speed, sideDir, 6, 2),
        makeDefender(courtMirror(198), 124, 2.5, 18, pair2Speed, sideDir, -6, 2)
      ];
    } else {
      var origins = [
        { x: 170, y: 248 },
        { x: 64, y: 212 },
        { x: 276, y: 212 }
      ];
      passer = origins[Math.floor(Math.random() * origins.length)];
      teammates = [
        { id: 'safe', label: 'C1', x: 74, y: 158, vx: 26, vy: -10, minX: 46, maxX: 138, minY: 96, maxY: 186, alley: false, jumpZ: 0, chaseSpeed: 92, scatterX: 5, scatterY: -3 },
        { id: 'alley', label: '★', x: 252, y: 112, vx: -38, vy: -14, minX: 146, maxX: 280, minY: 76, maxY: 142, alley: true, jumpZ: 0, chaseSpeed: 96, scatterX: -5, scatterY: -4 }
      ];
      passDefs = [];
      if (passDefsCount >= 1) {
        passDefs.push(makeDefender(118, 186, 0.4, 26, 1.9, 1, 6, 2));
      }
      if (passDefsCount >= 2) {
        var defaultDef2 = makeDefender(214, 152, 2.1, 34, 2.1, 1, -6, 2);
        defaultDef2.speed = (2.1 + (env.oppRating - 50) * 0.035) * defSpdMult;
        passDefs.push(defaultDef2);
      }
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

    var looseBall = NSB.match.looseBall;
    var scramble = NSB.match.looseBall ? NSB.match.looseBall.createScramble() : null;
    var scrambleActive = false;
    var scrambleTimer = 0;
    var scrambleRecoverTimer = 0;
    var scrambleDuration = 0.65;
    var pendingOutcome = null;

    function hasLooseBallUpdater() {
      return Boolean(looseBall && scramble && typeof looseBall.updateScramble === 'function');
    }

    function updateLooseBallScramble(dt) {
      if (!hasLooseBallUpdater()) return;
      var actors = [];
      teammates.forEach(function (tm) { actors.push({ ref: tm, team: 'off', speed: 98 }); });
      passDefs.forEach(function (d) { actors.push({ ref: d, team: 'def', speed: 106, useCurXY: true }); });
      looseBall.updateScramble(scramble, pBall, actors, dt, { audio: audio, particles: env.particles });
    }

    function stepLooseBallPhysics(dt) {
      if (scramble && scramble.recovered) return;
      pBall.x = R.clamp(pBall.x + pBall.vx * dt, 14, R.W - 14);
      pBall.y = R.clamp(pBall.y + pBall.vy * dt, R.BASELINE_Y + 8, (R.COURT_BOTTOM || R.H) - 18);
      pBall.vz -= R.GRAVITY * dt;
      pBall.z += pBall.vz * dt;
      if (pBall.z <= 0) {
        pBall.z = 0;
        if (pBall.vz < -16) {
          pBall.vz = Math.abs(pBall.vz) * 0.48;
          if (audio) audio.bounce();
        } else {
          pBall.vz = 0;
        }
        pBall.vx *= 0.78;
        pBall.vy *= 0.78;
      }
      pBall.spin += dt * 8;
    }

    function steerTeammateToLooseBall(tm, dt) {
      var tx = pBall.x + (tm.scatterX || 0);
      var ty = pBall.y + (tm.scatterY || 0);
      var dx = tx - tm.x;
      var dy = ty - tm.y;
      var d = Math.hypot(dx, dy);
      if (d > 0.001) {
        var step = Math.min(d, (tm.chaseSpeed || 88) * dt);
        tm.x += (dx / d) * step;
        tm.y += (dy / d) * step;
      }
      tm.x = R.clamp(tm.x, 16, R.W - 16);
      tm.y = R.clamp(tm.y, R.BASELINE_Y + 10, R.HALFCOURT_Y - 12);
    }

    function steerDefenderToLooseBall(d, dt) {
      var tx = pBall.x + (d.scatterX || 0);
      var ty = pBall.y + (d.scatterY || 0);
      var dx = tx - d.curX;
      var dy = ty - d.curY;
      var dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        var step = Math.min(dist, (d.chaseSpeed || 84) * dt);
        d.curX += (dx / dist) * step;
        d.curY += (dy / dist) * step;
      }
      d.curX = R.clamp(d.curX, 16, R.W - 16);
      d.curY = R.clamp(d.curY, R.BASELINE_Y + 10, R.HALFCOURT_Y - 12);
    }

    function startDeflectionScramble(outcome, banner, color) {
      if (scrambleActive || pendingOutcome || env.isFinished()) return;
      pendingOutcome = { result: outcome, banner: banner, color: color };
      scrambleActive = true;
      scrambleTimer = 0;
      scrambleRecoverTimer = 0;
      pBall.flying = true;
      pBall.vx = -pBall.vx * 0.35 + (Math.random() - 0.5) * 60;
      pBall.vy = pBall.vy * 0.25 + 45;
      pBall.vz = 55;
      pBall.x = R.clamp(pBall.x, 14, R.W - 14);
      pBall.y = R.clamp(pBall.y, R.BASELINE_Y + 8, R.H - 14);
      if (looseBall && scramble) {
        if (typeof looseBall.activate === 'function') {
          looseBall.activate(scramble, pBall, 'deflection');
        }
      }
      if (env.triggerShake) env.triggerShake(3.2, 0.14);
    }

    env.setStatus('Passe automático: arrasta na direção do corte! Volta ao início para cancelar.');

    var activePointerId = null;
    function onPointerDown(e) {
      if (env.isFinished() || pBall.flying || assistSeq) return;
      if (activePointerId !== null && activePointerId !== e.pointerId) return;
      activePointerId = e.pointerId;
      var pt = R.getCanvasPos(canvas, e);
      pDrag.active = true;
      pDrag.sx = pt.x; pDrag.sy = pt.y;
      pDrag.cx = pt.x; pDrag.cy = pt.y;
      pDrag.movedDist = 0;
      previewLaunch = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
    function onPointerMove(e) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (!pDrag.active || pBall.flying || assistSeq || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      pDrag.movedDist += Math.hypot(pt.x - pDrag.cx, pt.y - pDrag.cy);
      pDrag.cx = pt.x; pDrag.cy = pt.y;
    }
    function releasePass(e) {
      if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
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
      env.markBallReleased && env.markBallReleased();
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
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', releasePass);
    canvas.addEventListener('pointercancel', releasePass);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        PH.updateRings(bounceRings, dt);

        passDefs.forEach(function (d) {
          if (d.jumpZ > 0) d.jumpZ = Math.max(0, d.jumpZ - dt * 36);
          if (!assistSeq && !scrambleActive) {
            d.phase += dt * d.speed;
            d.curX = d.x + Math.sin(d.phase) * d.amp * (d.dir || 1);
            d.curY = d.y;
          }
        });

        // If teammate already caught the pass -> run live Catch-and-Finish Sequence!
        if (assistSeq) {
          assistSeq.update(dt);
          return;
        }

        if (scrambleActive) {
          scrambleTimer += dt;
          stepLooseBallPhysics(dt);
          if (hasLooseBallUpdater()) {
            updateLooseBallScramble(dt);
          } else {
            teammates.forEach(function (tm) { steerTeammateToLooseBall(tm, dt); });
            passDefs.forEach(function (d) { steerDefenderToLooseBall(d, dt); });
          }
          var ringFadeDone = true;
          if (scramble && scramble.recovered) {
            scrambleRecoverTimer += dt;
            ringFadeDone = !scramble.grabRing || scramble.grabRing.life <= 0 || scrambleRecoverTimer >= 0.35;
          }
          if ((scramble && scramble.recovered && ringFadeDone) || scrambleTimer >= scrambleDuration) {
            scrambleActive = false;
            if (pendingOutcome) {
              var finishedOutcome = pendingOutcome;
              pendingOutcome = null;
              if (!env.isFinished()) env.finish(finishedOutcome.result, finishedOutcome.banner, finishedOutcome.color);
            }
          }
          return;
        }

        teammates.forEach(function (tm) {
          if (scrambleActive) {
            steerTeammateToLooseBall(tm, dt);
            return;
          }
          tm.x += tm.vx * dt;
          tm.y += tm.vy * dt;
          if (tm.x < tm.minX) { tm.x = tm.minX; tm.vx = Math.abs(tm.vx); }
          else if (tm.x > tm.maxX) { tm.x = tm.maxX; tm.vx = -Math.abs(tm.vx); }
          if (tm.y < tm.minY) { tm.y = tm.minY; tm.vy = Math.abs(tm.vy); }
          else if (tm.y > tm.maxY) { tm.y = tm.maxY; tm.vy = -Math.abs(tm.vy); }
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
            } else if (scrambleActive) {
              pBall.vz = Math.abs(pBall.vz) * 0.5;
              pBall.vx *= 0.72;
              pBall.vy *= 0.72;
              if (pBall.vz < 14) pBall.vz = 0;
            } else {
              pBall.vz = 0;
            }
          }

          // Defender interception (lobs clear over z >= 28; bounce passes slip tighter at 11.5px!)
          if (!scrambleActive) {
            var interR = pBall.styleId === 'bounce' ? 11.5 : 14.5;
            for (var i = 0; i < passDefs.length; i++) {
              var df = passDefs[i];
              if (R.dist(pBall.x, pBall.y, df.curX, df.curY) < interR && pBall.z < 28) {
                df.jumpZ = 18;
                R.spawnBurst(env.particles, pBall.x, R.projectY(pBall.y, pBall.z), '#DF2935', 16);
                if (audio) audio.block();
                startDeflectionScramble({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, ratingDelta: -0.45,
                  commentary: 'Passe intercetado pela defesa! Antecipa melhor o espaço livre!'
                }, 'INTERCETADO!', '#DF2935');
                break;
              }
            }
          }

          if (!scrambleActive) {
            // Teammate catch -> trigger real animated Finish Sequence!
            var catchR = 21 + (passSkill / 99) * 10 * env.energyFactor + catchBonus;
            for (var j = 0; j < teammates.length; j++) {
              var tm = teammates[j];
              if (R.dist(pBall.x, pBall.y, tm.x, tm.y) <= catchR && pBall.z < 68) {
                pBall.flying = false;
                var isTrueAlley = Boolean(tm.alley && (pBall.styleId === 'lob' || (!pBall.hasBounced && pBall.z >= 26)));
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
                  triggerShake: env.triggerShake,
                  onNetScore: function () { netRipple = 1.0; },
                  onComplete: function (out) {
                    env.finish(out.result, out.banner, out.color);
                  }
                });
                return;
              }
            }

            if (pBall.x < 8 || pBall.x > R.W - 8 || pBall.y < R.BASELINE_Y - 6 || pBall.y > R.H - 4 || pBall.t > 2.4) {
              startDeflectionScramble({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, ratingDelta: -0.4,
                commentary: 'Passe demasiado longo! A bola saiu pela linha final.'
              }, 'PERDA DE BOLA!', '#DF2935');
            }
          }
        }
      },

      draw: function () {
        var shake = assistSeq ? assistSeq.getShake() : { x: 0, y: 0 };
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx, env.courtTheme);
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
        if (!assistSeq && !scrambleActive) {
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
        if (looseBall && typeof looseBall.drawScrambleEffects === 'function') {
          looseBall.drawScrambleEffects(ctx, scramble);
        }
        if (assistSeq) assistSeq.drawEffects(ctx);

        ctx.restore();
      },

      destroy: function () {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', releasePass);
        canvas.removeEventListener('pointercancel', releasePass);
      }
    };
  };
})(window.NSB);
