(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * TRANSVERSAL ONE-TAP DUNK, ELITE POSTER DUNK & MID-AIR DOUBLE-CLUTCH!
   * =========================================================================
   * Tier 1 — Open Rim Dunk (1-Tap when alone near the rim):
   *   Speed >= 80 AND (Dribbling >= 75 OR Shooting2 >= 75)
   *
   * Tier 2 — Elite Poster / Contact Dunk (1-Tap OVER a contesting defender / help!):
   *   Speed >= 88 AND Dribbling >= 85 AND Shooting2 >= 85
   *   - Against normal defenders (OVR < 76): dominant Poster Slam!
   *   - Against high-level Rim Protectors (OVR >= 76, rarer at 76-81, frequent at 83-88):
   *     When the Rim Protector leaps high to swat you, a brief mid-air slow-mo window
   *     opens! Swipe Left/Right (or A/D) mid-air to execute an acrobatic MJ-style
   *     DOUBLE-CLUTCH hand-switch layup under their arms to beat the block!
   */

  var DUNK_REQ_SPEED = 80;
  var DUNK_REQ_FINISH = 75;
  var POSTER_REQ_SPEED = 88;
  var POSTER_REQ_DRIB = 85;
  var POSTER_REQ_SHOOT2 = 85;
  var RIM_PROTECTOR_MIN_OVR = 76;

  var DUNK_TAKEOFF_RADIUS = 68;
  var POSTER_TAKEOFF_RADIUS = 74;

  var DUNK_BANNERS = [
    'AFUNDANÇO!! 💥',
    'TOMAHAWK SLAM!! 🔥',
    'NO ARO!! ⚡'
  ];

  var POSTER_BANNERS = [
    'POSTERIZADO!! 💥🔥',
    'AFUNDANÇO NA CARA!! 🔥',
    'POR CIMA DA AJUDA!! ⚡'
  ];

  function getUnlockStatus(skills) {
    var spd = (skills && typeof skills.speed === 'number') ? skills.speed : 0;
    var drib = (skills && typeof skills.dribbling === 'number') ? skills.dribbling : 0;
    var s2 = (skills && typeof skills.shooting2 === 'number') ? skills.shooting2 : 0;
    var hasSpeed = spd >= DUNK_REQ_SPEED;
    var hasFinish = drib >= DUNK_REQ_FINISH || s2 >= DUNK_REQ_FINISH;
    var posterUnlocked = (spd >= POSTER_REQ_SPEED) && (drib >= POSTER_REQ_DRIB) && (s2 >= POSTER_REQ_SHOOT2);
    return {
      unlocked: hasSpeed && hasFinish,
      posterUnlocked: posterUnlocked,
      speed: spd,
      dribbling: drib,
      shooting2: s2,
      reqSpeed: DUNK_REQ_SPEED,
      reqFinish: DUNK_REQ_FINISH,
      posterReqSpeed: POSTER_REQ_SPEED,
      posterReqDrib: POSTER_REQ_DRIB,
      posterReqShoot2: POSTER_REQ_SHOOT2,
      label: 'VEL ≥ ' + DUNK_REQ_SPEED + ' + (DRIB ≥ ' + DUNK_REQ_FINISH + ' ou 2PT ≥ ' + DUNK_REQ_FINISH + ')',
      posterLabel: 'VEL ≥ ' + POSTER_REQ_SPEED + ' + DRIB ≥ ' + POSTER_REQ_DRIB + ' + 2PT ≥ ' + POSTER_REQ_SHOOT2
    };
  }

  function isUnlocked(skills) {
    return getUnlockStatus(skills).unlocked;
  }

  function isPosterUnlocked(skills) {
    return getUnlockStatus(skills).posterUnlocked;
  }

  function isDefenderBlockingRim(R, player, def) {
    if (!def) return false;
    if (def.beaten) return false;
    if (def.stumbleTimer && def.stumbleTimer > 0) return false;
    if (def.stance === 'wrong_footed') return false;

    var dPlayer = R.dist(player.x, player.y, def.x, def.y);
    var dHoop = R.dist(def.x, def.y, R.HOOP_X, R.HOOP_Y + 6);
    var pHoop = R.dist(player.x, player.y, R.HOOP_X, R.HOOP_Y + 6);

    // True hoop-relative projection: along < 0 means defender is behind the player's back!
    var hx = R.HOOP_X - player.x;
    var hy = (R.HOOP_Y + 6) - player.y;
    var hLen = Math.max(1, Math.hypot(hx, hy));
    var along = ((def.x - player.x) * (hx / hLen)) + ((def.y - player.y) * (hy / hLen));

    // Defender is behind the player's back -> much smaller minimum clearance needed to dunk!
    if (along <= -2 && dPlayer >= 14) return false;
    if (dHoop > pHoop + 6 && dPlayer >= 16) return false;
    // Defender is too far from both the player and the rim to contest the dunk
    if (dPlayer >= 38 && dHoop >= 44) return false;
    // Defender right next to the rim or directly between player and hoop blocks the open dunk!
    return true;
  }

  /**
   * Returns { mode: 'open' | 'poster', defender: obj|null } OR null if not available!
   */
  function getOpportunity(player, defenders, skills) {
    var R = NSB.match.renderer;
    if (!R || !player) return null;
    var st = getUnlockStatus(skills);
    if (!st.unlocked && !st.posterUnlocked) return null;

    var distToRim = R.dist(player.x, player.y, R.HOOP_X, R.HOOP_Y + 8);
    var maxR = st.posterUnlocked ? POSTER_TAKEOFF_RADIUS : DUNK_TAKEOFF_RADIUS;
    if (distToRim > maxR) return null;

    var blockingDef = null;
    if (defenders && defenders.length) {
      for (var i = 0; i < defenders.length; i++) {
        if (isDefenderBlockingRim(R, player, defenders[i])) {
          blockingDef = defenders[i];
          break;
        }
      }
    }

    if (!blockingDef) {
      return (st.unlocked && distToRim <= DUNK_TAKEOFF_RADIUS)
        ? { mode: 'open', defender: null }
        : null;
    }

    // Defender is contesting the rim -> only Elite Poster Dunkers can attempt a Contact Slam!
    if (st.posterUnlocked && distToRim <= POSTER_TAKEOFF_RADIUS) {
      return { mode: 'poster', defender: blockingDef };
    }
    return null;
  }

  function canTriggerNow(player, defenders, skills) {
    return Boolean(getOpportunity(player, defenders, skills));
  }

  function drawDunkCue(ctx, player, clockMs, oppMode) {
    var R = NSB.match.renderer;
    if (!R || !player) return;

    var isPoster = (oppMode === 'poster');
    var pulse = 0.5 + 0.5 * Math.sin((clockMs || 0) * (isPoster ? 0.016 : 0.012));
    var rimScreenY = R.projectY(R.HOOP_Y, R.RIM_Z);

    ctx.save();
    ctx.strokeStyle = isPoster
      ? ('rgba(239, 68, 68, ' + (0.65 + pulse * 0.35).toFixed(2) + ')')
      : ('rgba(250, 204, 21, ' + (0.55 + pulse * 0.45).toFixed(2) + ')');
    ctx.lineWidth = (isPoster ? 3.2 : 2.6) + pulse * 1.4;
    ctx.beginPath();
    ctx.arc(R.HOOP_X, rimScreenY, R.RIM_RADIUS + 6 + pulse * (isPoster ? 7 : 5), 0, Math.PI * 2);
    ctx.stroke();

    if (isPoster) {
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.55 + pulse * 0.45).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(R.HOOP_X, rimScreenY, R.RIM_RADIUS + 12 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isPoster
      ? ('rgba(239, 68, 68, ' + (0.20 + pulse * 0.16).toFixed(2) + ')')
      : ('rgba(242, 100, 25, ' + (0.16 + pulse * 0.14).toFixed(2) + ')');
    ctx.strokeStyle = isPoster ? '#EF4444' : '#FACC15';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, 18 + pulse * 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    var tagW = isPoster ? 132 : 114;
    var tagH = 18;
    var tagX = R.HOOP_X - tagW / 2;
    var tagY = Math.max(30, rimScreenY - 34);
    ctx.fillStyle = isPoster ? 'rgba(185, 28, 28, 0.96)' : 'rgba(242, 84, 27, 0.94)';
    ctx.fillRect(tagX, tagY, tagW, tagH);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(tagX, tagY, tagW, tagH);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 8.8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPoster ? '💥 TOCA: POSTERIZAR!!' : '🔥 TOCA: AFUNDAR!', R.HOOP_X, tagY + tagH / 2);
    ctx.restore();
  }

  /**
   * Animated 2.5D Slam Dunk Sequence — Open Dunk, Elite Poster Dunk, & Rim-Protector Double-Clutch!
   */
  function createDunkSequence(opts) {
    opts = opts || {};
    opts.markBallReleased && opts.markBallReleased();
    var R = NSB.match.renderer;
    var player = opts.player;
    var posterDef = opts.posterDefender || null;
    var isPoster = Boolean(posterDef);
    var audio = opts.audio;
    var particles = opts.particles || [];
    var canvas = opts.canvas || null;
    var setPadCue = opts.setPadCue || null;
    var onRimSlam = opts.onRimSlam;
    var onComplete = opts.onComplete;
    var triggerShake = opts.triggerShake || null;

    // Roll Poster Dunk & Elite Rim Protector encounter (zero RNG offensive fouls during dunks!)
    var posterSuccess = true;
    var posterAndOne = false;
    var defJumpsOnPoster = false;
    var isRimProtectorBlockThreat = false;
    var oppR = typeof opts.oppRating === 'number' ? opts.oppRating : 72;

    if (isPoster) {
      var sk = opts.skills || {};
      var athAvg = ((sk.speed || 88) * 0.45 + Math.max(sk.dribbling || 85, sk.shooting2 || 85) * 0.55);
      var defPlanted = Boolean(posterDef.planted || posterDef.stance === 'committed');
      var isHighLevelRimProtector = oppR >= RIM_PROTECTOR_MIN_OVR;
      var rimProtQ = isHighLevelRimProtector ? R.clamp((oppR - RIM_PROTECTOR_MIN_OVR) / 12, 0, 1) : 0;

      if (!isHighLevelRimProtector) {
        // Non-elite defenders (< 76 OVR) are NOT Rim Protectors -> clean Poster Slam (most jump & get posterized!)
        posterSuccess = true;
        posterAndOne = Math.random() < (defPlanted ? 0.28 : 0.42);
        defJumpsOnPoster = defPlanted ? (Math.random() < 0.68) : (Math.random() < 0.92);
      } else {
        // High-level defense (OVR 76-88): occasional Rim Protector threat ->
        // opening the skill-based Mid-Air DOUBLE-CLUTCH counter-play window!
        var rimProtAppearProb = R.clamp(0.18 + rimProtQ * 0.34, 0.16, 0.54);
        if (Math.random() < rimProtAppearProb) {
          isRimProtectorBlockThreat = true;
          defJumpsOnPoster = true;
          // Powering straight through an Elite Rim Protector without Double-Clutch risks getting blocked!
          var powerThroughProb = R.clamp(0.30 + (athAvg - oppR) * 0.014, 0.16, 0.46);
          posterSuccess = Math.random() < powerThroughProb;
          posterAndOne = posterSuccess && Math.random() < 0.45;
        } else {
          posterSuccess = true;
          posterAndOne = Math.random() < (defPlanted ? 0.26 : 0.40);
          defJumpsOnPoster = defPlanted ? (Math.random() < 0.72) : (Math.random() < 0.94);
        }
      }
    }

    var startX = player.x;
    var startY = player.y;
    var defStartX = posterDef ? posterDef.x : 0;
    var defStartY = posterDef ? posterDef.y : 0;

    // Separate attacker & jumping defender laterally side-by-side at the rim so the defender's leap is unmistakable!
    var approachSide = Math.abs(startX - R.HOOP_X) > 6
      ? (startX >= R.HOOP_X ? 1 : -1)
      : ((posterDef && defStartX >= R.HOOP_X) ? -1 : 1);
    var rimX = isPoster ? (R.HOOP_X + approachSide * 10) : R.HOOP_X;
    var rimY = R.HOOP_Y + (isPoster ? 6 : 5);
    var landX = R.clamp(R.HOOP_X + approachSide * 18, 40, R.W - 40);
    var landY = R.HOOP_Y + 26;

    // Defender jumps cleanly on the opposite side of the rim (no overlap under the attacker!)
    var defMeetX = posterDef ? R.clamp(R.HOOP_X - approachSide * 19, 34, R.W - 34) : 0;
    var defMeetY = posterDef ? R.clamp(Math.max(defStartY, R.HOOP_Y + 26), R.HOOP_Y + 26, R.HOOP_Y + 46) : 0;

    // True impact vector blowing defender away on the opposite side of the rim
    var knockDirX = -approachSide * 0.72 + (posterDef ? R.clamp((defStartX - startX) / 60, -0.4, 0.4) : 0);
    var knockDirY = -0.68;
    var kNorm = Math.max(1, Math.hypot(knockDirX, knockDirY));
    var knockDist = isPoster ? (defJumpsOnPoster ? 44 : 36) : 0;
    var defKnockX = posterDef ? R.clamp(defMeetX + (knockDirX / kNorm) * knockDist, 24, R.W - 24) : 0;
    var defKnockY = posterDef ? R.clamp(defMeetY + (knockDirY / kNorm) * knockDist, R.BASELINE_Y + 8, R.HALFCOURT_Y - 22) : 0;

    var t = 0;
    var slamTime = isPoster ? 0.38 : 0.34;
    var endTime = isPoster ? 0.86 : 0.72;
    var peakZ = isPoster ? (R.RIM_Z + 18) : (R.RIM_Z + 8);
    var resolvedMid = false;
    var done = false;
    var hitStopTimer = 0;
    var shakeTimer = 0;
    var shakeDuration = isPoster ? 0.36 : 0.24;
    var impactFlash = 0;
    var defJumpDustDone = false;
    var defLandDustDone = false;
    var shockwaves = [];
    var afterimages = [];
    var impactLines = [];

    // Mid-Air Double-Clutch state (ONLY when facing a high-level Rim Protector!)
    var didDoubleClutch = false;
    var clutchDir = 0;
    var clutchT = 0;
    var clutchDur = 0.56;
    var clutchStartX = 0, clutchStartY = 0, clutchStartZ = 0;
    var clutchEndX = 0, clutchEndY = 0;
    var clutchDefStartX = 0, clutchDefStartY = 0, clutchDefStartZ = 0;
    var clutchScored = false;
    var clutchWindowOpen = false;
    var swipeTrack = { active: false, sx: 0, sy: 0 };

    var ball = {
      x: startX,
      y: startY,
      z: 18,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0
    };

    if (audio) audio.bounce();
    R.spawnBurst(particles, startX, startY, isPoster ? '#EF4444' : '#FACC15', 12);

    function fireRimSlam() {
      if (audio) {
        if (typeof audio.dunkSlam === 'function') audio.dunkSlam();
        else if (typeof audio.rimHit === 'function') audio.rimHit();
      }
      if (triggerShake) triggerShake(isPoster ? 6.0 : 4.6, 0.22);
      if (onRimSlam) onRimSlam();
    }

    function spawnImpactLines(cx, cy, count, color) {
      for (var k = 0; k < count; k++) {
        var ang = (Math.PI * 2 * k) / count + (Math.random() - 0.5) * 0.25;
        impactLines.push({
          x: cx,
          y: cy,
          ang: ang,
          inner: 10 + Math.random() * 6,
          outer: 28 + Math.random() * 18,
          life: 1.0,
          color: k % 2 === 0 ? color : '#FFFFFF'
        });
      }
    }

    function triggerDoubleClutch(dir) {
      if (!clutchWindowOpen || didDoubleClutch || resolvedMid || done) return;
      didDoubleClutch = true;
      clutchWindowOpen = false;
      clutchDir = dir >= 0 ? 1 : -1;
      clutchT = 0;
      hitStopTimer = 0.045;
      clutchStartX = player.x;
      clutchStartY = player.y;
      clutchStartZ = player.jumpZ;
      clutchEndX = R.clamp(R.HOOP_X + clutchDir * 30, 38, R.W - 38);
      clutchEndY = R.HOOP_Y + 24;
      if (posterDef) {
        clutchDefStartX = posterDef.x;
        clutchDefStartY = posterDef.y;
        clutchDefStartZ = posterDef.jumpZ || 38;
      }
      if (audio) audio.pass();
      var swY = R.projectY(player.y, player.jumpZ);
      shockwaves.push({ x: player.x, y: swY, life: 0.9, color: '#38BDF8' });
      R.spawnBurst(particles, player.x, swY, '#38BDF8', 18);
      if (setPadCue) setPadCue('steal', '✨ DOUBLE-CLUTCH NO AR!!');
      detachInputs();
    }

    // Lightweight temporary mid-air swipe & keyboard listeners (ONLY attached for Rim Protector threats!)
    var inputsAttached = false;
    function onPtrDown(e) {
      if (!clutchWindowOpen || didDoubleClutch || done) return;
      var pt = R.getCanvasPos(canvas, e);
      swipeTrack.active = true;
      swipeTrack.sx = pt.x;
      swipeTrack.sy = pt.y;
    }
    function onPtrMove(e) {
      if (!swipeTrack.active || !clutchWindowOpen || didDoubleClutch || done) return;
      var pt = R.getCanvasPos(canvas, e);
      var dx = pt.x - swipeTrack.sx;
      var dy = pt.y - swipeTrack.sy;
      if (Math.abs(dx) >= 20 && Math.abs(dx) > Math.abs(dy) * 1.05) {
        swipeTrack.active = false;
        triggerDoubleClutch(dx > 0 ? 1 : -1);
      }
    }
    function onPtrUp(e) {
      if (!swipeTrack.active) return;
      swipeTrack.active = false;
      if (!clutchWindowOpen || didDoubleClutch || done) return;
      var pt = R.getCanvasPos(canvas, e);
      var dx = pt.x - swipeTrack.sx;
      var dy = pt.y - swipeTrack.sy;
      if (Math.abs(dx) >= 14 && Math.abs(dx) > Math.abs(dy) * 1.0) {
        triggerDoubleClutch(dx > 0 ? 1 : -1);
      }
    }
    function onClutchKey(e) {
      if (!clutchWindowOpen || didDoubleClutch || done) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        triggerDoubleClutch(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        triggerDoubleClutch(1);
      }
    }

    function detachInputs() {
      if (!inputsAttached) return;
      inputsAttached = false;
      if (canvas) {
        canvas.removeEventListener('pointerdown', onPtrDown);
        canvas.removeEventListener('pointermove', onPtrMove);
        canvas.removeEventListener('pointerup', onPtrUp);
        canvas.removeEventListener('pointercancel', onPtrUp);
      }
      window.removeEventListener('keydown', onClutchKey);
    }

    if (isRimProtectorBlockThreat) {
      inputsAttached = true;
      if (canvas) {
        canvas.addEventListener('pointerdown', onPtrDown);
        canvas.addEventListener('pointermove', onPtrMove);
        canvas.addEventListener('pointerup', onPtrUp);
        canvas.addEventListener('pointercancel', onPtrUp);
      }
      window.addEventListener('keydown', onClutchKey);
    }

    return {
      update: function (dt) {
        // Always decay visual FX cleanly (even after 'done' while the result banner is displayed!)
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        if (impactFlash > 0) impactFlash = Math.max(0, impactFlash - dt * 3.8);

        for (var i = shockwaves.length - 1; i >= 0; i--) {
          shockwaves[i].life -= dt * 3.2;
          if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
        }
        for (var j = afterimages.length - 1; j >= 0; j--) {
          afterimages[j].life -= dt * 4.4;
          if (afterimages[j].life <= 0) afterimages.splice(j, 1);
        }
        for (var m = impactLines.length - 1; m >= 0; m--) {
          impactLines[m].life -= dt * 4.8;
          if (impactLines[m].life <= 0) impactLines.splice(m, 1);
        }

        if (hitStopTimer > 0) {
          hitStopTimer = Math.max(0, hitStopTimer - dt);
          return;
        }

        // Keep ball bouncing naturally after completion instead of freezing mid-air
        if (done) {
          if (ball.z > 0 || Math.abs(ball.vz) > 8) {
            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;
            ball.vz -= R.GRAVITY * dt;
            ball.z += ball.vz * dt;
            if (ball.z <= 0) {
              ball.z = 0;
              ball.vz = Math.abs(ball.vz) * 0.42;
              ball.vx *= 0.72;
              ball.vy *= 0.72;
              if (ball.vz < 12) ball.vz = 0;
            }
            ball.spin += dt * 7;
          }
          return;
        }

        // ===================================================================
        // BRANCH A: ACROBATIC MID-AIR DOUBLE-CLUTCH LAYUP (MJ Hand-Switch!)
        // ===================================================================
        if (didDoubleClutch) {
          clutchT += dt;
          var cp = R.clamp(clutchT / clutchDur, 0, 1);

          // Player ducks slightly under the flying Rim Protector & glides laterally to scoop it in!
          var glideEase = 1 - Math.pow(1 - cp, 2);
          player.x = clutchStartX + (clutchEndX - clutchStartX) * glideEase;
          player.y = clutchStartY + (clutchEndY - clutchStartY) * glideEase;
          player.jumpZ = Math.max(0, clutchStartZ * (1 - cp) * (1 - cp * 0.35));

          // Rim Protector flies helplessly past OVER the player in the opposite/forward direction!
          if (posterDef) {
            var flyX = R.clamp(clutchDefStartX - clutchDir * 24, 24, R.W - 24);
            var flyY = R.clamp(clutchDefStartY + 14, R.BASELINE_Y + 10, R.HALFCOURT_Y - 18);
            posterDef.x = clutchDefStartX + (flyX - clutchDefStartX) * glideEase;
            posterDef.y = clutchDefStartY + (flyY - clutchDefStartY) * glideEase;
            posterDef.jumpZ = Math.max(0, Math.sin(Math.min(1, 0.35 + cp * 0.9) * Math.PI) * Math.max(46, clutchDefStartZ));
          }

          if (afterimages.length < 8 && cp < 0.65) {
            afterimages.push({ x: player.x, y: player.y, z: player.jumpZ, life: 0.72, color: '#38BDF8' });
          }

          // Ball dips low for the hand-switch, then scoops smoothly up into the rim cylinder!
          if (cp < 0.42) {
            var dp = cp / 0.42;
            ball.x = player.x + clutchDir * (8 + dp * 8);
            ball.y = player.y - 2;
            ball.z = Math.max(14, player.jumpZ - 4 + dp * 14);
          } else if (cp < 0.72) {
            var up = (cp - 0.42) / 0.30;
            ball.x = (player.x + clutchDir * 14) + (R.HOOP_X - (player.x + clutchDir * 14)) * up;
            ball.y = player.y + (R.HOOP_Y - player.y) * up;
            ball.z = 26 + Math.sin(up * Math.PI * 0.65) * (R.RIM_Z - 14);
          } else {
            if (!clutchScored) {
              clutchScored = true;
              ball.x = R.HOOP_X;
              ball.y = R.HOOP_Y;
              ball.z = R.RIM_Z - 1;
              ball.vz = -75;
              var rSy = R.projectY(R.HOOP_Y, R.RIM_Z);
              shockwaves.push({ x: R.HOOP_X, y: rSy, life: 0.95, color: '#38BDF8' });
              R.spawnBurst(particles, R.HOOP_X, rSy, '#FACC15', 30);
              if (audio && typeof audio.swish === 'function') audio.swish();
              fireRimSlam();
            }
            ball.vz -= R.GRAVITY * dt;
            ball.z = Math.max(0, ball.z + ball.vz * dt);
          }
          ball.spin += dt * 11;

          if (cp >= 1 && !done) {
            done = true;
            detachInputs();
            if (onComplete) {
              var baseDelta = typeof opts.ratingDelta === 'number' ? opts.ratingDelta : 0.98;
              onComplete({
                banner: 'DOUBLE-CLUTCH!! ✨🔥',
                color: '#38BDF8',
                result: {
                  success: true,
                  quality: 'perfect',
                  points: 2,
                  made2: 1,
                  made3: 0,
                  assist: 0,
                  steal: 0,
                  rebound: 0,
                  drive: typeof opts.drive === 'number' ? opts.drive : 1,
                  dunk: false,
                  doubleClutch: true,
                  shotAttempt: true,
                  ratingDelta: baseDelta + 0.22,
                  commentary: 'MAGIA NO AR (DOUBLE-CLUTCH)!! Mudaste de mão em pleno voo para fugir ao protetor de aro! (+2 PTS)'
                }
              });
            }
          }
          return;
        }

        // ===================================================================
        // BRANCH B: NORMAL / POSTER DUNK (with Rim-Protector Slow-Mo Window!)
        // ===================================================================
        var rawP = R.clamp(t / slamTime, 0, 1);
        clutchWindowOpen = Boolean(isRimProtectorBlockThreat && !didDoubleClutch && !resolvedMid && rawP >= 0.16 && rawP <= 0.92);
        if (clutchWindowOpen && setPadCue) {
          setPadCue('contest', '⚡ SWIPE ⬅/➡ NO AR: DOUBLE-CLUTCH!');
        }

        // Tactical mid-air slow-mo ONLY during the rare Rim Protector block window!
        var rimQScale = R.clamp((oppR - RIM_PROTECTOR_MIN_OVR) / 12, 0, 1);
        var slowFactor = clutchWindowOpen ? (0.35 + rimQScale * 0.11) : 1.0;
        var effDt = dt * slowFactor;
        t += effDt;

        if (t < slamTime) {
          var p = R.clamp(t / slamTime, 0, 1);
          var ease = 1 - Math.pow(1 - p, 2);
          var arcOffsetX = isPoster ? (Math.sin(p * Math.PI) * approachSide * 7) : 0;
          player.x = startX + (rimX - startX) * ease + arcOffsetX;
          player.y = startY + (rimY - startY) * ease;
          player.jumpZ = Math.sin(p * Math.PI * 0.56) * peakZ;

          if (posterDef && defJumpsOnPoster) {
            if (!defJumpDustDone && p >= 0.10) {
              defJumpDustDone = true;
              R.spawnBurst(particles, posterDef.x, posterDef.y + 6, isRimProtectorBlockThreat ? '#38BDF8' : '#FFFFFF', 10);
              if (isRimProtectorBlockThreat && audio) audio.click();
            }
            // High vertical contest leap cleanly side-by-side (opposite the attacker) so ground-to-air separation is unmistakable!
            var defStepEase = 1 - Math.pow(1 - Math.min(1, p * 1.15), 2);
            posterDef.x = defStartX + (defMeetX - defStartX) * defStepEase;
            posterDef.y = defStartY + (defMeetY - defStartY) * defStepEase;
            posterDef.jumpZ = Math.sin(Math.min(1, p * 1.04) * Math.PI * 0.58) * (isRimProtectorBlockThreat ? 56 : 50);
          }

          ball.x = player.x + (startX >= rimX ? -4 : 4) * (1 - p);
          ball.y = player.y - 2;
          ball.z = player.jumpZ + 12;
          ball.spin += effDt * 8;

          if (afterimages.length < 8) {
            afterimages.push({ x: player.x, y: player.y, z: player.jumpZ, life: 0.78, color: isPoster ? '#EF4444' : '#FACC15' });
          }
        } else {
          if (!resolvedMid) {
            resolvedMid = true;
            clutchWindowOpen = false;
            detachInputs();
            if (posterSuccess) {
              if (isPoster) {
                hitStopTimer = 0.075;
                impactFlash = 0.95;
              }
              shakeTimer = shakeDuration;
              var rimSy = R.projectY(R.HOOP_Y, R.RIM_Z);
              shockwaves.push({ x: R.HOOP_X, y: rimSy, life: 1.0, color: '#FACC15' });
              if (isPoster) {
                shockwaves.push({ x: R.HOOP_X, y: rimSy, life: 0.85, color: '#EF4444' });
                spawnImpactLines(R.HOOP_X, rimSy, 10, '#FACC15');
                if (posterDef) {
                  var clashX = (player.x + posterDef.x) * 0.5;
                  var clashY = R.projectY((player.y + posterDef.y) * 0.5, (player.jumpZ + (posterDef.jumpZ || 12)) * 0.5);
                  spawnImpactLines(clashX, clashY, 8, '#EF4444');
                  R.spawnBurst(particles, clashX, clashY, '#EF4444', 24);
                  defStartX = posterDef.x;
                  defStartY = posterDef.y;
                }
              }
              ball.x = R.HOOP_X;
              ball.y = R.HOOP_Y;
              ball.z = R.RIM_Z - 2;
              ball.vz = -115;
              if (audio) {
                audio.block();
                audio.swish();
                if (posterAndOne) audio.whistle();
              }
              R.spawnBurst(particles, R.HOOP_X, rimSy, '#FACC15', isPoster ? 48 : 32);
              fireRimSlam();
            } else {
              hitStopTimer = 0.055;
              impactFlash = 0.75;
              shakeTimer = 0.26;
              var rejY = R.projectY(player.y, player.jumpZ);
              shockwaves.push({ x: R.HOOP_X, y: R.projectY(R.HOOP_Y, R.RIM_Z), life: 1.0, color: '#EF4444' });
              spawnImpactLines(player.x, rejY, 8, '#EF4444');
              ball.vx = (startX >= rimX ? 86 : -86);
              ball.vy = 78;
              ball.vz = 62;
              if (audio) audio.block();
              R.spawnBurst(particles, player.x, rejY, '#DF2935', 28);
            }
          }

          var lp = R.clamp((t - slamTime) / (endTime - slamTime), 0, 1);
          if (posterSuccess) {
            player.x = rimX + (landX - rimX) * lp;
            player.y = rimY + (landY - rimY) * lp;
            player.jumpZ = Math.max(0, (1 - lp) * (peakZ - 4) * (1 - lp * 0.35));
            if (posterDef) {
              var kEase = 1 - Math.pow(1 - lp, 2.4);
              posterDef.x = defStartX + (defKnockX - defStartX) * kEase;
              posterDef.y = defStartY + (defKnockY - defStartY) * kEase;
              var airArc = defJumpsOnPoster ? (1 - lp * 1.25) * 46 : Math.sin(Math.min(1, lp * 1.5) * Math.PI) * 12;
              posterDef.jumpZ = Math.max(0, airArc);
              if (!defLandDustDone && lp >= 0.68) {
                defLandDustDone = true;
                R.spawnBurst(particles, posterDef.x, posterDef.y + 4, '#CBD5E1', 10);
              }
            }
          } else {
            player.x = rimX + (startX - rimX) * lp * 0.68;
            player.y = rimY + (startY - rimY) * lp * 0.68;
            player.jumpZ = Math.max(0, (1 - lp) * 28);
            if (posterDef) {
              posterDef.jumpZ = Math.max(0, (1 - lp) * 48);
            }
          }

          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.vz -= R.GRAVITY * dt;
          ball.z += ball.vz * dt;
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) * 0.45;
            ball.vx *= 0.75;
            ball.vy *= 0.75;
          }
          ball.spin += dt * 10;
        }

        if (t >= endTime && !done) {
          done = true;
          detachInputs();
          if (!onComplete) return;

          if (posterSuccess) {
            var pts = posterAndOne ? 3 : 2;
            var banner = opts.banner || (isPoster
              ? (posterAndOne ? 'POSTER + AND-ONE!! 🔥' : POSTER_BANNERS[Math.floor(Math.random() * POSTER_BANNERS.length)])
              : DUNK_BANNERS[Math.floor(Math.random() * DUNK_BANNERS.length)]);
            var baseDelta = typeof opts.ratingDelta === 'number' ? opts.ratingDelta : 0.98;
            if (isPoster) baseDelta += posterAndOne ? 0.34 : 0.22;
            var dunkRes = {
              success: true,
              quality: 'perfect',
              points: pts,
              made2: 1,
              made3: 0,
              assist: 0,
              steal: 0,
              rebound: 0,
              drive: typeof opts.drive === 'number' ? opts.drive : 1,
              dunk: true,
              posterDunk: isPoster,
              shotAttempt: true,
              ratingDelta: baseDelta,
              commentary: isPoster
                ? (posterAndOne
                  ? 'POSTER MONSTRUOSO + FALTA (AND-ONE)!! Afundaste por cima do defesa e ainda convertes o lance livre! (+3 PTS)'
                  : 'BOOOOM!! POSTER DUNK NA CARA DO DEFESA!! Esmagaste o aro com contacto total! (+2 PTS)')
                : (opts.commentary || 'BOOOOM!! AFUNDANÇO EXPLOSIVO NO ARO!! O pavilhão vem abaixo! (+2 PTS)')
            };
            if (posterAndOne) {
              dunkRes.andOne = true;
              dunkRes.fta = 1;
              dunkRes.ftm = 1;
            }
            onComplete({
              banner: banner,
              color: '#F6AE2D',
              result: dunkRes
            });
          } else {
            onComplete({
              banner: 'ABAFÃO NO ARO!!',
              color: '#DF2935',
              result: {
                success: false,
                quality: 'miss',
                points: 0,
                made2: 0,
                made3: 0,
                assist: 0,
                steal: 0,
                rebound: 0,
                drive: 0,
                shotAttempt: true,
                ratingDelta: -0.38,
                commentary: 'ABAFÃO DO PROTETOR DE ARO!! Faz swipe lateral (⬅/➡) no ar para um Double-Clutch quando ele saltar!'
              }
            });
          }
        }
      },

      getBall: function () {
        return ball;
      },

      getShake: function () {
        if (shakeTimer <= 0) return { x: 0, y: 0 };
        var mag = (shakeTimer / shakeDuration) * (isPoster ? 9.0 : 5.2);
        return {
          x: (Math.random() - 0.5) * mag * 2,
          y: (Math.random() - 0.5) * mag * 2
        };
      },

      drawEffects: function (ctx) {
        if (impactFlash > 0) {
          ctx.save();
          ctx.fillStyle = posterSuccess
            ? ('rgba(250, 204, 21, ' + (impactFlash * 0.24).toFixed(2) + ')')
            : ('rgba(239, 68, 68, ' + (impactFlash * 0.28).toFixed(2) + ')');
          ctx.fillRect(0, 0, R.W, R.H);
          ctx.restore();
        }

        if (posterDef && posterDef.jumpZ > 4) {
          var dElevY = R.projectY(posterDef.y, posterDef.jumpZ);
          var isThreat = Boolean(clutchWindowOpen);
          var jumpRatio = R.clamp(posterDef.jumpZ / 54, 0.15, 1);
          ctx.save();

          // 1) Floor takeoff ellipse anchored on court so vertical elevation pops immediately!
          ctx.strokeStyle = isThreat ? 'rgba(56, 189, 248, 0.72)' : 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = isThreat ? 2.0 : 1.5;
          ctx.beginPath();
          ctx.ellipse(posterDef.x, posterDef.y + 6, 11, 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 2) Twin upward leap speed-streaks from ground shadow to airborne defender
          ctx.strokeStyle = isThreat ? 'rgba(56, 189, 248, 0.58)' : 'rgba(255, 255, 255, 0.38)';
          ctx.lineWidth = isThreat ? 2.0 : 1.6;
          ctx.beginPath();
          ctx.moveTo(posterDef.x - 5, posterDef.y + 4);
          ctx.lineTo(posterDef.x - 5, dElevY + 10);
          ctx.moveTo(posterDef.x + 5, posterDef.y + 4);
          ctx.lineTo(posterDef.x + 5, dElevY + 10);
          ctx.stroke();

          // 3) Outstretched blocking arm + hand reaching skyward toward the rim/ball!
          var armReach = 10 + jumpRatio * 9;
          var shX = posterDef.x + (R.HOOP_X >= posterDef.x ? 5 : -5);
          var shY = dElevY - 3;
          var handX = posterDef.x + (R.HOOP_X - posterDef.x) * 0.52;
          var handY = dElevY - armReach;
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(15, 23, 34, 0.85)';
          ctx.lineWidth = 5.4;
          ctx.beginPath();
          ctx.moveTo(shX, shY);
          ctx.lineTo(handX, handY);
          ctx.stroke();
          ctx.strokeStyle = isThreat ? '#38BDF8' : '#F8FAFC';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(shX, shY);
          ctx.lineTo(handX, handY);
          ctx.stroke();

          ctx.fillStyle = isThreat ? '#38BDF8' : '#FCA5A5';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(handX, handY, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // 4) Crisp Rim-Protector block threat aura & prompt during Double-Clutch window!
          if (isThreat) {
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(posterDef.x, dElevY, 16, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(15, 23, 34, 0.92)';
            ctx.fillRect(R.W / 2 - 122, R.H - 26, 244, 20);
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(R.W / 2 - 122, R.H - 26, 244, 20);
            ctx.fillStyle = '#38BDF8';
            ctx.font = 'bold 8.8px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🛡️ PROTETOR DE ARO! SWIPE ⬅/➡: DOUBLE-CLUTCH!', R.W / 2, R.H - 16);
          }
          ctx.restore();
        }

        afterimages.forEach(function (a) {
          ctx.save();
          ctx.globalAlpha = R.clamp(a.life * 0.36, 0, 0.36);
          ctx.fillStyle = a.color || '#FACC15';
          ctx.beginPath();
          ctx.arc(a.x, R.projectY(a.y, a.z), 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });

        shockwaves.forEach(function (sw) {
          var prog = 1 - sw.life;
          ctx.save();
          ctx.strokeStyle = sw.color === '#EF4444'
            ? ('rgba(239, 68, 68, ' + R.clamp(sw.life, 0, 1).toFixed(2) + ')')
            : (sw.color === '#38BDF8'
              ? ('rgba(56, 189, 248, ' + R.clamp(sw.life, 0, 1).toFixed(2) + ')')
              : ('rgba(250, 204, 21, ' + R.clamp(sw.life, 0, 1).toFixed(2) + ')'));
          ctx.lineWidth = 3.8 * sw.life;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, 12 + prog * 54, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });

        impactLines.forEach(function (ln) {
          ctx.save();
          ctx.globalAlpha = R.clamp(ln.life, 0, 1);
          ctx.strokeStyle = ln.color;
          ctx.lineWidth = 2.4 * ln.life;
          var r0 = ln.inner + (1 - ln.life) * 8;
          var r1 = ln.outer + (1 - ln.life) * 16;
          ctx.beginPath();
          ctx.moveTo(ln.x + Math.cos(ln.ang) * r0, ln.y + Math.sin(ln.ang) * r0);
          ctx.lineTo(ln.x + Math.cos(ln.ang) * r1, ln.y + Math.sin(ln.ang) * r1);
          ctx.stroke();
          ctx.restore();
        });
      },

      destroy: detachInputs
    };
  }

  NSB.match.dunkHelper = {
    REQ_SPEED: DUNK_REQ_SPEED,
    REQ_FINISH: DUNK_REQ_FINISH,
    POSTER_REQ_SPEED: POSTER_REQ_SPEED,
    POSTER_REQ_DRIB: POSTER_REQ_DRIB,
    POSTER_REQ_SHOOT2: POSTER_REQ_SHOOT2,
    RIM_PROTECTOR_MIN_OVR: RIM_PROTECTOR_MIN_OVR,
    TAKEOFF_RADIUS: DUNK_TAKEOFF_RADIUS,
    POSTER_TAKEOFF_RADIUS: POSTER_TAKEOFF_RADIUS,
    getUnlockStatus: getUnlockStatus,
    isUnlocked: isUnlocked,
    isPosterUnlocked: isPosterUnlocked,
    getOpportunity: getOpportunity,
    canTriggerNow: canTriggerNow,
    drawDunkCue: drawDunkCue,
    createDunkSequence: createDunkSequence
  };
})(window.NSB);
