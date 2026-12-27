(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * =========================================================================
   * MIXED OFFENSIVE SITUATIONS (Classic NSS Freedom + passHelper Animations!)
   * =========================================================================
   * 1. 'read_react'    : Shoot OR Pass (aim at hoop = Shoot, aim at cutter = Pass/Alley-Oop!)
   * 2. 'triple_threat' : Shoot, Pass, OR Dribble (Drive & Finish / Drive & Kick +3PT!)
   */
  NSB.match.modes.mixedAttack = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var DH = NSB.match.dunkHelper;
    var type = env.type;
    var isPnR = type === 'pick_and_roll';
    var isTriple = type === 'triple_threat' || isPnR;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;

    var pnrSetups = [
      {
        px: 170, py: 226,
        tm: [
          { label: '★', x: 196, y: 174, vx: -10, vy: -34, minX: 150, maxX: 215, minY: 82, maxY: 180, alley: true },
          { label: '3PT', x: 34, y: 112, vx: 0, vy: -14, minX: 24, maxX: 48, minY: 74, maxY: 132, alley: false }
        ]
      },
      {
        px: 108, py: 214,
        tm: [
          { label: '★', x: 146, y: 168, vx: 12, vy: -32, minX: 136, maxX: 198, minY: 82, maxY: 174, alley: true },
          { label: '3PT', x: 304, y: 114, vx: 0, vy: -14, minX: 288, maxX: 314, minY: 74, maxY: 136, alley: false }
        ]
      },
      {
        px: 232, py: 214,
        tm: [
          { label: '★', x: 194, y: 168, vx: -12, vy: -32, minX: 142, maxX: 204, minY: 82, maxY: 174, alley: true },
          { label: '3PT', x: 36, y: 114, vx: 0, vy: -14, minX: 24, maxX: 52, minY: 74, maxY: 136, alley: false }
        ]
      }
    ];

    var setups = isPnR ? pnrSetups : [
      {
        px: 68, py: 186,
        tm: [
          { label: '★', x: 222, y: 108, vx: -32, vy: -10, minX: 155, maxX: 256, minY: 78, maxY: 138, alley: true },
          { label: 'C1', x: 274, y: 190, vx: 0, vy: -22, minX: 254, maxX: 294, minY: 142, maxY: 212, alley: false }
        ]
      },
      {
        px: 170, py: 228,
        tm: [
          { label: 'C1', x: 64, y: 178, vx: 18, vy: -14, minX: 38, maxX: 108, minY: 118, maxY: 196, alley: false },
          { label: '★', x: 258, y: 116, vx: -36, vy: -12, minX: 168, maxX: 280, minY: 78, maxY: 142, alley: true }
        ]
      },
      {
        px: 272, py: 186,
        tm: [
          { label: '★', x: 118, y: 108, vx: 32, vy: -10, minX: 84, maxX: 185, minY: 78, maxY: 138, alley: true },
          { label: 'C1', x: 66, y: 190, vx: 0, vy: -22, minX: 46, maxX: 86, minY: 142, maxY: 212, alley: false }
        ]
      },
      {
        px: 116, py: 170,
        tm: [
          { label: '★', x: 228, y: 98, vx: -34, vy: -8, minX: 162, maxX: 254, minY: 76, maxY: 122, alley: true }
        ]
      }
    ];
    var setup = setups[Math.floor(Math.random() * setups.length)];

    var player = {
      x: setup.px, y: setup.py, vx: 0, vy: 0,
      driving: false, droveIn: false, dribblePhase: 0, jumpZ: 0
    };

    var teammates = setup.tm.map(function (t) {
      return {
        label: t.label, x: t.x, y: t.y, vx: t.vx, vy: t.vy,
        minX: t.minX, maxX: t.maxX, minY: t.minY, maxY: t.maxY, alley: t.alley, jumpZ: 0
      };
    });

    var sp = env.situationParams || {};
    var angToHoop = Math.atan2(R.HOOP_Y - player.y, R.HOOP_X - player.x);
    var perpX = -Math.sin(angToHoop);
    var perpY = Math.cos(angToHoop);
    var tightGuard = typeof sp.guardGap === 'number' ? (sp.guardGap <= 34) : (Math.random() < 0.55);
    var guardGap = typeof sp.guardGap === 'number' ? sp.guardGap : (tightGuard ? 30 : 54);
    var defSpdMult = sp.defSpeedMult || 1.0;
    var helpSpdMult = sp.helpSpeedMult || 1.0;

    var onBallDef = {
      baseX: player.x + Math.cos(angToHoop) * guardGap,
      baseY: player.y + Math.sin(angToHoop) * guardGap,
      x: player.x + Math.cos(angToHoop) * guardGap,
      y: player.y + Math.sin(angToHoop) * guardGap,
      phase: Math.random() * Math.PI * 2,
      speed: (1.85 + (env.oppRating - 50) * 0.032) * defSpdMult,
      amp: 22, jumpZ: 0, beaten: false
    };

    var helpDef = {
      baseX: R.HOOP_X + (player.x > R.HOOP_X ? -30 : 30),
      baseY: 118,
      x: R.HOOP_X + (player.x > R.HOOP_X ? -30 : 30),
      y: 118,
      phase: Math.random() * Math.PI * 2,
      speed: (1.6 + (env.oppRating - 50) * 0.025) * helpSpdMult,
      amp: 24, jumpZ: 0
    };

    var drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, startTime: 0, movedDist: 0 };
    var ball = {
      x: player.x, y: player.y, z: 16,
      vx: 0, vy: 0, vz: 0, spin: 0,
      flying: false, scored: false, banked: false, rimHits: 0, floorBounces: 0,
      flightTime: 0, intent: 'shoot',
      styleId: 'chest', gravityMult: 1.0, canBounce: false, hasBounced: false
    };

    var bounceRings = [];
    var trail = [];
    var assistSeq = null;
    var dunkSeq = null;
    var netRipple = 0;
    var backboardFlash = 0;
    var driveTimer = 0;
    var aimedTeammate = null;
    var clockMs = 0;

    function getDunkOpp() {
      if (!player.droveIn || player.driving || ball.flying || assistSeq || dunkSeq || env.isFinished() || !DH) return null;
      return DH.getOpportunity(player, [onBallDef, helpDef], env.skills);
    }

    function isDunkReadyNow() {
      return Boolean(getDunkOpp());
    }

    function launchOneTapDunk() {
      var opp = getDunkOpp();
      if (!opp) return false;
      drag.active = false;
      dunkSeq = DH.createDunkSequence({
        player: player,
        posterDefender: opp.mode === 'poster' ? opp.defender : null,
        skills: env.skills,
        oppRating: env.oppRating,
        canvas: canvas,
        setPadCue: env.setPadCue,
        audio: audio,
        particles: env.particles,
        drive: 1,
        ratingDelta: 1.05,
        commentary: 'PENETRAÇÃO & AFUNDANÇO!! Entraste no garrafão sem ajuda e esmagaste o aro! (+2 PTS)',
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

    function onKeyDown(e) {
      if (e.code === 'Space' && isDunkReadyNow()) {
        e.preventDefault();
        launchOneTapDunk();
      }
    }
    window.addEventListener('keydown', onKeyDown);

    function getDriveLaneTarget() {
      var sideSign = onBallDef.x >= player.x ? -1 : 1;
      var lx = R.clamp(player.x + sideSign * 42 + (R.HOOP_X - player.x) * 0.35, 48, R.W - 48);
      var ly = R.clamp(player.y - 68, 108, 180);
      return { x: lx, y: ly };
    }

    function currentIs3PT() {
      return R.dist(player.x, player.y, R.HOOP_X, R.HOOP_Y) >= 140;
    }

    function updateStatusText() {
      if (player.driving) {
        env.setStatus('A penetrar! A defesa ajuda — prepara o lançamento ou Drive & Kick!');
      } else if (player.droveIn) {
        env.setStatus('NO GARRAFÃO! Finaliza na tabela ou assiste o colega livre!');
      } else if (isPnR) {
        env.setStatus('PICK & ROLL: Passe Picado/Lob para o corte (★), abre no canto (3PT) ou ataca o bloqueio!');
      } else if (isTriple) {
        env.setStatus('Ameaça Tripla: arrasta (Lançar/Passar) ou toca ⚡ DRIBLE!');
      } else {
        env.setStatus(tightGuard
          ? 'Defesa colado! Passa (Picado/Lob) ao colega verde ou sobe o arco!'
          : 'Defesa recuado! Lança livre ou lê o corte do colega!');
      }
    }
    updateStatusText();

    function triggerDribbleDrive(targetX, targetY) {
      if (!isTriple || player.driving || player.droveIn || ball.flying || assistSeq || env.isFinished()) return;
      var tgt = (typeof targetX === 'number') ? { x: targetX, y: targetY } : getDriveLaneTarget();
      var dx = tgt.x - player.x, dy = tgt.y - player.y;
      var len = Math.max(1, Math.hypot(dx, dy));
      var spd = (135 + (env.skills.speed || 30) * 0.48 + env.skills.dribbling * 0.30) * env.energyFactor;
      player.vx = (dx / len) * spd;
      player.vy = (dy / len) * spd;
      player.driving = true;
      driveTimer = 0.58;
      if (audio) audio.bounce();
      updateStatusText();
    }

    if (env.actionBtn && isTriple) {
      env.actionBtn.addEventListener('click', function () {
        triggerDribbleDrive();
      });
    }

    var aimedTeammate = null;
    var lastIntent = null;
    var lastTargetTm = null;

    function computeLaunch(dx, dy) {
      var pullX = -dx, pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 145);
      if (pullLen < PH.CANCEL_PULL_RADIUS) return null;
      var dirX = pullX / pullLen, dirY = pullY / pullLen;
      var spin = env.getSpin();
      var tmMatch = PH.classifyShotOrPass(player, dirX, dirY, teammates, lastIntent, lastTargetTm);
      aimedTeammate = tmMatch;

      if (tmMatch) {
        var defs = [onBallDef, helpDef];
        var passL = PH.computeAutoPassLaunch(player, dx, dy, teammates, defs, 145, tmMatch, lastTargetTm);
        if (!passL) return null;
        lastIntent = 'pass';
        lastTargetTm = tmMatch;
        return {
          intent: 'pass',
          targetTm: tmMatch,
          passLaunch: passL,
          vx: passL.vx, vy: passL.vy, vz: passL.vz,
          styleId: passL.style.id,
          gravityMult: passL.gravityMult,
          canBounce: passL.canBounce
        };
      }

      lastIntent = 'shoot';
      lastTargetTm = null;
      var targetDist = pullLen * 2.15;
      var flightT = R.clamp(0.56 + targetDist / 380 + spin.y * 0.16, 0.46, 1.36);
      var horizSpeed = targetDist / flightT;
      var vz0 = ((R.RIM_Z - 16) + 0.5 * R.GRAVITY * flightT * flightT) / flightT;
      return {
        intent: 'shoot',
        targetTm: null,
        vx: dirX * horizSpeed, vy: dirY * horizSpeed, vz: vz0,
        flightT: flightT,
        styleId: 'shoot', gravityMult: 1.0, canBounce: false,
        power: R.clamp(pullLen / 120, 0, 1)
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq || player.driving) return;
      var pt = R.getCanvasPos(canvas, e);

      if (isTriple && !player.droveIn) {
        var lane = getDriveLaneTarget();
        if (R.dist(pt.x, pt.y, lane.x, lane.y) < 30) {
          triggerDribbleDrive(lane.x, lane.y);
          return;
        }
      }

      drag.active = true;
      drag.sx = pt.x; drag.sy = pt.y;
      drag.cx = pt.x; drag.cy = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      lastIntent = null;
      lastTargetTm = null;
      aimedTeammate = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.active || ball.flying || assistSeq || dunkSeq || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
      drag.cx = pt.x; drag.cy = pt.y;
    });
    function releaseAction() {
      if (!drag.active || ball.flying || assistSeq || dunkSeq || env.isFinished()) return;
      var dx = drag.cx - drag.sx;
      var dy = drag.cy - drag.sy;
      var dur = performance.now() - drag.startTime;
      var moved = drag.movedDist;
      var wasTap = moved < 13 && dur <= 260;
      drag.active = false;
      if (env.setPadCue) env.setPadCue('idle', '');

      if (wasTap && isDunkReadyNow()) {
        launchOneTapDunk();
        return;
      }

      if (PH.isCancelZone(dx, dy, moved)) {
        aimedTeammate = null;
        lastIntent = null;
        lastTargetTm = null;
        return;
      }

      var launch = computeLaunch(dx, dy);
      if (!launch) { aimedTeammate = null; lastIntent = null; lastTargetTm = null; return; }

      ball.flying = true;
      ball.intent = launch.intent;
      ball.styleId = launch.styleId;
      ball.gravityMult = launch.gravityMult;
      ball.canBounce = launch.canBounce;
      ball.hasBounced = false;
      ball.x = player.x; ball.y = player.y; ball.z = 16;
      ball.vx = launch.vx; ball.vy = launch.vy; ball.vz = launch.vz;
      ball.flightTime = 0;
      trail = [];
      player.jumpZ = launch.intent === 'shoot' ? 16 : 6;
      if (!onBallDef.beaten) onBallDef.jumpZ = 18;
      if (audio) audio.pass();
      env.setStatus(launch.intent === 'pass' ? 'Passe em voo...' : 'Lançamento no ar...');
    }
    canvas.addEventListener('pointerup', releaseAction);
    canvas.addEventListener('pointercancel', releaseAction);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.35);
        if (backboardFlash > 0) backboardFlash = Math.max(0, backboardFlash - dt * 3.2);
        if (player.jumpZ > 0 && !dunkSeq) player.jumpZ = Math.max(0, player.jumpZ - dt * 34);
        if (onBallDef.jumpZ > 0 && !dunkSeq) onBallDef.jumpZ = Math.max(0, onBallDef.jumpZ - dt * 34);
        if (helpDef.jumpZ > 0 && !dunkSeq) helpDef.jumpZ = Math.max(0, helpDef.jumpZ - dt * 34);
        PH.updateRings(bounceRings, dt);

        if (dunkSeq) {
          dunkSeq.update(dt);
          return;
        }

        if (assistSeq) {
          assistSeq.update(dt);
          return;
        }

        var tmScale = (player.droveIn && drag.active) ? 0.35 : 1.0;
        teammates.forEach(function (tm) {
          tm.x += tm.vx * dt * tmScale;
          tm.y += tm.vy * dt * tmScale;
          if (tm.x < tm.minX || tm.x > tm.maxX) tm.vx = -tm.vx;
          if (tm.y < tm.minY || tm.y > tm.maxY) tm.vy = -tm.vy;
        });

        if (!onBallDef.beaten) {
          onBallDef.phase += dt * onBallDef.speed;
          var off = Math.sin(onBallDef.phase) * onBallDef.amp;
          onBallDef.x = onBallDef.baseX + perpX * off;
          onBallDef.y = onBallDef.baseY + perpY * off;
        }
        if (player.driving || player.droveIn) {
          var hAng = Math.atan2(player.y - helpDef.y, player.x - helpDef.x);
          var hDist = R.dist(helpDef.x, helpDef.y, player.x, player.y);
          if (hDist > 26) {
            helpDef.x += Math.cos(hAng) * (player.driving ? 65 : 22) * dt;
            helpDef.y += Math.sin(hAng) * (player.driving ? 65 : 22) * dt;
          }
        } else {
          helpDef.phase += dt * helpDef.speed;
          helpDef.x = helpDef.baseX + Math.sin(helpDef.phase) * helpDef.amp;
        }

        if (player.driving && !env.isFinished()) {
          player.dribblePhase += dt * 15;
          player.x = R.clamp(player.x + player.vx * dt, 26, R.W - 26);
          player.y = R.clamp(player.y + player.vy * dt, R.HOOP_Y + 28, R.HALFCOURT_Y - 20);
          ball.x = player.x + 10; ball.y = player.y - 3;
          ball.z = Math.abs(Math.sin(player.dribblePhase)) * 10 + 5;

          var stripR = R.clamp(19.5 - env.skills.dribbling * 0.06, 13, 19);
          if (R.dist(player.x, player.y, onBallDef.x, onBallDef.y) < stripR) {
            player.driving = false;
            R.spawnBurst(env.particles, player.x, player.y, '#DF2935', 16);
            if (audio) audio.block();
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, ratingDelta: -0.4,
              commentary: 'O defesa leu o teu arranque e roubou a bola no primeiro passo!'
            }, 'TRAVADO!', '#DF2935');
            return;
          }

          driveTimer -= dt;
          if (driveTimer <= 0 || R.dist(player.x, player.y, R.HOOP_X, R.HOOP_Y) < 76) {
            player.driving = false;
            player.droveIn = true;
            onBallDef.beaten = true;
            if (env.actionBtn) env.actionBtn.style.display = 'none';
            updateStatusText();
          }
          return;
        }

        if (!ball.flying) {
          ball.x = player.x + 9; ball.y = player.y - 2; ball.z = 12;
          return;
        }

        var subSteps = 2;
        var subDt = dt / subSteps;
        var spin = env.getSpin();
        var is3 = currentIs3PT();
        var shotSkill = is3 ? env.skills.shooting3 : env.skills.shooting2;

        for (var s = 0; s < subSteps; s++) {
          var prevX = ball.x, prevY = ball.y, prevZ = ball.z;
          ball.flightTime += subDt;
          if (!ball.scored && ball.floorBounces === 0) {
            ball.vx += (-spin.x * (ball.intent === 'pass' ? 42 : 52)) * subDt;
          }
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          ball.vz -= R.GRAVITY * ball.gravityMult * subDt;
          ball.z += ball.vz * subDt;
          ball.spin += subDt * (ball.floorBounces > 0 ? 5 : 12);

          if (s === 0 && ball.intent === 'pass') {
            trail.push({ x: ball.x, y: R.projectY(ball.y, Math.max(0, ball.z)) });
            if (trail.length > 11) trail.shift();
          }

          // Real Bounce Pass floor bounce when intent === 'pass'
          if (ball.intent === 'pass' && ball.z <= 0) {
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

          // 1. Defender Block / Intercept
          if (!env.isFinished() && !ball.scored && ball.flightTime > 0.05) {
            var activeDefs = [onBallDef, helpDef];
            for (var dIdx = 0; dIdx < activeDefs.length; dIdx++) {
              var df = activeDefs[dIdx];
              if (df.beaten) continue;
              var maxZ = ball.intent === 'pass' ? 28 : (27 + df.jumpZ * 0.5);
              var hitR = ball.intent === 'pass' ? (ball.styleId === 'bounce' ? 11.5 : 14) : 12;
              if (R.dist(ball.x, ball.y, df.x, df.y) < hitR && ball.z < maxZ && (ball.intent === 'pass' || ball.flightTime < 0.38)) {
                df.jumpZ = 18;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, ratingDelta: -0.42,
                  commentary: ball.intent === 'pass'
                    ? 'Passe intercetado na linha de passe! Antecipa melhor o corte do colega!'
                    : 'ABAFÃO!! O defesa contestou o lançamento — tenta passar ou driblar!'
                }, ball.intent === 'pass' ? 'INTERCETADO!' : 'ABAFÃO!', '#DF2935');
                return;
              }
            }
          }

          // 2. Teammate Pass Catch -> REAL ANIMATED FINISH SEQUENCE!
          if (!env.isFinished() && !ball.scored && ball.flightTime > 0.08) {
            var catchR = 21 + (env.skills.passing / 99) * 10 * env.energyFactor;
            for (var tIdx = 0; tIdx < teammates.length; tIdx++) {
              var tm = teammates[tIdx];
              if (R.dist(ball.x, ball.y, tm.x, tm.y) <= catchR && ball.z < 68) {
                ball.flying = false;
                var isTrueAlley = tm.alley && (ball.styleId === 'lob' || ball.z >= 20);
                R.spawnBurst(env.particles, tm.x, R.projectY(tm.y, ball.z), isTrueAlley ? '#F6AE2D' : '#2EAD4B', 14);
                env.setStatus(isTrueAlley ? '🔥 NO AR PARA O ALLEY-OOP!!' : 'Colega recebeu! A finalizar...');

                assistSeq = PH.createAssistSequence({
                  teammate: tm,
                  isAlleyOop: isTrueAlley,
                  isBouncePass: ball.hasBounced,
                  wasDriveKick: player.droveIn,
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
          }

          // 3. Glass Backboard Collision (shots)
          var crossedF2B = prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0;
          if (crossedF2B) {
            var frac = (R.BACKBOARD_Y - prevY) / (ball.y - prevY);
            var hitX = prevX + (ball.x - prevX) * frac;
            var hitZ = prevZ + (ball.z - prevZ) * frac;
            if (Math.abs(hitX - R.HOOP_X) <= R.BACKBOARD_HALF_W + 3 && hitZ >= R.BACKBOARD_Z_MIN - 3 && hitZ <= R.BACKBOARD_Z_MAX + 3) {
              ball.x = hitX; ball.y = R.BACKBOARD_Y + 2.5; ball.z = hitZ;
              ball.vy = -ball.vy * 0.52; ball.vx = ball.vx * 0.68 - spin.x * 26; ball.vz *= 0.78;
              if (Math.abs(hitX - R.HOOP_X) <= 15 && hitZ >= R.RIM_Z && hitZ <= R.RIM_Z + 26) {
                var dropT = Math.max(0.22, (Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * R.GRAVITY * (ball.z - R.RIM_Z))) + ball.vz) / R.GRAVITY);
                ball.vx = ball.vx * 0.45 + ((R.HOOP_X - ball.x) / dropT) * 0.55;
                ball.vy = ball.vy * 0.45 + ((R.HOOP_Y - ball.y) / dropT) * 0.55;
              }
              ball.banked = true; backboardFlash = 1.0;
              if (audio) audio.rimHit();
              R.spawnBurst(env.particles, hitX, R.projectY(R.BACKBOARD_Y, hitZ), '#FFFFFF', 10);
            }
          }

          // 4. Hoop & Rim Physics (shots)
          if (!ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
            var rf = (R.RIM_Z - prevZ) / (ball.z - prevZ);
            var rx = prevX + (ball.x - prevX) * rf;
            var ry = prevY + (ball.y - prevY) * rf;
            var dH = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
            var swishR = 8.2 + (shotSkill / 99) * 4.2 * env.energyFactor;
            var rimOuterR = R.RIM_RADIUS + 5.2 + (shotSkill / 99) * 2.0;

            if (dH <= swishR) {
              ball.scored = true;
              ball.x = R.HOOP_X; ball.y = R.HOOP_Y;
              ball.vx *= 0.18; ball.vy *= 0.18; ball.vz = Math.max(ball.vz * 0.45, -80);
              netRipple = 1.0;
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 26);
              if (audio) audio.swish();
              if (!env.isFinished()) {
                var pts = is3 ? 3 : 2;
                var qual = ball.rimHits === 0 ? 'perfect' : 'good';
                env.finish({
                  success: true, quality: qual, points: pts,
                  made2: is3 ? 0 : 1, made3: is3 ? 1 : 0,
                  assist: 0, steal: 0, rebound: 0, drive: player.droveIn ? 1 : 0,
                  ratingDelta: (is3 ? 0.85 : 0.72) + (qual === 'perfect' ? 0.25 : 0) + (player.droveIn ? 0.15 : 0),
                  commentary: player.droveIn
                    ? 'PENETRAÇÃO & FINALIZAÇÃO!! Bateste a marcação e concluíste no aro! (+2 PTS)'
                    : (is3 ? 'DECISÃO DE ESTRELA!! Triplo certeiro após ler a defesa! (+3 PTS)' : 'Lançamento clínico! (+2 PTS)')
                }, ball.banked ? 'TABELA!!' : (is3 ? 'TRIPLO!!' : 'CESTO!!'), qual === 'perfect' ? '#F6AE2D' : '#2EAD4B');
              }
            } else if (dH <= rimOuterR && ball.rimHits < 2) {
              ball.rimHits += 1;
              if (audio) audio.rimHit();
              var nAng = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
              ball.z = R.RIM_Z + 1.5;
              ball.vx = Math.cos(nAng) * 70; ball.vy = Math.sin(nAng) * 70 + 18; ball.vz = 62;
            }
          }

          // 5. Floor / Out
          if (ball.intent !== 'pass' && ball.z <= 0) {
            ball.z = 0; ball.vz = Math.abs(ball.vz) * 0.5;
            ball.vx *= 0.78; ball.vy *= 0.78;
            if (ball.vz > 18) { ball.floorBounces += 1; if (audio) audio.bounce(); }
            else ball.vz = 0;
            if (!ball.scored && !env.isFinished() && ball.floorBounces >= 1) {
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, ratingDelta: -0.35,
                commentary: 'Lançamento ao lado! Ressalto defensivo.'
              }, 'AO LADO!', '#DF2935');
            }
          }
          if (!ball.scored && !env.isFinished() && (ball.x < -10 || ball.x > R.W + 10 || ball.y < -12 || ball.y > R.H + 12 || ball.flightTime > 2.8)) {
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, ratingDelta: -0.35,
              commentary: ball.intent === 'pass' ? 'Passe demasiado longo pela linha final!' : 'Bola fora pela linha final!'
            }, ball.intent === 'pass' ? 'PASSE FORA' : 'FORA!', '#DF2935');
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : (assistSeq ? assistSeq.getShake() : { x: 0, y: 0 });
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx);
        PH.drawBounceRings(ctx, bounceRings);
        var dunkOppDraw = getDunkOpp();
        var dunkReady = Boolean(dunkOppDraw);

        var pillTxt = isPnR
          ? (player.droveIn ? '🔥 DRIVE & KICK!' : '🧠 PICK & ROLL')
          : (isTriple
            ? (player.droveIn ? '🔥 NO GARRAFÃO!' : '🎭 AMEAÇA TRIPLA')
            : '🧠 LÊ O ATAQUE');
        var pillCol = '#F6AE2D';
        var curLaunch = null;
        var mCancelling = drag.active && !ball.flying && !assistSeq && PH.isCancelZone(drag.cx - drag.sx, drag.cy - drag.sy, drag.movedDist);
        if (drag.active && !ball.flying && !assistSeq) {
          if (mCancelling) {
            pillTxt = '✕ SOLTA P/ CANCELAR';
            pillCol = '#EF4444';
          } else {
            curLaunch = computeLaunch(drag.cx - drag.sx, drag.cy - drag.sy);
            if (curLaunch) {
              if (curLaunch.intent === 'pass') {
                pillTxt = (curLaunch.targetTm.alley && curLaunch.styleId === 'lob')
                  ? '★ ALLEY-OOP!!'
                  : (curLaunch.styleId === 'bounce' ? '⬇ PICADO → ' + curLaunch.targetTm.label : '🤝 PASSE → ' + curLaunch.targetTm.label);
                pillCol = curLaunch.styleId === 'lob' ? '#F6AE2D' : (curLaunch.styleId === 'bounce' ? '#38BDF8' : '#2EAD4B');
              } else {
                pillTxt = currentIs3PT() ? '🔥 LANÇAR 3PT' : '🎯 LANÇAR 2PT';
                pillCol = '#F26419';
              }
            }
          }
        }

        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 132, 20);
        ctx.strokeStyle = pillCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(12, 8, 132, 20);
        ctx.fillStyle = pillCol;
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(pillTxt, 18, 18);

        if (isTriple && !player.driving && !player.droveIn && !ball.flying && !assistSeq && !env.isFinished()) {
          var lane = getDriveLaneTarget();
          ctx.fillStyle = 'rgba(36, 160, 237, 0.25)';
          ctx.strokeStyle = '#24A0ED';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.arc(lane.x, lane.y, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('⚡ DRIBLE', lane.x, lane.y);
        }

        if (!assistSeq) {
          teammates.forEach(function (tm) {
            PH.drawTeammateCue(ctx, tm, clockMs, curLaunch && curLaunch.targetTm === tm && curLaunch.styleId === 'lob');
          });
        }

        if (ball.flying && ball.intent === 'pass' && trail.length > 1) {
          var tCol = ball.styleId === 'lob' ? '246,174,45' : (ball.styleId === 'bounce' ? '56,189,248' : '46,173,75');
          for (var ti = 0; ti < trail.length; ti++) {
            var tf = (ti + 1) / trail.length;
            ctx.fillStyle = 'rgba(' + tCol + ',' + (tf * 0.45).toFixed(2) + ')';
            ctx.beginPath(); ctx.arc(trail[ti].x, trail[ti].y, 2.2 + tf * 3.4, 0, Math.PI * 2); ctx.fill();
          }
        }

        teammates.forEach(function (tm) {
          var isAimed = drag.active && aimedTeammate === tm;
          R.drawPlayerSprite(ctx, tm.x, tm.y, '#2EAD4B', tm.label, 11.5, isAimed ? '#FFFFFF' : (tm.alley ? '#F6AE2D' : '#86EFAC'), null, tm.jumpZ);
        });

        if (dunkOppDraw && DH) {
          DH.drawDunkCue(ctx, player, clockMs, dunkOppDraw.mode);
        }

        R.drawPlayerSprite(ctx, onBallDef.x, onBallDef.y, onBallDef.beaten ? '#991B1B' : '#DF2935', 'DEF', 11, null, Math.atan2(player.y - onBallDef.y, player.x - onBallDef.x), onBallDef.jumpZ);
        R.drawPlayerSprite(ctx, helpDef.x, helpDef.y, '#DF2935', 'AJD', 10.5, null, Math.atan2(player.y - helpDef.y, player.x - helpDef.x), helpDef.jumpZ);
        R.drawPlayerSprite(ctx, player.x, player.y, '#F26419', 'TU', 12, dunkSeq ? '#FACC15' : '#F6AE2D', Math.atan2(R.HOOP_Y - player.y, R.HOOP_X - player.x), player.jumpZ);

        if (mCancelling) {
          if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
          PH.drawCancelCue(ctx, player.x, player.y);
        } else if (drag.active && drag.movedDist >= 10 && !ball.flying && !assistSeq && !dunkSeq && curLaunch) {
          if (env.setPadCue) env.setPadCue('idle', '');
          var spin = env.getSpin();
          PH.drawIntentReticle(ctx, curLaunch.intent, curLaunch.targetTm, curLaunch.passLaunch && curLaunch.passLaunch.style, clockMs);
          if (curLaunch.intent === 'pass') {
            PH.drawPassPreview(ctx, player.x, player.y, curLaunch.passLaunch, spin.x, 11);
          } else {
            var steps = 11, stepDt = (curLaunch.flightT * 0.72) / steps;
            var sx = player.x, sy = player.y, sz = 16;
            var svx = curLaunch.vx, svy = curLaunch.vy, svz = curLaunch.vz;
            for (var i = 1; i <= steps; i++) {
              svx += (-spin.x * 52) * stepDt;
              sx += svx * stepDt; sy += svy * stepDt;
              svz -= R.GRAVITY * stepDt; sz = Math.max(0, sz + svz * stepDt);
              ctx.fillStyle = 'rgba(246, 174, 45, ' + R.clamp(1 - i / (steps + 3), 0.2, 0.95).toFixed(2) + ')';
              ctx.beginPath(); ctx.arc(sx, R.projectY(sy, sz), 3.1 - i * 0.08, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (!ball.flying && !assistSeq && !dunkSeq && !player.driving && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 122, R.H - 24, 244, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(
            dunkOppDraw && dunkOppDraw.mode === 'poster'
              ? '💥 TOCA (TAP / ESPAÇO) PARA POSTERIZAR!! · ↓ LANÇAR/PASSAR'
              : (dunkReady
                ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR! · ↓ LANÇAR/PASSAR'
                : (isTriple && !player.droveIn ? 'ARRASTA (LANÇAR/PASSAR) OU TOCA ⚡ DRIBLE' : 'ARRASTA P/ O CESTO OU COLEGA (LOB = ★ ALLEY-OOP)')),
            R.W / 2, R.H - 15
          );
        }

        var activeBall = dunkSeq ? dunkSeq.getBall() : (assistSeq ? assistSeq.getBall() : ball);
        R.drawBasketAndBall(ctx, activeBall, netRipple, backboardFlash);
        if (assistSeq) assistSeq.drawEffects(ctx);
        if (dunkSeq) dunkSeq.drawEffects(ctx);

        ctx.restore();
      },

      destroy: function () {
        window.removeEventListener('keydown', onKeyDown);
        if (dunkSeq && dunkSeq.destroy) dunkSeq.destroy();
      }
    };
  };
})(window.NSB);
