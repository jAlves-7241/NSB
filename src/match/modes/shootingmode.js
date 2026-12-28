(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  // Anti-repeat memory so consecutive shots come from genuinely different zones of the court
  var recentSpots3 = [];
  var recentSpots2 = [];

  var SPOTS_3PT = [
    { name: 'Canto Esq. 3PT', x: 22, y: 74 },
    { name: 'Canto Dir. 3PT', x: 318, y: 74 },
    { name: 'Lateral Esq. 3PT', x: 30, y: 132 },
    { name: 'Lateral Dir. 3PT', x: 310, y: 132 },
    { name: 'Ala 45° Esq.', x: 64, y: 184 },
    { name: 'Ala 45° Dir.', x: 276, y: 184 },
    { name: 'Flanco Esq. 3PT', x: 112, y: 218 },
    { name: 'Flanco Dir. 3PT', x: 228, y: 218 },
    { name: 'Topo da Área', x: 170, y: 230 },
    { name: 'Triplo Longo!', x: 170, y: 264 }
  ];

  var SPOTS_2PT = [
    { name: 'Linha Final Esq.', x: 68, y: 72 },
    { name: 'Linha Final Dir.', x: 272, y: 72 },
    { name: 'Poste Baixo Esq. (Tabela)', x: 106, y: 92 },
    { name: 'Poste Baixo Dir. (Tabela)', x: 234, y: 92 },
    { name: 'Meia-Distância Esq.', x: 78, y: 132 },
    { name: 'Meia-Distância Dir.', x: 262, y: 132 },
    { name: 'Cotovelo Esq.', x: 114, y: 168 },
    { name: 'Cotovelo Dir.', x: 226, y: 168 },
    { name: 'Linha Lance Livre', x: 170, y: 174 },
    { name: 'Floater no Garrafão', x: 170, y: 130 },
    { name: 'Ala Intermédia Esq.', x: 86, y: 168 },
    { name: 'Ala Intermédia Dir.', x: 254, y: 168 }
  ];

  var SPOTS_OPEN_LAYUP = [
    { name: 'Corte Livre Esq. (Tabela)', x: 134, y: 84 },
    { name: 'Corte Livre Dir. (Tabela)', x: 206, y: 84 },
    { name: 'Debaixo do Cesto', x: 170, y: 102 }
  ];

  function pickFreshSpot(list, history) {
    var candidates = [];
    for (var i = 0; i < list.length; i++) {
      if (history.indexOf(i) === -1) candidates.push(i);
    }
    var idx = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : Math.floor(Math.random() * list.length);
    history.push(idx);
    if (history.length > 4) history.shift();
    var base = list[idx];
    var jx = (Math.random() - 0.5) * 10;
    var jy = (Math.random() - 0.5) * 8;
    return {
      name: base.name,
      x: NSB.match.renderer.clamp(base.x + jx, 20, NSB.match.renderer.W - 20),
      y: NSB.match.renderer.clamp(base.y + jy, NSB.match.renderer.BASELINE_Y + 18, NSB.match.renderer.HALFCOURT_Y - 22)
    };
  }

  function buildShotResult(type, quality, wasBank, wasAndOne) {
    var success = quality !== 'miss';
    var is3 = type === 'shoot3' || type === 'open_3';
    var pts = is3 ? 3 : 2;
    if (success && wasAndOne) pts += 1;

    var base = {
      success: success,
      quality: quality,
      points: success ? pts : 0,
      made2: success && !is3 && type !== 'freethrow' ? 1 : 0,
      made3: success && is3 ? 1 : 0,
      assist: 0,
      steal: 0,
      rebound: 0,
      drive: 0,
      ratingDelta: 0,
      commentary: ''
    };

    if (type === 'freethrow') {
      if (quality === 'perfect') {
        base.points = 2;
        base.ratingDelta = 0.55;
        base.commentary = '2 em 2 da linha de lance livre! Frieza total! (+2 PTS)';
      } else if (quality === 'good') {
        base.points = 1;
        base.ratingDelta = 0.2;
        base.commentary = 'Converte 1 de 2 lances livres! (+1 PT)';
      } else {
        base.points = 0;
        base.ratingDelta = -0.35;
        base.commentary = 'Lances livres curtos! A bola bate no aro e sai.';
      }
      return base;
    }

    if (success) {
      if (wasAndOne) {
        base.andOne = true;
        base.drawnFoul = true;
        base.fta = 1;
        base.ftm = 1;
      }
      var perf = quality === 'perfect' ? 0.3 : 0;
      var bankTag = wasBank ? ' COM TABELA!' : '';
      var andOneTag = wasAndOne ? ' + FALTA (AND-ONE)!' : '';
      base.ratingDelta = (is3 ? 0.8 : (type === 'open_layup' ? 0.55 : 0.65)) + perf + (wasBank ? 0.15 : 0) + (wasAndOne ? 0.25 : 0);
      if (is3) {
        base.commentary = (quality === 'perfect' ? 'SWISH!! Triplo limpo' : 'Bola lá dentro! Triplo') + bankTag + andOneTag + ' (+' + pts + ' PTS)';
      } else if (type === 'open_layup') {
        base.commentary = 'Corte nas costas perfeito! Cesto fácil sem marcação!' + bankTag + ' (+' + pts + ' PTS)';
      } else {
        base.commentary = (quality === 'perfect' ? 'CLÍNICO!! Lançamento perfeito' : 'Cesto convertido') + bankTag + andOneTag + ' (+' + pts + ' PTS)';
      }
    } else {
      base.ratingDelta = type === 'open_layup' ? -0.45 : -0.32;
      base.commentary = wasBank
        ? 'Bateu forte demais na tabela e ressalta para fora!'
        : (is3 ? 'O triplo bate no aro e sai! Ressalto adversário.' : 'Lançamento falhado! Afina a força ou usa a tabela.');
    }
    return base;
  }

  NSB.match.modes.shooting = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var DH = NSB.match.dunkHelper;
    var type = env.type;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var is3 = type === 'shoot3' || type === 'open_3';
    var skillVal = is3 ? env.skills.shooting3 : env.skills.shooting2;
    var sp = env.situationParams || {};

    var playerPos;
    if (type === 'freethrow') {
      playerPos = { name: 'Linha de Lance Livre', x: R.HOOP_X, y: 166, jumpZ: 0 };
    } else if (type === 'open_layup') {
      var baseLayup = SPOTS_OPEN_LAYUP[Math.floor(Math.random() * SPOTS_OPEN_LAYUP.length)];
      playerPos = { name: baseLayup.name, x: baseLayup.x, y: baseLayup.y, jumpZ: 0 };
    } else if (is3) {
      var list3 = SPOTS_3PT;
      if (sp.spotFilter === 'corners') list3 = SPOTS_3PT.slice(0, 4);
      else if (sp.spotFilter === 'wings') list3 = SPOTS_3PT.slice(2, 8);
      else if (sp.spotFilter === 'deep') list3 = SPOTS_3PT.slice(6);
      playerPos = pickFreshSpot(list3, recentSpots3);
      playerPos.jumpZ = 0;
    } else {
      var list2 = SPOTS_2PT;
      if (sp.spotFilter === 'post') list2 = SPOTS_2PT.slice(0, 6);
      playerPos = pickFreshSpot(list2, recentSpots2);
      playerPos.jumpZ = 0;
    }

    // ZERO WIND! Basketball is played indoors — pure skill, arc, and spin!
    var defAngleToHoop = Math.atan2(R.HOOP_Y - playerPos.y, R.HOOP_X - playerPos.x);
    var distToHoop = R.dist(playerPos.x, playerPos.y, R.HOOP_X, R.HOOP_Y);
    var perpX = -Math.sin(defAngleToHoop);
    var perpY = Math.cos(defAngleToHoop);
    var defenders = [];

    var isWideOpen = type === 'freethrow' || type === 'open_layup' || type === 'open_3' || sp.defendersCount === 0;
    var defSpeedMult = sp.defSpeedMult || 1.0;
    var gapScale = sp.guardGapScale || 1.0;

    if (!isWideOpen) {
      var targetDefs = typeof sp.defendersCount === 'number'
        ? sp.defendersCount
        : ((Math.random() < 0.16) ? 0 : (((env.oppRating >= 72 || env.clutch) && Math.random() < 0.25) ? 2 : 1));
      if (targetDefs >= 1) {
        var dGap = Math.min(38, distToHoop * 0.38) * gapScale;
        defenders.push({
          baseX: playerPos.x + Math.cos(defAngleToHoop) * dGap,
          baseY: playerPos.y + Math.sin(defAngleToHoop) * dGap,
          x: playerPos.x + Math.cos(defAngleToHoop) * dGap,
          y: playerPos.y + Math.sin(defAngleToHoop) * dGap,
          phase: Math.random() * Math.PI * 2,
          speed: (1.7 + (env.oppRating - 50) * 0.036) * defSpeedMult,
          amp: 20,
          jumpZ: 0
        });
      }
      if (targetDefs >= 2) {
        var dGap2 = Math.min(62, distToHoop * 0.62) * gapScale;
        defenders.push({
          baseX: playerPos.x + Math.cos(defAngleToHoop) * dGap2 + perpX * 16,
          baseY: playerPos.y + Math.sin(defAngleToHoop) * dGap2 + perpY * 16,
          x: playerPos.x + Math.cos(defAngleToHoop) * dGap2,
          y: playerPos.y + Math.sin(defAngleToHoop) * dGap2,
          phase: Math.random() * Math.PI * 2,
          speed: 1.45 * defSpeedMult,
          amp: 14,
          jumpZ: 0
        });
      }
    }

    var coverageLabel = defenders.length === 0 ? '🟢 LIVRE!' : (defenders.length === 2 ? '🔴 DUPLA MARCAÇÃO' : '🟡 CONTESTADO');
    var coverageCol = defenders.length === 0 ? '#2EAD4B' : (defenders.length === 2 ? '#DF2935' : '#F6AE2D');
    env.setStatus(playerPos.name + ' · Skill ' + skillVal + ' · ' + (defenders.length === 0 ? 'Sem marcação!' : 'Usa arco para evitar abafão!'));

    var drag = { active: false, startX: 0, startY: 0, curX: 0, curY: 0, startTime: 0, movedDist: 0 };
    var ball = {
      x: playerPos.x, y: playerPos.y, z: 16,
      vx: 0, vy: 0, vz: 0, spin: 0,
      flying: false, scored: false,
      banked: false, rimHits: 0, floorBounces: 0,
      flightTime: 0
    };
    var dunkSeq = null;
    var clockMs = 0;
    var netRipple = 0;
    var backboardFlash = 0;

    function isDunkReadyNow() {
      return type === 'open_layup' && !ball.flying && !dunkSeq && !env.isFinished() &&
        DH && DH.canTriggerNow(playerPos, defenders, env.skills);
    }

    function launchOneTapDunk() {
      if (!isDunkReadyNow()) return false;
      drag.active = false;
      dunkSeq = DH.createDunkSequence({
        player: playerPos,
        audio: audio,
        particles: env.particles,
        drive: 0,
        ratingDelta: 0.92,
        commentary: 'CORTE NAS COSTAS + AFUNDANÇO!! Recebeste sozinho debaixo do cesto e esmagaste o aro! (+2 PTS)',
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
    if (type === 'open_layup') {
      window.addEventListener('keydown', onKeyDown);
    }

    function computeLaunch(dx, dy) {
      var pullX = -dx;
      var pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 145);
      if (pullLen < (PH ? PH.CANCEL_PULL_RADIUS : 18)) return null;
      var dirX = pullX / pullLen;
      var dirY = pullY / pullLen;
      var spin = env.getSpin();
      var targetDist = pullLen * 2.15;
      var flightT = R.clamp(0.58 + targetDist / 380 + spin.y * 0.16, 0.48, 1.38);
      var horizSpeed = targetDist / flightT;
      var vz0 = ((R.RIM_Z - 16) + 0.5 * R.GRAVITY * flightT * flightT) / flightT;
      return {
        vx: dirX * horizSpeed,
        vy: dirY * horizSpeed,
        vz: vz0,
        flightT: flightT,
        power: R.clamp(pullLen / 120, 0, 1)
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (env.isFinished() || ball.flying || dunkSeq) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.active = true;
      drag.startX = pt.x; drag.startY = pt.y;
      drag.curX = pt.x; drag.curY = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.active || ball.flying || dunkSeq || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.curX, pt.y - drag.curY);
      drag.curX = pt.x; drag.curY = pt.y;
    });
    function releaseShot() {
      if (!drag.active || ball.flying || dunkSeq || env.isFinished()) return;
      var dur = performance.now() - drag.startTime;
      var moved = drag.movedDist;
      var wasTap = moved < 13 && dur <= 260;
      drag.active = false;
      if (wasTap && isDunkReadyNow()) {
        launchOneTapDunk();
        return;
      }
      if (PH && PH.isCancelZone(drag.curX - drag.startX, drag.curY - drag.startY, moved)) {
        if (env.setPadCue) env.setPadCue('idle', '');
        return;
      }
      var launch = computeLaunch(drag.curX - drag.startX, drag.curY - drag.startY);
      if (!launch) return;
      ball.flying = true;
      ball.x = playerPos.x; ball.y = playerPos.y; ball.z = 16;
      ball.vx = launch.vx; ball.vy = launch.vy; ball.vz = launch.vz;
      ball.flightTime = 0;
      defenders.forEach(function (d) { d.jumpZ = 20; });
      if (audio) audio.pass();
      env.setStatus('Bola no ar...');
    }
    canvas.addEventListener('pointerup', releaseShot);
    canvas.addEventListener('pointercancel', releaseShot);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.35);
        if (backboardFlash > 0) backboardFlash = Math.max(0, backboardFlash - dt * 3.2);

        if (dunkSeq) {
          dunkSeq.update(dt);
          return;
        }

        if (env.setPadCue && type === 'open_layup' && !ball.flying && !env.isFinished()) {
          if (isDunkReadyNow()) {
            env.setPadCue('steal', '🔥 TOCA (TAP): AFUNDAR! · ↓ BANDEJA');
          } else {
            env.setPadCue('idle', '↓ ARRASTA PARA FINALIZAR');
          }
        }

        defenders.forEach(function (d) {
          d.phase += dt * d.speed;
          var offset = Math.sin(d.phase) * d.amp;
          d.x = d.baseX + perpX * offset;
          d.y = d.baseY + perpY * offset;
          if (d.jumpZ > 0) d.jumpZ = Math.max(0, d.jumpZ - dt * 34);
        });

        if (!ball.flying) return;

        var subSteps = 2;
        var subDt = dt / subSteps;
        var spin = env.getSpin();

        for (var s = 0; s < subSteps; s++) {
          var prevX = ball.x;
          var prevY = ball.y;
          var prevZ = ball.z;

          ball.flightTime += subDt;
          // Pure deliberate side-spin (no indoor wind!)
          if (!ball.scored && ball.floorBounces === 0) {
            ball.vx += (-spin.x * 54) * subDt;
          }
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          ball.vz -= R.GRAVITY * subDt;
          ball.z += ball.vz * subDt;
          ball.spin += subDt * (ball.floorBounces > 0 ? 5 : 11);

          // 1. Defender Block check
          if (!env.isFinished() && !ball.scored && ball.flightTime < 0.40 && ball.flightTime > 0.05) {
            for (var dIdx = 0; dIdx < defenders.length; dIdx++) {
              var df = defenders[dIdx];
              var dDef = R.dist(ball.x, ball.y, df.x, df.y);
              var defReach = 27 + df.jumpZ * 0.55 + (env.oppRating - 55) * 0.12;
              if (dDef < 12 && ball.z < defReach) {
                ball.vx = -ball.vx * 0.4 + (Math.random() - 0.5) * 65;
                ball.vy = Math.abs(ball.vy) * 0.55 + 48;
                ball.vz = 42;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 14);
                if (audio) audio.block();
                var blkRes = buildShotResult(type, 'miss', false, false);
                blkRes.commentary = 'ABAFÃO!! O defesa bloqueou o teu lançamento!';
                blkRes.ratingDelta = -0.45;
                env.finish(blkRes, 'ABAFÃO!', '#DF2935');
                break;
              }
            }
          }

          // 2. Real 3D Glass Backboard Collision
          var crossedFrontToBack = prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0;
          var crossedBackToFront = prevY <= R.BACKBOARD_Y && ball.y > R.BACKBOARD_Y && ball.vy > 0;
          if (crossedFrontToBack || crossedBackToFront) {
            var frac = (R.BACKBOARD_Y - prevY) / (ball.y - prevY);
            var hitX = prevX + (ball.x - prevX) * frac;
            var hitZ = prevZ + (ball.z - prevZ) * frac;
            var withinWidth = Math.abs(hitX - R.HOOP_X) <= R.BACKBOARD_HALF_W + 3;
            var withinHeight = hitZ >= R.BACKBOARD_Z_MIN - 3 && hitZ <= R.BACKBOARD_Z_MAX + 3;

            if (withinWidth && withinHeight) {
              ball.x = hitX;
              ball.y = crossedFrontToBack ? R.BACKBOARD_Y + 2.5 : R.BACKBOARD_Y - 2.5;
              ball.z = hitZ;

              ball.vy = -ball.vy * 0.52;
              ball.vx = ball.vx * 0.68 - spin.x * 26;
              ball.vz = ball.vz * 0.78;

              var hitShooterSquare = crossedFrontToBack && Math.abs(hitX - R.HOOP_X) <= 15 && hitZ >= R.RIM_Z + 1 && hitZ <= R.RIM_Z + 26;
              if (hitShooterSquare && !ball.scored) {
                var toHoopX = R.HOOP_X - ball.x;
                var toHoopY = R.HOOP_Y - ball.y;
                var dropTime = Math.max(0.22, (Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * R.GRAVITY * (ball.z - R.RIM_Z))) + ball.vz) / R.GRAVITY);
                var bankHelp = R.clamp(0.42 + (skillVal / 99) * 0.25, 0.42, 0.68);
                ball.vx = ball.vx * (1 - bankHelp) + (toHoopX / dropTime) * bankHelp;
                ball.vy = ball.vy * (1 - bankHelp) + (toHoopY / dropTime) * bankHelp;
              }

              ball.banked = true;
              backboardFlash = 1.0;
              if (audio) audio.rimHit();
              R.spawnBurst(env.particles, hitX, R.projectY(R.BACKBOARD_Y, hitZ), '#FFFFFF', 10);
            }
          }

          // 3. Real 3D Rim Ring & Swish Cylinder Physics
          if (!ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
            var rFrac = (R.RIM_Z - prevZ) / (ball.z - prevZ);
            var rx = prevX + (ball.x - prevX) * rFrac;
            var ry = prevY + (ball.y - prevY) * rFrac;
            var dHoop = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);

            // Skills, wide-open looks & Situation Difficulty shape shooter's touch!
            var openBonus = typeof sp.openTouchBonus === 'number'
              ? sp.openTouchBonus
              : (type === 'open_layup' ? 3.2 : (defenders.length === 0 ? 1.3 : 0));
            var diffTighten = env.difficulty >= 4 ? -1.35 : (env.difficulty === 3 ? -0.75 : (env.difficulty === 2 ? -0.35 : 0));
            var skillBonus = (skillVal / 99) * 4.4 * env.energyFactor;
            var swishR = R.clamp(7.6 + skillBonus * 0.52 + openBonus * 0.48 + diffTighten, 5.6, 12.8);
            var rimOuterR = R.clamp(R.RIM_RADIUS + 4.8 + skillBonus * 0.40 + openBonus * 0.35 + diffTighten * 0.7, 12.8, 18.8);

            if (dHoop <= swishR) {
              ball.scored = true;
              ball.x = R.HOOP_X + (rx - R.HOOP_X) * 0.35;
              ball.y = R.HOOP_Y + (ry - R.HOOP_Y) * 0.35;
              ball.vx *= 0.18;
              ball.vy *= 0.18;
              ball.vz = Math.max(ball.vz * 0.45, -85);
              netRipple = 1.0;
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 26);
              if (audio) audio.swish();

              if (!env.isFinished()) {
                var tightDef = defenders.some(function (d) { return R.dist(playerPos.x, playerPos.y, d.x, d.y) < 44; });
                var speedOrDrib = ((env.skills.speed || 30) + (env.skills.dribbling || 30)) * 0.5;
                var andOne = tightDef && Math.random() < (0.10 + (speedOrDrib / 450));
                var qual = ball.rimHits === 0 ? 'perfect' : 'good';
                var label = ball.banked ? 'TABELA!!' : (qual === 'perfect' ? 'SWISH!!' : 'CESTO!!');
                env.finish(buildShotResult(type, qual, ball.banked, andOne), label, qual === 'perfect' ? '#F6AE2D' : '#2EAD4B');
              }
            } else if (dHoop <= rimOuterR && ball.rimHits < 2) {
              ball.rimHits += 1;
              if (audio) audio.rimHit();
              R.spawnBurst(env.particles, rx, R.projectY(ry, R.RIM_Z), '#F6AE2D', 8);

              var closeness = 1 - ((dHoop - swishR) / Math.max(1, rimOuterR - swishR));
              var contestPen = defenders.length >= 2 ? -0.14 : (defenders.length === 1 ? -0.06 : 0);
              var friendlyRollProb = R.clamp(0.14 + closeness * 0.46 + (skillVal / 230) + (openBonus * 0.04) + contestPen, 0.10, 0.80);

              if (ball.rimHits === 1 && Math.random() < friendlyRollProb) {
                ball.z = R.RIM_Z + 1.5;
                ball.vz = 72 + Math.random() * 20;
                ball.vx = (R.HOOP_X - rx) * 2.15;
                ball.vy = (R.HOOP_Y - ry) * 2.15;
              } else {
                var normalAng = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
                var bounceSpd = 68 + Math.min(75, Math.hypot(ball.vx, ball.vy) * 0.42);
                ball.z = R.RIM_Z + 1.5;
                ball.vx = Math.cos(normalAng) * bounceSpd;
                ball.vy = Math.sin(normalAng) * bounceSpd + 18;
                ball.vz = 64 + Math.random() * 28;
              }
            }
          }

          // 4. Floor bounce physics
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) * 0.54;
            ball.vx *= 0.78;
            ball.vy *= 0.78;
            if (ball.vz > 18) {
              ball.floorBounces += 1;
              if (audio) audio.bounce();
            } else {
              ball.vz = 0;
            }
            if (!ball.scored && !env.isFinished() && ball.floorBounces >= 1) {
              env.finish(buildShotResult(type, 'miss', ball.banked, false), ball.rimHits > 0 ? 'NO ARO!' : 'AO LADO!', '#DF2935');
            }
          }

          if (!ball.scored && !env.isFinished() && (ball.x < -12 || ball.x > R.W + 12 || ball.y < -15 || ball.y > R.H + 15 || ball.flightTime > 3.2)) {
            env.finish(buildShotResult(type, 'miss', ball.banked, false), 'FORA!', '#DF2935');
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : { x: 0, y: 0 };
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx);
        var dunkReady = isDunkReadyNow();

        // Authentic basketball coverage pill (top-left — NO fake indoor wind!)
        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 118, 20);
        ctx.strokeStyle = coverageCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(12, 8, 118, 20);
        ctx.fillStyle = coverageCol;
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(coverageLabel, 18, 18);

        // Zone label (top-right)
        ctx.fillStyle = 'rgba(15,23,34,0.85)';
        ctx.fillRect(R.W - 122, 8, 110, 20);
        ctx.strokeStyle = '#38506B';
        ctx.strokeRect(R.W - 122, 8, 110, 20);
        ctx.fillStyle = '#E2E8F0';
        ctx.textAlign = 'right';
        ctx.fillText(playerPos.name.slice(0, 18), R.W - 17, 18);

        if (type === 'freethrow') {
          R.drawPlayerSprite(ctx, 110, 94, '#2EAD4B', '', 8);
          R.drawPlayerSprite(ctx, 230, 94, '#2EAD4B', '', 8);
          R.drawPlayerSprite(ctx, 110, 126, '#DF2935', '', 8);
          R.drawPlayerSprite(ctx, 230, 126, '#DF2935', '', 8);
        }

        if (dunkReady && DH) {
          DH.drawDunkCue(ctx, playerPos, clockMs);
        }

        defenders.forEach(function (d) {
          R.drawPlayerSprite(ctx, d.x, d.y, '#DF2935', 'DEF', 11, null, Math.atan2(playerPos.y - d.y, playerPos.x - d.x), d.jumpZ);
        });
        R.drawPlayerSprite(ctx, playerPos.x, playerPos.y, '#F26419', 'TU', 12, dunkSeq ? '#FACC15' : '#F6AE2D', defAngleToHoop, playerPos.jumpZ || 0);

        // Aiming Trajectory Preview (length visibly reflects Shooting skill & Energy!)
        var sCancelling = drag.active && !ball.flying && !dunkSeq && PH && PH.isCancelZone(drag.curX - drag.startX, drag.curY - drag.startY, drag.movedDist);
        if (sCancelling) {
          PH.drawCancelCue(ctx, playerPos.x, playerPos.y);
          if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
        } else if (drag.active && drag.movedDist >= 10 && !ball.flying && !dunkSeq) {
          var launch = computeLaunch(drag.curX - drag.startX, drag.curY - drag.startY);
          if (launch) {
            ctx.strokeStyle = 'rgba(255,255,255,0.42)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(playerPos.x, playerPos.y);
            ctx.lineTo(playerPos.x - (drag.curX - drag.startX) * 0.45, playerPos.y - (drag.curY - drag.startY) * 0.45);
            ctx.stroke();

            var spin = env.getSpin();
            var aimMult = sp.aimHintMult || 1.0;
            var previewRatio = R.clamp((0.40 + (skillVal / 99) * 0.48 * env.energyFactor + (type === 'open_layup' ? 0.14 : 0)) * aimMult, 0.34, 0.94);
            var previewSteps = 13;
            var stepDt = (launch.flightT * previewRatio) / previewSteps;
            var simX = playerPos.x, simY = playerPos.y, simZ = 16;
            var svx = launch.vx, svy = launch.vy, svz = launch.vz;
            var cAcc = -spin.x * 54;

            for (var i = 1; i <= previewSteps; i++) {
              svx += cAcc * stepDt;
              simX += svx * stepDt;
              simY += svy * stepDt;
              svz -= R.GRAVITY * stepDt;
              simZ = Math.max(0, simZ + svz * stepDt);

              ctx.fillStyle = 'rgba(246, 174, 45, ' + R.clamp(1 - i / (previewSteps + 3), 0.18, 0.95).toFixed(2) + ')';
              ctx.beginPath();
              ctx.arc(simX, R.projectY(simY, simZ), 3.2 - i * 0.09, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.fillStyle = 'rgba(15,23,34,0.85)';
            ctx.fillRect(14, R.H - 22, 92, 12);
            ctx.fillStyle = launch.power > 0.88 ? '#DF2935' : '#2EAD4B';
            ctx.fillRect(16, R.H - 20, 88 * launch.power, 8);
          }
        } else if (!ball.flying && !dunkSeq && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.78)';
          ctx.fillRect(R.W / 2 - 124, R.H - 24, 248, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.8px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            dunkReady ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR! · ↓ BANDEJA' : '↓ ARRASTA PARA TRÁS · USA A TABELA! ↓',
            R.W / 2, R.H - 15
          );
        }

        R.drawBasketAndBall(ctx, dunkSeq ? dunkSeq.getBall() : ball, netRipple, backboardFlash);
        if (dunkSeq) dunkSeq.drawEffects(ctx);
        ctx.restore();
      },

      destroy: function () {
        if (type === 'open_layup') {
          window.removeEventListener('keydown', onKeyDown);
        }
      }
    };
  };
})(window.NSB);
