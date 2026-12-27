(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * =========================================================================
   * REDESIGNED FAST-BREAK (Contra-Ataque Tático & Justo!)
   * =========================================================================
   * 3 Authentic Transition Variants (NO unfair chaser stripping you from behind!):
   *   1. 'breakaway_1v0' (after Steal / clean break):
   *        Defender starts far behind (~5.5m+) — pure smooth finish (layup/bank/pull-up),
   *        only threatens if you completely stall.
   *   2. '2v1' (Classic 2-on-1 Read):
   *        ONE single defender backpedals ahead in the paint (NO rear chaser!).
   *        As you approach the arc/FT line, the defender COMMITS:
   *          - Commits to YOU -> pass cleanly to open ★ teammate for dunk/layup!
   *          - Shades to ★ teammate -> your driving lane to the rim opens up!
   *   3. '1v1_euro' (1v1 Transition — Timing & Swipe Euro-Step OR Pull-Up!):
   *        ONE single defender backpedals squarely in front of you (neutral stance)
   *        and COMMITS LATE to one side (timing & recovery scaled by defender quality!):
   *          - Swipe Left/Right TOO EARLY -> defender recovers (slow if weak, fast if elite!)
   *          - Swipe open side ON TIME -> defender wrong-footed, clean lane to finish!
   *          - Swipe TOO LATE / wrong side -> OFFENSIVE FOUL (Charge!) or hard collision!
   *          - Drag DOWN/BACK anytime -> Pull-Up Jumper (2PT/3PT) before reaching defender!
   */
  NSB.match.modes.fastbreak = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var DH = NSB.match.dunkHelper;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var dribSkill = env.skills.dribbling;
    var speedSkill = typeof env.skills.speed === 'number' ? env.skills.speed : 30;
    var passSkill = env.skills.passing;
    var finishSkill = Math.round((env.skills.shooting2 + env.skills.dribbling) / 2);
    var pxPerM = R.PX_PER_METER || 21.0;

    var sp = env.situationParams || {};
    var variant = sp.fbVariant || (sp.hasTrailer ? '2v1' : (env.fromSteal ? '1v0' : '2v1'));
    var side = Math.random() < 0.5 ? -1 : 1;
    var defSpdMult = sp.chaserSpeedMult || 1.0;
    // Normalized skill & defender quality factors (0..1) + elite ceiling ramp
    var dribQ = R.clamp((dribSkill - 20) / 79, 0, 1);
    var spdQ = R.clamp((speedSkill - 20) / 79, 0, 1);
    var defQ = R.clamp((env.oppRating - 50) / 38, 0, 1);
    var eliteDef = Math.pow(defQ, 1.55);

    var runner = {
      x: R.HOOP_X + side * (variant === '1v1_euro' ? 12 : 38),
      y: variant === '1v1_euro' ? 260 : 256,
      vx: 0,
      vy: 0,
      dribblePhase: 0,
      jumpZ: 0,
      euroUsed: false,
      euroTimer: 0,
      euroDir: 0,
      euroOutcome: null // 'perfect' | 'early' | null
    };

    var trailer = (variant === '2v1') ? {
      label: '★',
      x: R.HOOP_X - side * 86,
      y: 244,
      vx: side * 14,
      vy: -56,
      alley: true,
      jumpZ: 0
    } : null;

    // 1v0 has a distant trailing chaser (~5.5-6.5m behind); 2v1 & 1v1_euro have ONE defender AHEAD!
    var chaser = (variant === '1v0') ? {
      x: R.HOOP_X - side * 44,
      y: 356, // ~5.3m behind runner! Fair unless you completely stall!
      jumpZ: 0
    } : null;

    // Late-commit distance & charge radius scale strictly with defender quality + elite ceiling!
    var euroCommitDist = R.clamp((65 - defQ * 14 - eliteDef * 10) / Math.sqrt(defSpdMult), 38, 68);
    var euroChargeDist = 20 + defQ * 5.5 + eliteDef * 3.0;

    var frontDef = (variant === '2v1' || variant === '1v1_euro') ? {
      x: R.HOOP_X + (variant === '1v1_euro' ? side * 6 : 0),
      y: variant === '1v1_euro' ? 158 : 158,
      jumpZ: 0,
      committed: null, // 'ball' | 'pass' (for 2v1)
      commitDecision: Math.random() < 0.56 ? 'ball' : 'pass',
      // For 1v1_euro: starts NEUTRAL, commits LATE to one side!
      stance: 'neutral', // 'neutral' | 'committed' | 'recovering' | 'wrong_footed'
      commitSide: (Math.random() < 0.5 ? -1 : 1),
      commitAnchorX: R.HOOP_X,
      commitAnchorY: 148,
      commitTimer: 0,
      recoverDelay: 0,
      recoverSpd: (54 + defQ * 88) * defSpdMult,
      stumbleTimer: 0,
      beaten: false
    } : null;

    var introTimer = 0.36;
    var commitSlowMoTimer = 0;
    var rimStallTimer = 0;
    var feedbackText = '';
    var feedbackColor = '#F6AE2D';
    var feedbackTimer = 0;
    var foulFlash = 0;
    var drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, startTime: 0, movedDist: 0, mode: 'undecided' };
    var ball = {
      x: runner.x, y: runner.y, z: 16,
      vx: 0, vy: 0, vz: 0, spin: 0,
      flying: false, scored: false, banked: false, rimHits: 0, floorBounces: 0, flightTime: 0,
      intent: 'shoot', styleId: 'chest', gravityMult: 1.0, canBounce: false, hasBounced: false,
      shotIs3: false
    };
    var assistSeq = null;
    var dunkSeq = null;
    var bounceRings = [];
    var netRipple = 0;
    var backboardFlash = 0;
    var clockMs = 0;

    function getDunkOpp() {
      if (ball.flying || assistSeq || dunkSeq || env.isFinished() || !DH) return null;
      return DH.getOpportunity(runner, [frontDef, chaser], env.skills);
    }

    function isDunkReadyNow() {
      return Boolean(getDunkOpp());
    }

    function launchOneTapDunk() {
      var opp = getDunkOpp();
      if (!opp) return false;
      drag.active = false;
      drag.mode = 'undecided';
      dunkSeq = DH.createDunkSequence({
        player: runner,
        posterDefender: opp.mode === 'poster' ? opp.defender : null,
        skills: env.skills,
        oppRating: env.oppRating,
        canvas: canvas,
        setPadCue: env.setPadCue,
        audio: audio,
        particles: env.particles,
        drive: 1,
        ratingDelta: runner.euroOutcome === 'perfect' ? 1.15 : 0.96,
        banner: opp.mode === 'poster' ? null : (runner.euroOutcome === 'perfect' ? 'EURO-STEP SLAM!! 🔥' : null),
        commentary: runner.euroOutcome === 'perfect'
          ? 'EURO-STEP + AFUNDANÇO MONSTRUOSO!! Limpaste o defesa e esmagaste o aro! (+2 PTS)'
          : 'AFUNDANÇO EM CONTRA-ATAQUE!! Explodiste para o aro sem oposição! (+2 PTS)',
        onRimSlam: function () {
          netRipple = 1.0;
          backboardFlash = 0.85;
        },
        onComplete: function (out) {
          env.finish(out.result, out.banner, out.color);
        }
      });
      return true;
    }

    function showFeedback(txt, col, dur) {
      feedbackText = txt;
      feedbackColor = col || '#F6AE2D';
      feedbackTimer = dur || 0.95;
    }

    function triggerEuroStep(swipeDir) {
      if (variant !== '1v1_euro' || runner.euroUsed || ball.flying || assistSeq || env.isFinished() || !frontDef) return;
      var dir = swipeDir >= 0 ? 1 : -1;
      drag.active = false;
      drag.mode = 'undecided';
      runner.euroUsed = true;
      runner.euroDir = dir;

      var distNow = R.dist(frontDef.x, frontDef.y, runner.x, runner.y);

      // 1. WRONG SIDE: Swiped straight into the side the defender just sealed! -> OFFENSIVE FOUL!
      if (frontDef.stance === 'committed' && dir === frontDef.commitSide) {
        foulFlash = 0.5;
        R.spawnBurst(env.particles, runner.x, runner.y, '#EF4444', 22);
        if (audio) audio.whistle();
        env.finish({
          success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
          steal: 0, rebound: 0, drive: 0, turnover: true,
          committedFoul: true, foulGuaranteed: true, foulType: 'offensive_foul',
          ratingDelta: -0.58,
          commentary: 'FALTA ATACANTE!! Fizeste o Euro-Step para o lado que o defesa fechou!'
        }, 'FALTA ATACANTE!', '#DF2935');
        return;
      }

      // 2. TOO LATE: Defender already planted and you are on top of them -> CHARGE / COLLISION!
      if (frontDef.stance === 'committed' && distNow < euroChargeDist) {
        foulFlash = 0.5;
        R.spawnBurst(env.particles, runner.x, runner.y, '#EF4444', 22);
        if (frontDef.commitTimer >= 0.08) {
          if (audio) audio.whistle();
          env.finish({
            success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, rebound: 0, drive: 0, turnover: true,
            committedFoul: true, foulGuaranteed: true, foulType: 'offensive_foul',
            ratingDelta: -0.55,
            commentary: 'FALTA ATACANTE! Euro-Step tarde demais — o defesa já tinha os pés fixos!'
          }, 'FALTA ATACANTE!', '#DF2935');
        } else {
          if (audio) audio.block();
          env.finish({
            success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
            steal: 0, rebound: 0, drive: 0, turnover: true,
            ratingDelta: -0.46,
            commentary: 'Choque duro com o defesa! Faz o Euro-Step um instante antes do contacto!'
          }, 'CHOQUE!', '#DF2935');
        }
        return;
      }

      var sidestepW = 44 + dribQ * 16;
      var tgtX = R.clamp(runner.x + dir * sidestepW, 42, R.W - 42);
      var tgtY = R.clamp(runner.y - (42 + spdQ * 10), R.HOOP_Y + 32, 206);
      var dx = tgtX - runner.x;
      var dy = tgtY - runner.y;
      var len = Math.max(1, Math.hypot(dx, dy));

      // 3. PERFECT TIMING (SWEET SPOT!): Defender committed to the opposite side -> WRONG-FOOTED!
      if (frontDef.stance === 'committed' && dir === -frontDef.commitSide) {
        runner.euroOutcome = 'perfect';
        runner.euroTimer = 0.42;
        var perfectBurst = (116 + spdQ * 64 + dribQ * 28) * env.energyFactor;
        runner.vx = (dx / len) * perfectBurst;
        runner.vy = (dy / len) * perfectBurst;
        frontDef.stance = 'wrong_footed';
        frontDef.beaten = true;
        frontDef.stumbleTimer = 0.72 + (1 - defQ) * 0.40;
        commitSlowMoTimer = 0;
        showFeedback('⚡ EURO-STEP PERFEITO!', '#38BDF8', 0.95);
        if (audio) audio.bounce();
        R.spawnBurst(env.particles, runner.x, runner.y, '#38BDF8', 16);
        return;
      }

      // 4. TOO EARLY: Defender was still neutral/balanced -> Defender RECOVERS (speed scaled by quality!)
      runner.euroOutcome = 'early';
      runner.euroTimer = 0.38;
      var earlyBurst = (104 + spdQ * 54 + dribQ * 22) * env.energyFactor;
      runner.vx = (dx / len) * earlyBurst;
      runner.vy = (dy / len) * earlyBurst;
      frontDef.stance = 'recovering';
      frontDef.beaten = false;
      // Weak defender hesitates (~0.28s) and slides slowly; elite defender recovers almost immediately (~0.04s) & fast!
      frontDef.recoverDelay = R.clamp((0.28 - defQ * 0.16 - eliteDef * 0.08) / Math.sqrt(defSpdMult), 0.04, 0.30);
      frontDef.recoverSpd = (48 + defQ * 74 + eliteDef * 46) * defSpdMult;
      showFeedback('CEDO! DEFESA RECUPERA', '#F59E0B', 1.05);
      if (audio) audio.bounce();
      R.spawnBurst(env.particles, runner.x, runner.y, '#F59E0B', 10);
    }

    function onKeyDown(e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq) return;
      if (e.code === 'Space' && isDunkReadyNow()) {
        e.preventDefault();
        launchOneTapDunk();
        return;
      }
      if (variant !== '1v1_euro' || runner.euroUsed) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        triggerEuroStep(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        triggerEuroStep(1);
      }
    }
    window.addEventListener('keydown', onKeyDown);

    var fbLastIntent = null;

    function computeFinishLaunch(dx, dy) {
      var pullX = -dx;
      var pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 135);
      if (pullLen < (PH ? PH.CANCEL_PULL_RADIUS : 18)) return null;
      var dirX = pullX / pullLen;
      var dirY = pullY / pullLen;
      var spin = env.getSpin();

      if (trailer && PH) {
        var tmMatch = PH.classifyShotOrPass(runner, dirX, dirY, [trailer], fbLastIntent, trailer);
        if (tmMatch) {
          var pL = PH.computeAutoPassLaunch(runner, dx, dy, [trailer], frontDef ? [frontDef] : [], 135, trailer);
          if (pL) {
            fbLastIntent = 'pass';
            return {
              intent: 'pass',
              targetTm: trailer,
              passLaunch: pL,
              vx: pL.vx, vy: pL.vy, vz: pL.vz,
              styleId: pL.style.id,
              gravityMult: pL.gravityMult,
              canBounce: pL.canBounce,
              power: pL.power
            };
          }
        }
      }

      fbLastIntent = 'shoot';
      var targetDist = pullLen * 2.05;
      var flightT = R.clamp(0.46 + targetDist / 380 + spin.y * 0.14, 0.42, 1.22);
      var horizSpeed = targetDist / flightT;
      var vz0 = ((R.RIM_Z - 18) + 0.5 * R.GRAVITY * flightT * flightT) / flightT;
      return {
        intent: 'shoot',
        targetTm: null,
        vx: dirX * horizSpeed,
        vy: dirY * horizSpeed,
        vz: vz0,
        flightT: flightT,
        styleId: 'shoot',
        gravityMult: 1.0,
        canBounce: false,
        power: R.clamp(pullLen / 100, 0, 1)
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq) return;
      var pt = R.getCanvasPos(canvas, e);

      drag.active = true;
      drag.sx = pt.x; drag.sy = pt.y;
      drag.cx = pt.x; drag.cy = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      drag.mode = (variant === '1v1_euro' && !runner.euroUsed) ? 'undecided' : 'shoot';
      fbLastIntent = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.active || ball.flying || assistSeq || dunkSeq || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
      drag.cx = pt.x; drag.cy = pt.y;

      if (variant === '1v1_euro' && !runner.euroUsed && drag.mode === 'undecided') {
        var dx = drag.cx - drag.sx;
        var dy = drag.cy - drag.sy;
        var dLen = Math.hypot(dx, dy);
        if (dLen >= 16) {
          // Horizontal swipe -> instant Euro-Step in chosen direction!
          if (Math.abs(dx) > Math.abs(dy) * 1.15 && dy < 24) {
            if (Math.abs(dx) >= 24) {
              triggerEuroStep(dx > 0 ? 1 : -1);
            }
          } else if (dy >= 14) {
            // Pulling downward/back (slingshot) -> Pull-Up Jumper!
            drag.mode = 'shoot';
          }
        }
      }
    });
    function releaseFinish() {
      if (!drag.active || ball.flying || assistSeq || dunkSeq || env.isFinished()) return;
      var dx = drag.cx - drag.sx;
      var dy = drag.cy - drag.sy;
      var dur = performance.now() - drag.startTime;
      var moved = drag.movedDist;
      var wasTap = moved < 13 && dur <= 260;
      var mode = drag.mode;
      drag.active = false;
      drag.mode = 'undecided';

      // ONE-TAP DUNK when open under/near the rim (if unlocked by stats!)
      if (wasTap && isDunkReadyNow()) {
        launchOneTapDunk();
        return;
      }

      if (PH && PH.isCancelZone(dx, dy, moved)) {
        fbLastIntent = null;
        if (env.setPadCue) env.setPadCue('idle', '');
        return;
      }

      // Quick shorter horizontal flick on release -> Euro-Step!
      if (variant === '1v1_euro' && !runner.euroUsed && mode === 'undecided') {
        if (Math.abs(dx) >= 14 && Math.abs(dx) > Math.abs(dy) * 1.05 && dy < 24) {
          triggerEuroStep(dx > 0 ? 1 : -1);
          return;
        }
      }

      var launch = computeFinishLaunch(dx, dy);
      if (!launch) { fbLastIntent = null; return; }

      ball.flying = true;
      ball.intent = launch.intent || 'shoot';
      ball.styleId = launch.styleId || 'shoot';
      ball.gravityMult = launch.gravityMult || 1.0;
      ball.canBounce = Boolean(launch.canBounce);
      ball.hasBounced = false;
      ball.shotIs3 = (ball.intent === 'shoot') && R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) >= 142;
      ball.x = runner.x;
      ball.y = runner.y;
      ball.z = 18;
      ball.vx = launch.vx;
      ball.vy = launch.vy;
      ball.vz = launch.vz;
      ball.flightTime = 0;
      runner.jumpZ = ball.intent === 'pass' ? 6 : 18;
      if (frontDef && !frontDef.beaten && R.dist(frontDef.x, frontDef.y, runner.x, runner.y) < 58) {
        frontDef.jumpZ = 22;
      }
      if (chaser && R.dist(chaser.x, chaser.y, runner.x, runner.y) < 55) {
        chaser.jumpZ = 20;
      }
      if (audio) audio.pass();
    }
    canvas.addEventListener('pointerup', releaseFinish);
    canvas.addEventListener('pointercancel', releaseFinish);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (backboardFlash > 0) backboardFlash = Math.max(0, backboardFlash - dt * 3.2);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (commitSlowMoTimer > 0) commitSlowMoTimer = Math.max(0, commitSlowMoTimer - dt);
        if (runner.jumpZ > 0 && !dunkSeq) runner.jumpZ = Math.max(0, runner.jumpZ - dt * 34);
        if (chaser && chaser.jumpZ > 0 && !dunkSeq) chaser.jumpZ = Math.max(0, chaser.jumpZ - dt * 34);
        if (frontDef && frontDef.jumpZ > 0 && !dunkSeq) frontDef.jumpZ = Math.max(0, frontDef.jumpZ - dt * 34);
        if (frontDef && frontDef.stumbleTimer > 0) frontDef.stumbleTimer = Math.max(0, frontDef.stumbleTimer - dt);
        if (PH) PH.updateRings(bounceRings, dt);
        if (introTimer > 0) introTimer = Math.max(0, introTimer - dt);

        if (dunkSeq) {
          dunkSeq.update(dt);
          return;
        }

        if (assistSeq) {
          assistSeq.update(dt);
          return;
        }

        if (!ball.flying && !env.isFinished()) {
          // Comfortable focus slow-mo while aiming a shot, OR brief readable window on late commit / dunk takeoff!
          var aimingShot = drag.active && drag.mode === 'shoot' && drag.movedDist >= 10;
          var dunkOpp = getDunkOpp();
          var dunkReady = Boolean(dunkOpp);
          var nearRimGather = dunkReady || (variant === '1v1_euro' && runner.euroUsed && runner.y < R.HOOP_Y + 58);
          var timeScale = aimingShot
            ? 0.34
            : (commitSlowMoTimer > 0 && !runner.euroUsed ? 0.66 : (nearRimGather ? 0.58 : 1.0));
          var effDt = dt * timeScale;

          // Update diegetic thumb-pad cues!
          if (env.setPadCue) {
            if (dunkOpp && dunkOpp.mode === 'poster') {
              env.setPadCue('steal', '💥 TOCA (TAP): POSTERIZAR!! · ↓ BANDEJA');
            } else if (dunkReady) {
              env.setPadCue('steal', '🔥 TOCA (TAP): AFUNDAR! · ↓ BANDEJA');
            } else if (variant === '1v1_euro') {
              if (runner.euroUsed) {
                env.setPadCue('contest', '↓ ARRASTA PARA FINALIZAR NO ARO!');
              } else if (frontDef && frontDef.stance === 'committed') {
                var openTxt = frontDef.commitSide > 0 ? '⬅ SWIPE ESQUERDA AGORA!' : '➡ SWIPE DIREITA AGORA!';
                env.setPadCue('steal', openTxt);
              } else {
                env.setPadCue('idle', '⬅➡ SWIPE: EURO-STEP · ↓ ARRASTA: PULL-UP');
              }
            } else {
              env.setPadCue('idle', variant === '2v1' ? '↓ ARRASTA: PASSAR ★ OU FINALIZAR' : '↓ ARRASTA PARA FINALIZAR');
            }
          }

          if (trailer) {
            trailer.x = R.clamp(trailer.x + trailer.vx * effDt, 40, R.W - 40);
            trailer.y = R.clamp(trailer.y + trailer.vy * effDt, R.HOOP_Y + 26, R.H - 36);
          }

          runner.dribblePhase += effDt * 14;

          var distToRimNow = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y + 10);
          var stallingAtRim = (distToRimNow <= 32 || runner.y <= R.HOOP_Y + 26);

          if (runner.euroTimer > 0) {
            // Active Euro-Step sidestep burst!
            var euroStepDt = aimingShot ? dt * 0.35 : dt;
            runner.euroTimer -= euroStepDt;
            runner.x = R.clamp(runner.x + runner.vx * euroStepDt, 30, R.W - 30);
            runner.y = R.clamp(runner.y + runner.vy * euroStepDt, R.HOOP_Y + 22, R.HALFCOURT_Y - 20);
          } else {
            var toHoopX = R.HOOP_X - runner.x;
            var toHoopY = (R.HOOP_Y + 12) - runner.y;
            var dH = Math.hypot(toHoopX, toHoopY);
            var baseRunSpd = (44 + spdQ * 34 + dribQ * 8) * env.energyFactor;
            // Smoothly decelerate under the rim instead of abrupt traveling!
            var rimBrake = dH <= 22 ? 0.0 : (dH <= 42 ? ((dH - 22) / 20) * 0.65 : 1.0);
            var runSpd = baseRunSpd * rimBrake;
            if (dH > 18 && runSpd > 0.5) {
              runner.x += (toHoopX / dH) * runSpd * effDt;
              runner.y += (toHoopY / dH) * runSpd * effDt;
            }
          }

          if (stallingAtRim) {
            rimStallTimer += dt * (aimingShot ? 0.45 : 1.0);
            if (rimStallTimer > 0.25 && feedbackTimer <= 0 && !dunkReady) {
              showFeedback('⚠️ FINALIZA AGORA!', '#F59E0B', 0.45);
            }
          } else {
            rimStallTimer = 0;
          }

          // 1v0 Chaser: fair trailing pressure — accelerates to swat you if you stall under the rim!
          if (chaser) {
            var cAng = Math.atan2(runner.y - chaser.y, runner.x - chaser.x);
            var stallChaseBoost = stallingAtRim ? 1.85 : 1.0;
            var cSpd = (72 + (env.oppRating - 50) * 0.72) * (introTimer > 0 ? 0.4 : 1.0) * defSpdMult * stallChaseBoost;
            var chaserDt = stallingAtRim ? (dt * (aimingShot ? 0.55 : 1.0)) : effDt;
            chaser.x += Math.cos(cAng) * cSpd * chaserDt;
            chaser.y += Math.sin(cAng) * cSpd * chaserDt;

            if (R.dist(chaser.x, chaser.y, runner.x, runner.y) < (stallingAtRim ? 22 : 17)) {
              chaser.jumpZ = 24;
              R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 18);
              if (audio) audio.block();
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.45,
                commentary: stallingAtRim
                  ? 'Abrandaste debaixo do cesto e o defesa recuperou a tempo para o ABAFÃO!'
                  : 'Demoraste demasiado no 1v0! O defesa conseguiu recuperar!'
              }, stallingAtRim ? 'ABAFÃO!' : 'APANHADO!', '#DF2935');
              return;
            }
          }

          // 2v1 / 1v1_euro Front Defender (clean basketball read!)
          if (frontDef) {
            var defSpd = (56 + (env.oppRating - 50) * 0.75) * defSpdMult;
            if (variant === '2v1' && trailer) {
              if (!frontDef.committed && runner.y < 214) {
                frontDef.committed = frontDef.commitDecision;
              }
              var tgtX, tgtY;
              if (frontDef.committed === 'ball') {
                // Commits to ball-handler -> trailer is WIDE OPEN for pass/alley-oop!
                tgtX = runner.x * 0.85 + R.HOOP_X * 0.15;
                tgtY = R.clamp(runner.y - 26, R.HOOP_Y + 24, 186);
              } else if (frontDef.committed === 'pass') {
                // Shades toward trailer to deny pass -> your lane to the rim is OPEN!
                tgtX = trailer.x * 0.72 + R.HOOP_X * 0.28;
                tgtY = R.clamp(trailer.y - 8, R.HOOP_Y + 24, 174);
              } else {
                // Backpedal between ball & trailer
                tgtX = (runner.x + trailer.x) * 0.5;
                tgtY = R.clamp(runner.y - 68, R.HOOP_Y + 34, 168);
              }
              var fAng = Math.atan2(tgtY - frontDef.y, tgtX - frontDef.x);
              var fDist = R.dist(frontDef.x, frontDef.y, tgtX, tgtY);
              if (fDist > 3) {
                frontDef.x += Math.cos(fAng) * Math.min(fDist, defSpd * effDt);
                frontDef.y += Math.sin(fAng) * Math.min(fDist, defSpd * effDt);
              }
            } else if (variant === '1v1_euro') {
              var dToRunner = R.dist(frontDef.x, frontDef.y, runner.x, runner.y);

              if (frontDef.stance === 'neutral') {
                // Backpedal squarely toward the paint — NO early lean!
                // Leaves room near the 3PT/high-post for a Pull-Up, then anchors at the paint to commit LATE!
                var nTgtX = runner.x;
                var nTgtY = R.clamp(runner.y - 72, R.HOOP_Y + 44, 162);
                var nSpd = (38 + defQ * 20) * defSpdMult;
                var nDx = nTgtX - frontDef.x;
                var nDy = nTgtY - frontDef.y;
                if (Math.abs(nDx) > 1.5) frontDef.x += Math.sign(nDx) * Math.min(Math.abs(nDx), (66 + defQ * 48) * effDt);
                if (Math.abs(nDy) > 1.5) frontDef.y += Math.sign(nDy) * Math.min(Math.abs(nDy), nSpd * effDt);

                // LATE COMMIT when runner approaches the commitment distance around the FT line / paint!
                if (!runner.euroUsed && runner.y <= 212 && (dToRunner <= euroCommitDist || (frontDef.y <= R.HOOP_Y + 48 && dToRunner <= euroCommitDist + 10))) {
                  frontDef.stance = 'committed';
                  frontDef.commitTimer = 0;
                  // Pick side keeping both lanes well inside the court
                  if (runner.x < 105) frontDef.commitSide = 1;
                  else if (runner.x > R.W - 105) frontDef.commitSide = -1;
                  frontDef.commitAnchorX = R.clamp(runner.x + frontDef.commitSide * (14 + defQ * 5), 48, R.W - 48);
                  frontDef.commitAnchorY = R.clamp(frontDef.y + 4, R.HOOP_Y + 34, 178);
                  commitSlowMoTimer = R.clamp(0.46 - defQ * 0.10 - eliteDef * 0.12, 0.22, 0.48);
                  if (audio) audio.click();
                }
              } else if (frontDef.stance === 'committed') {
                frontDef.commitTimer += effDt;
                // Snap briskly into planted stance on commitSide to seal that lane!
                var plantSpd = (95 + defQ * 75) * defSpdMult;
                var cDx = frontDef.commitAnchorX - frontDef.x;
                var cDy = frontDef.commitAnchorY - frontDef.y;
                var cD = Math.hypot(cDx, cDy);
                if (cD > 1.5) {
                  frontDef.x += (cDx / cD) * Math.min(cD, plantSpd * effDt);
                  frontDef.y += (cDy / cD) * Math.min(cD, plantSpd * effDt);
                }
              } else if (frontDef.stance === 'recovering') {
                // Early Euro-Step: defender reacts after delay and slides to recover!
                if (frontDef.recoverDelay > 0) {
                  frontDef.recoverDelay = Math.max(0, frontDef.recoverDelay - effDt);
                } else {
                  var rTgtX = runner.x;
                  var rTgtY = R.clamp(runner.y - 22, R.HOOP_Y + 24, 178);
                  var rAng = Math.atan2(rTgtY - frontDef.y, rTgtX - frontDef.x);
                  var rDist = R.dist(frontDef.x, frontDef.y, rTgtX, rTgtY);
                  if (rDist > 2) {
                    frontDef.x += Math.cos(rAng) * Math.min(rDist, frontDef.recoverSpd * effDt);
                    frontDef.y += Math.sin(rAng) * Math.min(rDist, frontDef.recoverSpd * effDt);
                  }
                }
              } else if (frontDef.stance === 'wrong_footed') {
                // Perfect Euro-Step: momentum carries defender the wrong way briefly!
                if (frontDef.stumbleTimer > 0.32) {
                  frontDef.x = R.clamp(frontDef.x + frontDef.commitSide * 28 * effDt, 32, R.W - 32);
                } else if (stallingAtRim && rimStallTimer > 0.25) {
                  // If runner stalls under the basket instead of finishing, defender recovers for a chasedown block!
                  var recSpd = (86 + defQ * 64) * defSpdMult;
                  var recAng = Math.atan2(runner.y - frontDef.y, runner.x - frontDef.x);
                  frontDef.x += Math.cos(recAng) * recSpd * dt * (aimingShot ? 0.55 : 1.0);
                  frontDef.y += Math.sin(recAng) * recSpd * dt * (aimingShot ? 0.55 : 1.0);
                }
              }
            }

            // If stalling under the rim in 2v1 even when defender shaded pass, defender rotates back to block!
            if (variant === '2v1' && stallingAtRim && rimStallTimer > 0.25) {
              var rotSpd = (92 + defQ * 58) * defSpdMult;
              var rotAng = Math.atan2(runner.y - frontDef.y, runner.x - frontDef.x);
              frontDef.x += Math.cos(rotAng) * rotSpd * dt * (aimingShot ? 0.55 : 1.0);
              frontDef.y += Math.sin(rotAng) * rotSpd * dt * (aimingShot ? 0.55 : 1.0);
            }

            // Chasedown Block if you stall under the rim and defender closes in!
            if (stallingAtRim && rimStallTimer > 0.30 && R.dist(frontDef.x, frontDef.y, runner.x, runner.y) < 22) {
              frontDef.jumpZ = 24;
              R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 18);
              if (audio) audio.block();
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.44,
                commentary: 'Abrandaste demasiado debaixo do cesto e o defesa recuperou para o ABAFÃO!!'
              }, 'ABAFÃO!', '#DF2935');
              return;
            }

            // Collision with front defender if you run into them!
            var colR = (variant === '1v1_euro' && frontDef.stance === 'committed') ? 19 : 17;
            var canCollide = !frontDef.beaten && (variant !== '1v1_euro' || frontDef.stance !== 'wrong_footed') && (runner.euroTimer <= 0 || frontDef.stance === 'recovering');
            if (canCollide && R.dist(frontDef.x, frontDef.y, runner.x, runner.y) < colR) {
              R.spawnBurst(env.particles, runner.x, runner.y, '#DF2935', 18);
              if (variant === '1v1_euro' && frontDef.stance === 'committed' && frontDef.commitTimer >= 0.08) {
                foulFlash = 0.5;
                if (audio) audio.whistle();
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, turnover: true,
                  committedFoul: true, foulGuaranteed: true, foulType: 'offensive_foul',
                  ratingDelta: -0.55,
                  commentary: 'FALTA ATACANTE (CHARGE)! Demoraste demasiado — o defesa fixou os pés no teu caminho!'
                }, 'FALTA ATACANTE!', '#DF2935');
                return;
              }
              if (audio) audio.block();
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.44,
                commentary: variant === '2v1'
                  ? 'Chocaste com o defesa no 2v1! Quando ele fecha em ti, passa ao colega ★!'
                  : (frontDef.stance === 'recovering'
                    ? 'Fizeste o Euro-Step cedo demais! O defesa recuperou a posição e travou-te!'
                    : 'Chocaste com o defesa! Faz swipe lateral no momento certo ou faz pull-up antes!')
              }, frontDef.stance === 'recovering' ? 'RECUPEROU!' : 'TRAVADO!', '#DF2935');
              return;
            }
          }

          ball.x = runner.x + 10;
          ball.y = runner.y - 3;
          ball.z = Math.abs(Math.sin(runner.dribblePhase)) * 10 + 5;

          // Safety cap if somehow stalled under the rim with no defender close yet (> 1.8s)
          if (rimStallTimer >= 1.8) {
            if (audio) audio.block();
            R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 16);
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.42,
              commentary: 'Hesitaste demasiado debaixo do cesto e a defesa fechou-te para o abafão!'
            }, 'ABAFÃO!', '#DF2935');
            return;
          }
          return;
        }

        // Ball flight physics
        if (!ball.flying) return;
        var subSteps = 2;
        var subDt = dt / subSteps;
        var spin = env.getSpin();

        for (var s = 0; s < subSteps; s++) {
          var prevX = ball.x, prevY = ball.y, prevZ = ball.z;
          ball.flightTime += subDt;
          if (!ball.scored && ball.floorBounces === 0) {
            ball.vx += (-spin.x * 50) * subDt;
          }
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          ball.vz -= R.GRAVITY * ball.gravityMult * subDt;
          ball.z += ball.vz * subDt;
          ball.spin += subDt * (ball.floorBounces > 0 ? 5 : 11);

          // 2v1 Pass to Trailer
          if (trailer && ball.intent === 'pass') {
            trailer.x = R.clamp(trailer.x + trailer.vx * subDt * 0.65, 40, R.W - 40);
            trailer.y = R.clamp(trailer.y + trailer.vy * subDt * 0.65, R.HOOP_Y + 26, R.H - 36);

            if (ball.z <= 0) {
              ball.z = 0;
              if (ball.canBounce && !ball.hasBounced) {
                ball.hasBounced = true;
                ball.vz = Math.abs(ball.vz) * 0.85 + 65;
                bounceRings.push({ x: ball.x, y: ball.y, life: 1.0, color: '#38BDF8' });
                if (audio) audio.bounce();
              } else {
                ball.vz = 0;
              }
            }

            // Front defender intercepts ONLY if they shaded the pass AND pass goes right through them low!
            if (frontDef && !env.isFinished() && ball.flightTime > 0.06 && ball.z < 26) {
              var interR = ball.styleId === 'bounce' ? 10.5 : 13.5;
              if (R.dist(ball.x, ball.y, frontDef.x, frontDef.y) < interR) {
                frontDef.jumpZ = 18;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.4,
                  commentary: 'O defesa cobriu a linha de passe e intercetou! Se ele fecha o colega, ataca o cesto!'
                }, 'INTERCETADO!', '#DF2935');
                return;
              }
            }

            var catchR = 23 + (passSkill / 99) * 11 * env.energyFactor;
            if (!env.isFinished() && R.dist(ball.x, ball.y, trailer.x, trailer.y) <= catchR && ball.z < 68) {
              ball.flying = false;
              var isAlley = ball.styleId === 'lob' || ball.z >= 18;
              R.spawnBurst(env.particles, trailer.x, R.projectY(trailer.y, ball.z), isAlley ? '#F6AE2D' : '#2EAD4B', 16);
              assistSeq = PH.createAssistSequence({
                teammate: trailer,
                isAlleyOop: isAlley,
                isBouncePass: ball.hasBounced,
                wasDriveKick: false,
                audio: audio,
                particles: env.particles,
                onNetScore: function () { netRipple = 1.0; },
                onComplete: function (out) { env.finish(out.result, out.banner, out.color); }
              });
              return;
            }
          }

          // Block check ONLY if frontDef is unbeaten and right in shot path (or chaser closed right next to shooter!)
          if (!env.isFinished() && !ball.scored && ball.intent === 'shoot' && ball.flightTime < 0.34 && ball.flightTime > 0.04) {
            var blocker = (frontDef && !frontDef.beaten) ? frontDef : chaser;
            if (blocker) {
              var dB = R.dist(ball.x, ball.y, blocker.x, blocker.y);
              var reachZ = 29 + blocker.jumpZ * 0.52;
              if (dB < 14 && ball.z < reachZ) {
                blocker.jumpZ = 22;
                ball.vx = -ball.vx * 0.35 + side * 60;
                ball.vy = Math.abs(ball.vy) * 0.5 + 40;
                ball.vz = 38;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
                  commentary: variant === '2v1'
                    ? 'ABAFÃO!! O defesa fechou em ti — passa ao colega livre!'
                    : 'ABAFÃO!! Faz Euro-Step no timing certo ou sobe mais o arco no pull-up!'
                }, 'ABAFÃO!', '#DF2935');
                return;
              }
            }
          }

          // Backboard collision
          var crossedFrontToBack = prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0;
          if (crossedFrontToBack) {
            var frac = (R.BACKBOARD_Y - prevY) / (ball.y - prevY);
            var hitX = prevX + (ball.x - prevX) * frac;
            var hitZ = prevZ + (ball.z - prevZ) * frac;
            if (Math.abs(hitX - R.HOOP_X) <= R.BACKBOARD_HALF_W + 3 && hitZ >= R.BACKBOARD_Z_MIN - 3 && hitZ <= R.BACKBOARD_Z_MAX + 3) {
              ball.x = hitX;
              ball.y = R.BACKBOARD_Y + 2.5;
              ball.z = hitZ;
              ball.vy = -ball.vy * 0.50;
              ball.vx = ball.vx * 0.65 - spin.x * 24;
              ball.vz = ball.vz * 0.78;
              if (Math.abs(hitX - R.HOOP_X) <= 16 && hitZ >= R.RIM_Z && hitZ <= R.RIM_Z + 28) {
                var dropTime = Math.max(0.20, (Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * R.GRAVITY * (ball.z - R.RIM_Z))) + ball.vz) / R.GRAVITY);
                ball.vx = ball.vx * 0.42 + ((R.HOOP_X - ball.x) / dropTime) * 0.58;
                ball.vy = ball.vy * 0.42 + ((R.HOOP_Y - ball.y) / dropTime) * 0.58;
              }
              ball.banked = true;
              backboardFlash = 1.0;
              if (audio) audio.rimHit();
              R.spawnBurst(env.particles, hitX, R.projectY(R.BACKBOARD_Y, hitZ), '#FFFFFF', 10);
            }
          }

          // Rim & Swish cylinder
          if (!ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
            var rFrac = (R.RIM_Z - prevZ) / (ball.z - prevZ);
            var rx = prevX + (ball.x - prevX) * rFrac;
            var ry = prevY + (ball.y - prevY) * rFrac;
            var dHoop = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
            var activeFinishSkill = ball.shotIs3 ? env.skills.shooting3 : finishSkill;
            var swishR = 8.4 + (activeFinishSkill / 99) * 3.0;
            var rimOuterR = R.RIM_RADIUS + 5.0;

            if (dHoop <= swishR) {
              ball.scored = true;
              ball.x = R.HOOP_X; ball.y = R.HOOP_Y;
              ball.vx *= 0.18; ball.vy *= 0.18;
              ball.vz = Math.max(ball.vz * 0.45, -80);
              netRipple = 1.0;
              var closeFinish = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) < 92;
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 28);
              if (audio) audio.swish();

              if (!env.isFinished()) {
                var pts = ball.shotIs3 ? 3 : 2;
                var qual = ball.rimHits === 0 ? 'perfect' : 'good';
                var label = runner.euroUsed
                  ? (runner.euroOutcome === 'perfect' ? 'EURO-STEP!! 🔥' : 'FINALIZAÇÃO!')
                  : (ball.shotIs3 ? 'PULL-UP 3PT!!' : (ball.banked ? 'BANDEJA TABELA!' : (closeFinish ? 'CONTRA-ATAQUE!!' : 'PULL-UP 2PT!')));
                var euroBonus = runner.euroOutcome === 'perfect' ? 0.20 : (runner.euroUsed ? 0.08 : 0);
                env.finish({
                  success: true,
                  quality: qual,
                  points: pts, made2: ball.shotIs3 ? 0 : 1, made3: ball.shotIs3 ? 1 : 0, assist: 0, steal: 0, rebound: 0, drive: runner.euroUsed || closeFinish ? 1 : 0,
                  ratingDelta: (qual === 'perfect' ? 0.9 : 0.68) + euroBonus + (ball.shotIs3 ? 0.12 : 0),
                  commentary: runner.euroOutcome === 'perfect'
                    ? 'EURO-STEP DE CLASSE!! Leste a fixação tardia do defesa e finalizaste limpo! (+2 PTS)'
                    : (runner.euroUsed
                      ? 'Conseguiste finalizar apesar da recuperação do defesa! (+2 PTS)'
                      : (ball.shotIs3
                        ? 'PULL-UP DE 3 PONTOS EM TRANSIÇÃO!! Frieza letal! (+3 PTS)'
                        : (ball.banked
                          ? 'CONTRA-ATAQUE CLÍNICO! Bandeja macia na tabela em velocidade! (+2 PTS)'
                          : (closeFinish ? 'Finalização limpa em transição! (+2 PTS)' : 'PULL-UP DE MEIA-DISTÂNCIA!! Paraste antes do defesa e converteste! (+2 PTS)'))))
                }, label, qual === 'perfect' ? '#F6AE2D' : '#2EAD4B');
              }
            } else if (dHoop <= rimOuterR && ball.rimHits < 2) {
              ball.rimHits += 1;
              if (audio) audio.rimHit();
              var nAng = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
              ball.z = R.RIM_Z + 1.5;
              ball.vx = Math.cos(nAng) * 72;
              ball.vy = Math.sin(nAng) * 72 + 16;
              ball.vz = 62;
            }
          }

          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) * 0.5;
            ball.vx *= 0.78; ball.vy *= 0.78;
            if (ball.vz > 18) {
              ball.floorBounces += 1;
              if (audio) audio.bounce();
            } else {
              ball.vz = 0;
            }
            if (!ball.scored && !env.isFinished() && ball.floorBounces >= 1) {
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
                commentary: 'Desperdiçaste o contra-ataque! A finalização bateu no aro e saiu!'
              }, 'FALHADO!', '#DF2935');
            }
          }

          if (!ball.scored && !env.isFinished() && (ball.x < -12 || ball.x > R.W + 12 || ball.y < -15 || ball.y > R.H + 15 || ball.flightTime > 2.8)) {
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
              commentary: 'Finalização demasiado longa em transição!'
            }, 'FORA!', '#DF2935');
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : (assistSeq ? assistSeq.getShake() : { x: 0, y: 0 });
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx);
        if (PH) PH.drawBounceRings(ctx, bounceRings);
        var dunkOppDraw = getDunkOpp();
        var dunkReady = Boolean(dunkOppDraw);

        // Status pill top-left
        var topTxt = variant === '2v1'
          ? '⚡ CONTRA-ATAQUE 2v1'
          : (variant === '1v1_euro' ? '⚡ 1v1 · EURO-STEP' : '⚡ APÓS ROUBO · 1v0');
        ctx.fillStyle = 'rgba(22, 101, 52, 0.92)';
        ctx.fillRect(12, 8, 138, 20);
        ctx.strokeStyle = '#2EAD4B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 138, 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(topTxt, 18, 18);

        // Accurate FIBA meters distance / tactical read pill top-right
        var refDef = frontDef || chaser;
        var distM = refDef ? Math.max(0.5, R.dist(refDef.x, refDef.y, runner.x, runner.y) / pxPerM) : 5.0;
        var danger = refDef && !refDef.beaten && distM < 2.0;
        var rightTxt;
        var rightColor = '#FFFFFF';
        if (variant === '2v1' && frontDef && frontDef.committed) {
          rightTxt = frontDef.committed === 'ball' ? '🤝 COLEGA ★ LIVRE!' : '🎯 CORREDOR LIVRE!';
          rightColor = '#FACC15';
        } else if (variant === '1v1_euro' && frontDef) {
          if (frontDef.stance === 'committed') {
            rightTxt = frontDef.commitSide > 0 ? '⚡ FIXOU DIR · SWIPE ⬅' : '⚡ FIXOU ESQ · SWIPE ➡';
            rightColor = '#FACC15';
          } else if (frontDef.stance === 'wrong_footed') {
            rightTxt = '🔥 BATIDO · FINALIZA!';
            rightColor = '#38BDF8';
          } else if (frontDef.stance === 'recovering') {
            rightTxt = '⚠️ A RECUPERAR...';
            rightColor = '#F59E0B';
          } else {
            rightTxt = 'LÊ O DEF · ' + distM.toFixed(1) + 'm';
          }
        } else {
          rightTxt = (danger ? '⚠️ ' : '') + 'DEFESA A ' + distM.toFixed(1) + 'm';
        }
        ctx.fillStyle = (variant === '1v1_euro' && frontDef && frontDef.stance === 'committed')
          ? 'rgba(242, 84, 27, 0.92)'
          : (danger ? 'rgba(223,41,53,0.9)' : 'rgba(15,23,34,0.88)');
        ctx.fillRect(R.W - 142, 8, 130, 20);
        ctx.strokeStyle = (variant === '1v1_euro' && frontDef && frontDef.stance === 'committed') ? '#FACC15' : (danger ? '#F6AE2D' : '#38506B');
        ctx.strokeRect(R.W - 142, 8, 130, 20);
        ctx.fillStyle = rightColor;
        ctx.textAlign = 'right';
        ctx.fillText(rightTxt, R.W - 16, 18);

        // Diegetic visual cues for 1v1_euro (NO spoiler before defender commits!)
        if (variant === '1v1_euro' && frontDef && !ball.flying && !env.isFinished()) {
          if (frontDef.stance === 'committed' && !runner.euroUsed) {
            // Red barrier arc on the sealed side + crisp open lane pulse on the opposite side!
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(frontDef.x, frontDef.y, 18, frontDef.commitSide > 0 ? -0.9 : Math.PI - 0.9, frontDef.commitSide > 0 ? 0.9 : Math.PI + 0.9);
            ctx.stroke();

            // Subtle open lane directional chevron on the open side
            var openDir = -frontDef.commitSide;
            var laneX = R.clamp(runner.x + openDir * 44, 42, R.W - 42);
            var laneY = R.clamp(runner.y - 34, R.HOOP_Y + 34, 215);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(laneX, laneY, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 10px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(openDir < 0 ? '⬅' : '➡', laneX, laneY);
          } else if (frontDef.stance === 'wrong_footed') {
            ctx.strokeStyle = 'rgba(246, 174, 45, 0.75)';
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(frontDef.x, frontDef.y, 17, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        if (dunkOppDraw && DH) {
          DH.drawDunkCue(ctx, runner, clockMs, dunkOppDraw.mode);
        }

        if (trailer) {
          if (!assistSeq && PH) PH.drawTeammateCue(ctx, trailer, clockMs, env.getSpin().y > 0.22);
          R.drawPlayerSprite(ctx, trailer.x, trailer.y, '#2EAD4B', '★', 11.5, '#F6AE2D', null, trailer.jumpZ);
        }
        if (frontDef) {
          var defFacing = (variant === '1v1_euro' && frontDef.stance === 'committed')
            ? Math.atan2(runner.y - frontDef.y, (runner.x + frontDef.commitSide * 26) - frontDef.x)
            : Math.atan2(runner.y - frontDef.y, runner.x - frontDef.x);
          var defRing = (variant === '1v1_euro' && frontDef.stance === 'committed')
            ? '#FACC15'
            : ((variant === '1v1_euro' && frontDef.stance === 'recovering') ? '#F59E0B' : (danger ? '#F6AE2D' : null));
          R.drawPlayerSprite(
            ctx, frontDef.x, frontDef.y,
            frontDef.beaten ? '#991B1B' : '#DF2935', 'DEF', 11,
            defRing,
            defFacing,
            frontDef.jumpZ
          );
        }
        if (chaser && chaser.y <= R.H + 12) {
          R.drawPlayerSprite(ctx, chaser.x, chaser.y, '#DF2935', 'DEF', 10.5, danger ? '#DF2935' : null, Math.atan2(runner.y - chaser.y, runner.x - chaser.x), chaser.jumpZ);
        }
        R.drawPlayerSprite(ctx, runner.x, runner.y, '#F26419', 'TU', 12, dunkSeq ? '#FACC15' : (runner.euroUsed ? '#38BDF8' : '#F6AE2D'), Math.atan2(R.HOOP_Y - runner.y, R.HOOP_X - runner.x), runner.jumpZ);

        var fbCancelling = drag.active && drag.mode === 'shoot' && !ball.flying && !assistSeq && !dunkSeq && PH && PH.isCancelZone(drag.cx - drag.sx, drag.cy - drag.sy, drag.movedDist);
        if (fbCancelling) {
          PH.drawCancelCue(ctx, runner.x, runner.y);
          if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
        } else if (drag.active && drag.mode === 'shoot' && drag.movedDist >= 10 && !ball.flying && !assistSeq && !dunkSeq) {
          var launch = computeFinishLaunch(drag.cx - drag.sx, drag.cy - drag.sy);
          if (launch) {
            var spin = env.getSpin();
            if (PH) PH.drawIntentReticle(ctx, launch.intent, launch.targetTm, launch.passLaunch && launch.passLaunch.style, clockMs);
            if (launch.intent === 'pass' && PH) {
              PH.drawPassPreview(ctx, runner.x, runner.y, launch.passLaunch, spin.x, 11);
            } else {
              var steps = 11;
              var stepDt = (launch.flightT * 0.78) / steps;
              var sx = runner.x, sy = runner.y, sz = 18;
              var svx = launch.vx, svy = launch.vy, svz = launch.vz;
              for (var i = 1; i <= steps; i++) {
                svx += (-spin.x * 50) * stepDt;
                sx += svx * stepDt; sy += svy * stepDt;
                svz -= R.GRAVITY * stepDt;
                sz = Math.max(0, sz + svz * stepDt);
                ctx.fillStyle = 'rgba(246,174,45,' + R.clamp(1 - i / (steps + 3), 0.2, 0.95).toFixed(2) + ')';
                ctx.beginPath();
                ctx.arc(sx, R.projectY(sy, sz), 3.1 - i * 0.08, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        } else if (!ball.flying && !assistSeq && !dunkSeq && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.84)';
          ctx.fillRect(R.W / 2 - 134, R.H - 24, 268, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var hint = dunkOppDraw && dunkOppDraw.mode === 'poster'
            ? '💥 TOCA (TAP / ESPAÇO) PARA POSTERIZAR!! · ↓ BANDEJA'
            : (dunkReady
              ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR! · ↓ BANDEJA'
              : (variant === '2v1'
                ? 'LÊ O DEFESA: PASSA AO COLEGA ★ OU ATACA O CESTO!'
                : (variant === '1v1_euro'
                  ? (runner.euroUsed
                    ? '↓ ARRASTA PARA FINALIZAR NO ARO!'
                    : '⬅➡ SWIPE QUANDO FIXAR (EURO) · ↓ ARRASTA P/ PULL-UP')
                  : '↓ ARRASTA PARA FINALIZAR EM VELOCIDADE! ↓')));
          ctx.fillText(hint, R.W / 2, R.H - 15);
        }

        var activeBall = dunkSeq ? dunkSeq.getBall() : (assistSeq ? assistSeq.getBall() : ball);
        R.drawBasketAndBall(ctx, activeBall, netRipple, backboardFlash);
        if (assistSeq) assistSeq.drawEffects(ctx);
        if (dunkSeq) dunkSeq.drawEffects(ctx);

        if (foulFlash > 0) {
          ctx.fillStyle = 'rgba(239, 68, 68, ' + (foulFlash * 0.45) + ')';
          ctx.fillRect(0, 0, R.W, R.H);
        }

        if (feedbackTimer > 0 && feedbackText) {
          ctx.fillStyle = feedbackColor;
          ctx.fillRect(R.clamp(runner.x - 66, 8, R.W - 140), Math.max(32, runner.y - 36), 132, 16);
          ctx.fillStyle = '#0F1722';
          ctx.font = 'bold 8px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(feedbackText, R.clamp(runner.x, 74, R.W - 74), Math.max(40, runner.y - 28));
        }

        if (introTimer > 0 && !ball.flying && !assistSeq && !dunkSeq) {
          var introTxt = variant === '2v1' ? 'CONTRA-ATAQUE 2v1!' : (variant === '1v1_euro' ? '1v1 · EURO-STEP!' : 'CONTRA-ATAQUE 1v0!');
          R.drawBanner(ctx, introTxt, '#2EAD4B');
        }
        ctx.restore();
      },

      destroy: function () {
        window.removeEventListener('keydown', onKeyDown);
        if (dunkSeq && dunkSeq.destroy) dunkSeq.destroy();
      }
    };
  };
})(window.NSB);
