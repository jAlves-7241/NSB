(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  // Clean shared adapter around NSB.match.looseBall (missed shots, blocks, fumbles, deflections).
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
        ballObj.x += ballObj.vx * dt;
        ballObj.y += ballObj.vy * dt;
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
          ballObj.vx *= 0.88;
          ballObj.vy *= 0.88;
        }
        ballObj.spin += dt * 10;
        var lbOob = R.getOutOfBounds ? R.getOutOfBounds(ballObj) : null;
        if (lbOob && pending) {
          var pfOob = pending;
          scramble = null;
          actors = [];
          pending = null;
          elapsed = 0;
          recoverElapsed = 0;
          if (!env.isFinished()) {
            env.finish(pfOob.result, 'BOLA FORA!', '#DF2935');
          }
          return false;
        }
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
    var cl = sp.customLayout || env.customLayout || null;
    function allowAct(k) { return !env.isActionAllowed || env.isActionAllowed(k); }
    var variant = sp.fbVariant || (sp.hasTrailer ? '2v1' : (env.fromSteal ? '1v0' : '2v1'));
    var side = Math.random() < 0.5 ? -1 : 1;
    var defSpdMult = sp.chaserSpeedMult || 1.0;
    // Normalized skill & defender quality factors (0..1) + elite ceiling ramp
    var dribQ = R.clamp((dribSkill - 20) / 79, 0, 1);
    var spdQ = R.clamp((speedSkill - 20) / 79, 0, 1);
    var defQ = R.clamp((env.oppRating - 50) / 38, 0, 1);
    var eliteDef = Math.pow(defQ, 1.55);
    var euroEnabled = allowAct('crossover') && (variant === '1v1_euro' || variant === 'chase_finish');
    var loose = createLooseBallController(env, R);
    function shake(mag, dur) { if (typeof env.triggerShake === 'function') env.triggerShake(mag, dur); }
    function squeak() { if (audio && typeof audio.squeak === 'function') audio.squeak(); }

    var runnerStartY = variant === '3v2' ? 308
      : (variant === 'chase_finish' ? 316
        : (variant === '1v1_euro' ? 294
          : (variant === '1v0' ? 308 : 310)));
    var runner = {
      x: variant === '3v2' ? 170 : R.HOOP_X + side * (variant === '1v1_euro' ? 12 : (variant === 'chase_finish' ? 16 : 38)),
      y: runnerStartY,
      vx: 0,
      vy: 0,
      dribblePhase: 0,
      jumpZ: 0,
      euroUsed: false,
      euroTimer: 0,
      euroDir: 0,
      euroOutcome: null, // 'perfect' | 'early' | null
      label: 'TU',
      isDefender: false
    };

    var teammates = [];
    var slasherTm = null;
    var shooterTm = null;
    var trailer = null;

    if (variant === '2v1') {
      trailer = {
        label: '★',
        role: 'wing',
        x: R.HOOP_X - side * 86,
        y: 288,
        vx: side * 14,
        vy: -56,
        alley: true,
        jumpZ: 0,
        isDefender: false
      };
      teammates.push(trailer);
    } else if (variant === '3v2') {
      slasherTm = {
        label: '★',
        role: 'slasher',
        x: R.clamp(170 + side * 94, 46, R.W - 46),
        y: 286,
        vx: side * 10,
        vy: -62,
        targetX: R.clamp(R.HOOP_X + side * 36, 48, R.W - 48),
        targetY: R.HOOP_Y + 48,
        alley: true,
        jumpZ: 0,
        isDefender: false
      };
      shooterTm = {
        label: '3PT',
        role: 'shooter',
        x: R.clamp(170 - side * 94, 46, R.W - 46),
        y: 286,
        vx: -side * 10,
        vy: -36,
        targetX: R.clamp(R.HOOP_X - side * 102, 42, R.W - 42),
        targetY: 158,
        alley: false,
        jumpZ: 0,
        isDefender: false
      };
      trailer = slasherTm;
      teammates.push(slasherTm, shooterTm);
    } else if (variant === 'chase_finish') {
      trailer = {
        label: '3PT',
        role: 'shooter',
        x: R.clamp(R.HOOP_X - side * 86, 46, R.W - 46),
        y: 304,
        vx: -side * 8,
        vy: -56,
        targetX: R.clamp(R.HOOP_X - side * 104, 42, R.W - 42),
        targetY: 156,
        alley: false,
        jumpZ: 0,
        isDefender: false
      };
      teammates.push(trailer);
    }

    // 1v0 has a distant trailing chaser (~5.5-6.5m behind); chase_finish has a fast trailing chaser.
    var chaser = (variant === '1v0') ? {
      x: R.HOOP_X - side * 44,
      y: 378, // visibly sprinting from deep backcourt runway inside 436px canvas!
      jumpZ: 0,
      label: 'DEF',
      isDefender: true
    } : (variant === 'chase_finish' ? {
      x: R.clamp(runner.x - side * 12, 42, R.W - 42),
      y: 342,
      jumpZ: 0,
      label: 'DEF',
      isDefender: true
    } : null);

    // Late-commit distance & charge radius scale strictly with defender quality + elite ceiling!
    var euroCommitDist = R.clamp((65 - defQ * 14 - eliteDef * 10) / Math.sqrt(defSpdMult), 38, 68);
    var euroChargeDist = 20 + defQ * 5.5 + eliteDef * 3.0;

    var frontDef = (variant === '2v1' || euroEnabled || variant === '3v2') ? {
      x: variant === '3v2' ? R.HOOP_X : R.HOOP_X + (variant === '1v1_euro' ? side * 6 : (variant === 'chase_finish' ? -side * 6 : 0)),
      y: variant === 'chase_finish' ? 148 : (variant === '3v2' ? 164 : 158),
      jumpZ: 0,
      committed: null, // 'ball' | 'pass' (2v1) / 'ball' | 'paint' (3v2)
      commitDecision: variant === '3v2'
        ? (Math.random() < 0.56 ? 'ball' : 'paint')
        : (Math.random() < 0.56 ? 'ball' : 'pass'),
      // For euro variants: starts NEUTRAL, commits LATE to one side!
      stance: 'neutral', // 'neutral' | 'committed' | 'recovering' | 'wrong_footed'
      commitSide: (Math.random() < 0.5 ? -1 : 1),
      commitAnchorX: R.HOOP_X,
      commitAnchorY: 148,
      commitTimer: 0,
      recoverDelay: 0,
      recoverSpd: (54 + defQ * 88) * defSpdMult,
      stumbleTimer: 0,
      beaten: false,
      label: 'DEF',
      isDefender: true
    } : null;

    var backDef = (variant === '3v2') ? {
      x: R.clamp(R.HOOP_X - side * 26, 40, R.W - 40),
      y: R.HOOP_Y + 48,
      targetX: R.clamp(R.HOOP_X - side * 12, 52, R.W - 52),
      targetY: R.HOOP_Y + 46,
      assigned: null,
      jumpZ: 0,
      label: 'DEF',
      isDefender: true
    } : null;

    var d2 = (variant === 'chase_finish' && trailer) ? {
      x: R.clamp(trailer.x + side * 12, 40, R.W - 40),
      y: 334,
      jumpZ: 0,
      label: 'D2',
      isDefender: true
    } : null;

    if (cl && cl.player && typeof cl.player.x === 'number' && typeof cl.player.y === 'number') {
      runner.x = R.clamp(cl.player.x, 26, R.W - 26);
      runner.y = R.clamp(cl.player.y, R.HOOP_Y + 26, R.COURT_BOTTOM - 22);
    }
    if (cl && (Array.isArray(cl.offense) || Array.isArray(cl.defense))) {
      teammates = [];
      slasherTm = null;
      shooterTm = null;
      trailer = null;
      (cl.offense || []).forEach(function (o, idx) {
        var ox = R.clamp(o.x, 26, R.W - 26);
        var oy = R.clamp(o.y, R.HOOP_Y + 24, R.COURT_BOTTOM - 22);
        var tm = {
          label: o.label || (o.alley ? '★' : ('C' + (idx + 1))),
          role: o.alley ? 'slasher' : 'shooter',
          x: ox, y: oy, vx: 0, vy: -48, alley: Boolean(o.alley), jumpZ: 0, isDefender: false
        };
        if (R.attachScript) R.attachScript(tm, o);
        teammates.push(tm);
        if (!trailer) trailer = tm;
      });
      frontDef = null;
      backDef = null;
      chaser = null;
      d2 = null;
      (cl.defense || []).forEach(function (d, idx) {
        var dx = R.clamp(d.x, 26, R.W - 26);
        var dy = R.clamp(d.y, R.HOOP_Y + 24, R.COURT_BOTTOM - 22);
        if (d.role === 'chaser' && !chaser) {
          chaser = { x: dx, y: dy, jumpZ: 0, label: d.label || 'DEF', isDefender: true };
          if (R.attachScript) R.attachScript(chaser, d);
        } else if (!frontDef && (d.role === 'onball' || idx === 0)) {
          frontDef = {
            x: dx, y: dy, jumpZ: 0, committed: null, commitDecision: 'ball',
            stance: 'neutral', commitSide: 1, commitAnchorX: dx, commitAnchorY: dy,
            commitTimer: 0, recoverDelay: 0, recoverSpd: 92, stumbleTimer: 0,
            beaten: false, label: d.label || 'DEF', isDefender: true
          };
          if (R.attachScript) R.attachScript(frontDef, d);
        } else if (!backDef) {
          backDef = { x: dx, y: dy, targetX: dx, targetY: dy, assigned: null, jumpZ: 0, label: d.label || 'D2', isDefender: true };
          if (R.attachScript) R.attachScript(backDef, d);
        } else if (!d2) {
          d2 = { x: dx, y: dy, jumpZ: 0, label: d.label || 'D3', isDefender: true };
          if (R.attachScript) R.attachScript(d2, d);
        }
      });
    }

    function getDefenders() {
      var arr = [];
      if (frontDef) arr.push(frontDef);
      if (backDef) arr.push(backDef);
      if (chaser) arr.push(chaser);
      if (d2) arr.push(d2);
      return arr;
    }

    function getFbScriptEvents() {
      return {
        aiming: Boolean(drag.active && drag.mode === 'shoot' && drag.movedDist >= 6),
        released: Boolean(ball.flying),
        dribbled: Boolean(runner.euroUsed),
        driving: true,
        player: runner
      };
    }

    function updateTeammates(dt) {
      var fbEvs = getFbScriptEvents();
      for (var i = 0; i < teammates.length; i++) {
        var tm = teammates[i];
        if (!tm) continue;
        if (tm._script && R.stepScriptedActor && R.stepScriptedActor(tm, dt, { minY: R.HOOP_Y + 24, maxY: R.COURT_BOTTOM - 22, events: fbEvs })) {
          continue;
        }
        if (tm.role === 'wing') {
          tm.x = R.clamp(tm.x + tm.vx * dt, 40, R.W - 40);
          tm.y = R.clamp(tm.y + tm.vy * dt, R.HOOP_Y + 26, R.H - 36);
        } else if (typeof tm.targetX === 'number' && typeof tm.targetY === 'number') {
          var dx = tm.targetX - tm.x;
          var dy = tm.targetY - tm.y;
          var d = Math.hypot(dx, dy);
          if (d > 1.5) {
            var sp = (tm.role === 'slasher' ? 66 : 58) * (env.energyFactor || 1.0);
            tm.x = R.clamp(tm.x + (dx / d) * Math.min(d, sp * dt), 36, R.W - 36);
            tm.y = R.clamp(tm.y + (dy / d) * Math.min(d, sp * dt), R.HOOP_Y + 28, R.H - 36);
          } else {
            tm.vx = 0;
            tm.vy = 0;
          }
        }
      }
      if (d2 && trailer) {
        var gx = R.clamp(trailer.x + side * 18, 34, R.W - 34);
        var gy = R.clamp(trailer.y + 26, R.HOOP_Y + 32, R.H - 34);
        var gdx = gx - d2.x;
        var gdy = gy - d2.y;
        var gd = Math.hypot(gdx, gdy);
        if (gd > 1.5) {
          var gsp = (62 + defQ * 22) * defSpdMult;
          d2.x = R.clamp(d2.x + (gdx / gd) * Math.min(gd, gsp * dt), 32, R.W - 32);
          d2.y = R.clamp(d2.y + (gdy / gd) * Math.min(gd, gsp * dt), R.HOOP_Y + 30, R.H - 36);
        }
      }
    }

    var fbScheme = sp.defenseScheme || (cl && cl.defenseScheme) || null;
    var fbDefAI = (NSB.match.defenseAI && typeof NSB.match.defenseAI.createTeamDefense === 'function')
      ? NSB.match.defenseAI.createTeamDefense({
        R: R,
        scheme: fbScheme || 'man_to_man',
        screenCoverage: sp.screenCoverage || (cl && cl.screenCoverage) || 'auto',
        helpPolicy: sp.helpPolicy || (cl && cl.helpPolicy) || 'auto',
        oppRating: env.oppRating,
        defSpeedMult: defSpdMult,
        helpSpeedMult: defSpdMult,
        playerSkills: env.skills,
        hotHand: Boolean(env.hotHand),
        mode: 'fastbreak'
      })
      : null;

    function enforceFastbreakSpacing(pinRunner) {
      if (!R.resolvePlayerSpacing) return;
      var actors = [{ ref: runner, r: 12, pinned: Boolean(pinRunner) }];
      for (var ti = 0; ti < teammates.length; ti++) {
        actors.push({ ref: teammates[ti], r: 11.5, pinned: false });
      }
      var defs = getDefenders();
      for (var di = 0; di < defs.length; di++) {
        actors.push({ ref: defs[di], r: 11, pinned: false });
      }
      R.resolvePlayerSpacing(actors, {
        passes: 3,
        pad: 3.0,
        minDist: 25.5,
        minX: 24,
        maxX: R.W - 24,
        minY: R.BASELINE_Y + 18,
        maxY: R.COURT_BOTTOM - 16
      });
    }

    var introTimer = 0.36;
    var commitSlowMoTimer = 0;
    var rimStallTimer = 0;
    var frontGatherTimer = 0;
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
      shotIs3: false, targetTm: null
    };
    var assistSeq = null;
    var dunkSeq = null;
    var bounceRings = [];
    var netRipple = 0;
    var backboardFlash = 0;
    var shotTrail = [];
    var flameAccum = 0;
    var clockMs = 0;

    function beginLoose(kind, pos, result, banner, color) {
      ball.flying = false;
      shotTrail.length = 0;
      return loose.start(kind, pos, [runner].concat(teammates, getDefenders()), result, banner, color);
    }

    function getDunkOpp() {
      if (!allowAct('dunk') || ball.flying || assistSeq || dunkSeq || loose.active() || env.isFinished() || !DH) return null;
      return DH.getOpportunity(runner, getDefenders(), env.skills);
    }

    function isDunkReadyNow() {
      return Boolean(getDunkOpp());
    }

    function launchOneTapDunk() {
      var opp = getDunkOpp();
      if (!opp) return false;
      drag.active = false;
      drag.mode = 'undecided';
      shotTrail.length = 0;
      if (env.markBallReleased) env.markBallReleased();
      var dunkBanner = opp.mode === 'poster' ? null : (runner.euroOutcome === 'perfect' ? 'EURO-STEP SLAM!! 🔥' : null);
      if (runner.euroOutcome !== 'perfect' && variant === '3v2') dunkBanner = '3v2 SLAM!! 🔥';
      if (runner.euroOutcome !== 'perfect' && variant === 'chase_finish') dunkBanner = 'SLAM SOB PERSEGUIÇÃO!! 🔥';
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
        banner: dunkBanner,
        commentary: runner.euroOutcome === 'perfect'
          ? 'EURO-STEP + AFUNDANÇO MONSTRUOSO!! Limpaste o defesa e esmagaste o aro! (+2 PTS)'
          : 'AFUNDANÇO EM CONTRA-ATAQUE!! Explodiste para o aro sem oposição! (+2 PTS)',
        triggerShake: env.triggerShake,
        markBallReleased: env.markBallReleased,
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
      if (!allowAct('crossover') || !euroEnabled || runner.euroUsed || ball.flying || assistSeq || dunkSeq || loose.active() || env.isFinished() || !frontDef) return;
      var dir = swipeDir >= 0 ? 1 : -1;
      drag.active = false;
      drag.mode = 'undecided';
      runner.euroUsed = true;
      runner.euroDir = dir;
      squeak();

      var distNow = R.dist(frontDef.x, frontDef.y, runner.x, runner.y);

      // 1. WRONG SIDE: Swiped straight into the side the defender just sealed! -> OFFENSIVE FOUL!
      if (frontDef.stance === 'committed' && dir === frontDef.commitSide) {
        foulFlash = 0.5;
        shake(4.5, 0.20);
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
        shake(4.5, 0.20);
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
          beginLoose('charge_fumble', {
            x: runner.x, y: runner.y, z: 14,
            vx: (runner.x - frontDef.x) * 0.7, vy: 20, vz: 30
          }, {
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
      var tgtY = R.clamp(runner.y - (42 + spdQ * 10), R.HOOP_Y + 32, R.COURT_BOTTOM - 40);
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
        if (audio && audio.bounce) audio.bounce();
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
      if (audio && audio.bounce) audio.bounce();
      R.spawnBurst(env.particles, runner.x, runner.y, '#F59E0B', 10);
    }

    function onKeyDown(e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq || loose.active()) return;
      if (e.code === 'Space' && isDunkReadyNow()) {
        e.preventDefault();
        launchOneTapDunk();
        return;
      }
      if (!euroEnabled || runner.euroUsed) return;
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
    var fbLastTargetTm = null;

    function computeFinishLaunch(dx, dy) {
      var pullX = -dx;
      var pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 135);
      if (pullLen < (PH ? PH.CANCEL_PULL_RADIUS : 18)) return null;
      var dirX = pullX / pullLen;
      var dirY = pullY / pullLen;
      var spin = env.getSpin();

      if (allowAct('pass') && teammates.length && PH) {
        var defsForPass = getDefenders();
        var pickedTm = PH.classifyShotOrPass(runner, dirX, dirY, teammates, fbLastIntent, fbLastTargetTm);
        if (pickedTm || !allowAct('shoot')) {
          var pL = PH.computeAutoPassLaunch(runner, dx, dy, teammates, defsForPass, 135, pickedTm, fbLastTargetTm);
          if (pL) {
            fbLastIntent = 'pass';
            fbLastTargetTm = pickedTm || pL.targetTm || null;
            return {
              intent: 'pass',
              targetTm: fbLastTargetTm,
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

      if (!allowAct('shoot')) return null;

      fbLastIntent = 'shoot';
      fbLastTargetTm = null;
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

    var activePointerId = null;
    function onPointerDown(e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq || loose.active()) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      var pt = R.getCanvasPos(canvas, e);

      activePointerId = e.pointerId;
      drag.active = true;
      drag.sx = pt.x; drag.sy = pt.y;
      drag.cx = pt.x; drag.cy = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      drag.mode = (euroEnabled && !runner.euroUsed) ? 'undecided' : 'shoot';
      fbLastIntent = null;
      fbLastTargetTm = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
    canvas.addEventListener('pointerdown', onPointerDown);
    function onPointerMove(e) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (!drag.active || ball.flying || assistSeq || dunkSeq || loose.active() || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
      drag.cx = pt.x; drag.cy = pt.y;

      if (euroEnabled && !runner.euroUsed && drag.mode === 'undecided') {
        var dx = drag.cx - drag.sx;
        var dy = drag.cy - drag.sy;
        var dLen = Math.hypot(dx, dy);
        if (dLen >= 16) {
          // Horizontal swipe -> instant Euro-Step in chosen direction!
          if (Math.abs(dx) > Math.abs(dy) * 1.15 && dy < 24) {
            if (Math.abs(dx) >= 24) {
              activePointerId = null;
              triggerEuroStep(dx > 0 ? 1 : -1);
            }
          } else if (dy >= 14) {
            // Pulling downward/back (slingshot) -> Pull-Up Jumper!
            drag.mode = 'shoot';
          }
        }
      }
    }
    canvas.addEventListener('pointermove', onPointerMove);
    function releaseFinish(e) {
      if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      if (!drag.active || ball.flying || assistSeq || dunkSeq || loose.active() || env.isFinished()) return;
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
      if (euroEnabled && !runner.euroUsed && mode === 'undecided') {
        if (Math.abs(dx) >= 14 && Math.abs(dx) > Math.abs(dy) * 1.05 && dy < 24) {
          triggerEuroStep(dx > 0 ? 1 : -1);
          return;
        }
      }

      var launch = computeFinishLaunch(dx, dy);
      if (!launch) { fbLastIntent = null; return; }

      ball.flying = true;
      ball.intent = launch.intent || 'shoot';
      ball.targetTm = launch.targetTm || null;
      ball.styleId = launch.styleId || 'shoot';
      ball.gravityMult = launch.gravityMult || 1.0;
      ball.canBounce = Boolean(launch.canBounce);
      ball.hasBounced = false;
      ball.peakZ = 18;
      ball.shotIs3 = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) >= 142;
      ball.x = runner.x;
      ball.y = runner.y;
      ball.z = 18;
      ball.vx = launch.vx;
      ball.vy = launch.vy;
      ball.vz = launch.vz;
      ball.flightTime = 0;
      ball.scored = false;
      ball.banked = false;
      ball.rimHits = 0;
      ball.floorBounces = 0;
      shotTrail.length = 0;
      flameAccum = 0;
      runner.jumpZ = ball.intent === 'pass' ? 6 : 18;
      if (frontDef && !frontDef.beaten && R.dist(frontDef.x, frontDef.y, runner.x, runner.y) < 58) {
        frontDef.jumpZ = 22;
      }
      if (chaser && R.dist(chaser.x, chaser.y, runner.x, runner.y) < 55) {
        chaser.jumpZ = 20;
      }
      if (ball.intent !== 'pass') {
        if (env.markBallReleased) env.markBallReleased();
      } else if (env.markPassReleased) {
        env.markPassReleased();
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
        if (loose.update(dt)) return;
        if (env.isFinished()) return;
        if (runner.jumpZ > 0 && !dunkSeq) runner.jumpZ = Math.max(0, runner.jumpZ - dt * 34);
        if (chaser && chaser.jumpZ > 0 && !dunkSeq) chaser.jumpZ = Math.max(0, chaser.jumpZ - dt * 34);
        if (frontDef && frontDef.jumpZ > 0 && !dunkSeq) frontDef.jumpZ = Math.max(0, frontDef.jumpZ - dt * 34);
        if (backDef && backDef.jumpZ > 0 && !dunkSeq) backDef.jumpZ = Math.max(0, backDef.jumpZ - dt * 34);
        if (d2 && d2.jumpZ > 0 && !dunkSeq) d2.jumpZ = Math.max(0, d2.jumpZ - dt * 34);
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
          var nearRimGather = dunkReady || (euroEnabled && runner.euroUsed && runner.y < R.HOOP_Y + 58);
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
            } else if (euroEnabled) {
              if (runner.euroUsed) {
                env.setPadCue('contest', '↓ ARRASTA PARA FINALIZAR NO ARO!');
              } else if (frontDef && frontDef.stance === 'committed') {
                var openTxt = frontDef.commitSide > 0 ? '⬅ SWIPE ESQUERDA AGORA!' : '➡ SWIPE DIREITA AGORA!';
                env.setPadCue('steal', openTxt);
              } else {
                env.setPadCue('idle', variant === 'chase_finish'
                  ? '⬅➡ EURO-STEP · ↓ PULL-UP / PASSA 3PT'
                  : '⬅➡ SWIPE: EURO-STEP · ↓ ARRASTA: PULL-UP');
              }
            } else if (variant === '3v2') {
              if (frontDef && frontDef.committed === 'ball') {
                env.setPadCue('steal', '🎯 3PT LIVRE! ↓ ARRASTA: KICKOUT');
              } else if (frontDef && frontDef.committed === 'paint') {
                env.setPadCue('steal', '★ LIVRE! ↓ ARRASTA: LOB / BANDEJA');
              } else {
                env.setPadCue('idle', '↓ ARRASTA: PASSAR ★ OU 3PT · CORRE P/ FINALIZAR');
              }
            } else {
              env.setPadCue('idle', variant === '2v1' ? '↓ ARRASTA: PASSAR ★ OU FINALIZAR' : '↓ ARRASTA PARA FINALIZAR');
            }
          }

          updateTeammates(effDt);

          runner.dribblePhase += effDt * 14;

          var distToRimNow = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y + 10);
          var stallingAtRim = (distToRimNow <= 32 || runner.y <= R.HOOP_Y + 26);

          if (runner.euroTimer > 0) {
            // Active Euro-Step sidestep burst (steer smoothly around frontDef so sprites never clip!)
            var euroStepDt = aimingShot ? dt * 0.35 : dt;
            runner.euroTimer -= euroStepDt;
            var eVx = runner.vx;
            var eVy = runner.vy;
            if (frontDef && runner.euroOutcome === 'perfect') {
              var ed = R.dist(runner.x, runner.y, frontDef.x, frontDef.y);
              if (ed < 36 && ed > 0.1) {
                var pushAway = (1 - ed / 36) * 110;
                eVx += ((runner.x - frontDef.x) / ed) * pushAway;
                eVy += ((runner.y - frontDef.y) / ed) * pushAway;
              }
            }
            runner.x = R.clamp(runner.x + eVx * euroStepDt, 30, R.W - 30);
            runner.y = R.clamp(runner.y + eVy * euroStepDt, R.HOOP_Y + 22, R.COURT_BOTTOM - 20);
          } else {
            var toHoopX = R.HOOP_X - runner.x;
            var toHoopY = (R.HOOP_Y + 12) - runner.y;
            var dH = Math.hypot(toHoopX, toHoopY);
            var baseRunSpd = (44 + spdQ * 34 + dribQ * 8) * env.energyFactor;
            // Smoothly decelerate under the rim OR into a clean jump-stop gather before an unbeaten front defender!
            var rimBrake = dH <= 22 ? 0.0 : (dH <= 42 ? ((dH - 22) / 20) * 0.65 : 1.0);
            var frontBrake = 1.0;
            if (frontDef && !frontDef.beaten && (!euroEnabled || frontDef.stance !== 'wrong_footed')) {
              var fBlocking = (frontDef.y < runner.y + 4) && Math.abs(frontDef.x - runner.x) < 30;
              var dFNow = R.dist(frontDef.x, frontDef.y, runner.x, runner.y);
              if (fBlocking && dFNow < 44) {
                frontBrake = dFNow <= 27 ? 0.0 : R.clamp((dFNow - 27) / 17, 0.12, 1.0);
              }
            }
            var runSpd = baseRunSpd * Math.min(rimBrake, frontBrake);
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

          // 1v0 Chaser (or chase_finish trailing chaser): trailing pressure — swats if you stall at the rim!
          if (chaser) {
            var isChaseFinish = (variant === 'chase_finish');
            var chaseTargetX = runner.x;
            var chaseTargetY = runner.y;
            if (isChaseFinish && !stallingAtRim) {
              var behindX = runner.x - R.HOOP_X;
              var behindY = runner.y - R.HOOP_Y;
              var behindLen = Math.max(1, Math.hypot(behindX, behindY));
              chaseTargetX = runner.x + (behindX / behindLen) * 30;
              chaseTargetY = runner.y + (behindY / behindLen) * 30;
            }
            var cAng = Math.atan2(chaseTargetY - chaser.y, chaseTargetX - chaser.x);
            var stallChaseBoost = stallingAtRim ? (isChaseFinish ? 2.20 : 1.85) : 1.0;
            var cBaseSpd = isChaseFinish
              ? (92 + (env.oppRating - 50) * 0.85)
              : (72 + (env.oppRating - 50) * 0.72);
            var cSpd = cBaseSpd * (introTimer > 0 ? 0.4 : 1.0) * defSpdMult * stallChaseBoost;
            var chaserDt = stallingAtRim ? (dt * (aimingShot ? 0.55 : 1.0)) : effDt;
            var cStep = cSpd * chaserDt;
            var cMoveDist = R.dist(chaser.x, chaser.y, chaseTargetX, chaseTargetY);
            if (cMoveDist > 1.5) {
              var cStepClamped = Math.min(cMoveDist, cStep);
              chaser.x = R.clamp(chaser.x + Math.cos(cAng) * cStepClamped, 26, R.W - 26);
              chaser.y = R.clamp(chaser.y + Math.sin(cAng) * cStepClamped, R.HOOP_Y + 18, R.H - 22);
            }

            var cDist = R.dist(chaser.x, chaser.y, runner.x, runner.y);
            var chaserSwat = isChaseFinish
              ? (stallingAtRim && rimStallTimer > 0.20 && cDist < 26)
              : (cDist < (stallingAtRim ? 22 : 17));
            if (chaserSwat) {
              chaser.jumpZ = 26;
              R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 18);
              if (audio) audio.block();
              shake(3.6, 0.16);
              var chaserResult = {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.45,
                commentary: isChaseFinish
                  ? 'CHASE-DOWN BLOCK!! Hesitaste no aro e o perseguidor saltou para o ABAFÃO!'
                  : (stallingAtRim
                    ? 'Abrandaste debaixo do cesto e o defesa recuperou a tempo para o ABAFÃO!'
                    : 'Demoraste demasiado no 1v0! O defesa conseguiu recuperar!')
              };
              beginLoose('block', {
                x: runner.x, y: runner.y, z: 18,
                vx: (runner.x - chaser.x) * 0.8, vy: -20, vz: 34
              }, chaserResult, (stallingAtRim || isChaseFinish) ? 'ABAFÃO!' : 'APANHADO!', '#DF2935');
              return;
            }
          }

          // 2v1 / 1v1_euro Front Defender (or scripted Play Studio route / post-script AI handoff!)
          var useFbUnifiedAI = Boolean(fbDefAI && (fbScheme || (frontDef && frontDef._script && frontDef._script.handedOff)));
          if (useFbUnifiedAI && (frontDef || backDef || d2)) {
            var fbDefRoster = [];
            if (frontDef) fbDefRoster.push({ id: 'fb_front', ref: frontDef, role: 'onball', r: 11 });
            if (backDef) fbDefRoster.push({ id: 'fb_back', ref: backDef, role: 'help', r: 11 });
            if (d2) fbDefRoster.push({ id: 'fb_d2', ref: d2, role: 'roam', r: 10.5 });
            var fbOffRoster = [{ id: 'fb_runner', ref: runner, role: 'ballhandler', isBallHandler: true, r: 12 }];
            for (var fbi = 0; fbi < teammates.length; fbi++) {
              fbOffRoster.push({ id: 'fb_tm_' + fbi, ref: teammates[fbi], role: teammates[fbi].role || 'cutter', isBallHandler: false, r: 11.5 });
            }
            fbDefAI.update(effDt, {
              defenders: fbDefRoster,
              offense: fbOffRoster,
              ball: ball,
              isDriving: true,
              isAiming: Boolean(drag.active && drag.movedDist >= 8),
              scriptEvents: getFbScriptEvents(),
              minX: 24,
              maxX: R.W - 24,
              minY: R.HOOP_Y + 24,
              maxY: R.COURT_BOTTOM - 22
            });
          } else if (frontDef) {
            var fbDefEvs = getFbScriptEvents();
            if (frontDef._script && R.stepScriptedActor && R.stepScriptedActor(frontDef, effDt, { minY: R.HOOP_Y + 24, maxY: R.COURT_BOTTOM - 22, events: fbDefEvs })) {
              if (backDef && backDef._script) R.stepScriptedActor(backDef, effDt, { minY: R.HOOP_Y + 24, maxY: R.COURT_BOTTOM - 22, events: fbDefEvs });
              if (d2 && d2._script) R.stepScriptedActor(d2, effDt, { minY: R.HOOP_Y + 24, maxY: R.COURT_BOTTOM - 22, events: fbDefEvs });
            } else {
            var defSpd = (56 + (env.oppRating - 50) * 0.75) * defSpdMult;
            if (variant === '2v1' && trailer) {
              if (!frontDef.committed && runner.y < 214) {
                frontDef.committed = frontDef.commitDecision;
              }
              var tgtX, tgtY;
              if (frontDef.committed === 'ball') {
                // Commits to ball-handler at a clean defensive cushion -> trailer is WIDE OPEN!
                tgtX = runner.x * 0.85 + R.HOOP_X * 0.15;
                tgtY = R.clamp(runner.y - 30, R.HOOP_Y + 24, 186);
              } else if (frontDef.committed === 'pass') {
                // Shades on the hoop/ball side of trailer at ~32px cushion (never overlapping ★!)
                var thX = R.HOOP_X - trailer.x;
                var thY = (R.HOOP_Y + 12) - trailer.y;
                var thL = Math.max(1, Math.hypot(thX, thY));
                tgtX = R.clamp(trailer.x + (thX / thL) * 32, 34, R.W - 34);
                tgtY = R.clamp(trailer.y + (thY / thL) * 32, R.HOOP_Y + 24, 184);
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
            } else if (variant === '3v2') {
              var slasherRef = null;
              var shooterRef = null;
              for (var tmi = 0; tmi < teammates.length; tmi++) {
                if (teammates[tmi].role === 'slasher') slasherRef = teammates[tmi];
                if (teammates[tmi].role === 'shooter') shooterRef = teammates[tmi];
              }
              // As you cross the 3PT line, one defender commits and the other rotates!
              if (!frontDef.committed && (R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) <= 148 || runner.y <= 226)) {
                frontDef.committed = frontDef.commitDecision || 'ball';
                if (backDef) backDef.assigned = frontDef.committed === 'ball' ? 'slasher' : 'shooter';
                commitSlowMoTimer = R.clamp(0.42 - defQ * 0.08 - eliteDef * 0.10, 0.20, 0.44);
                if (audio) audio.click();
              }
              var f3TgtX, f3TgtY;
              if (frontDef.committed === 'ball') {
                f3TgtX = runner.x * 0.82 + R.HOOP_X * 0.18;
                f3TgtY = R.clamp(runner.y - 28, R.HOOP_Y + 26, 186);
              } else if (frontDef.committed === 'paint') {
                // Drops to the weakside paint leaving the center lane & slasher cut open.
                f3TgtX = R.clamp(R.HOOP_X - side * 34, 46, R.W - 46);
                f3TgtY = R.clamp(R.HOOP_Y + 46, R.HOOP_Y + 34, 142);
              } else {
                f3TgtX = (runner.x + (slasherRef ? slasherRef.x : R.HOOP_X)) * 0.5;
                f3TgtY = R.clamp(runner.y - 74, R.HOOP_Y + 50, 176);
              }
              var f3Dx = f3TgtX - frontDef.x;
              var f3Dy = f3TgtY - frontDef.y;
              var f3D = Math.hypot(f3Dx, f3Dy);
              if (f3D > 1.5) {
                var f3Spd = (58 + defQ * 30) * defSpdMult;
                frontDef.x += (f3Dx / f3D) * Math.min(f3D, f3Spd * effDt);
                frontDef.y += (f3Dy / f3D) * Math.min(f3D, f3Spd * effDt);
              }
              if (backDef) {
                var bTgtX = R.clamp(R.HOOP_X - side * 12, 52, R.W - 52);
                var bTgtY = R.HOOP_Y + 46;
                if (frontDef.committed === 'ball' && slasherRef) {
                  var sHx = R.HOOP_X - slasherRef.x;
                  var sHy = R.HOOP_Y - slasherRef.y;
                  var sHl = Math.max(1, Math.hypot(sHx, sHy));
                  bTgtX = R.clamp(slasherRef.x + (sHx / sHl) * 32, 34, R.W - 34);
                  bTgtY = R.clamp(slasherRef.y + (sHy / sHl) * 32, R.HOOP_Y + 26, 160);
                } else if (frontDef.committed === 'paint' && shooterRef) {
                  var shHx = R.HOOP_X - shooterRef.x;
                  var shHy = (R.HOOP_Y + 20) - shooterRef.y;
                  var shHl = Math.max(1, Math.hypot(shHx, shHy));
                  bTgtX = R.clamp(shooterRef.x + (shHx / shHl) * 32, 34, R.W - 34);
                  bTgtY = R.clamp(shooterRef.y + (shHy / shHl) * 32, R.HOOP_Y + 30, 196);
                }
                var bDx = bTgtX - backDef.x;
                var bDy = bTgtY - backDef.y;
                var bD = Math.hypot(bDx, bDy);
                if (bD > 1.5) {
                  var bSpd = (62 + defQ * 32) * defSpdMult;
                  backDef.x += (bDx / bD) * Math.min(bD, bSpd * effDt);
                  backDef.y += (bDy / bD) * Math.min(bD, bSpd * effDt);
                }
              }
            } else if (euroEnabled) {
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
                  var rTgtY = R.clamp(runner.y - 28, R.HOOP_Y + 24, 178);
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

            // If stalling under the rim in 2v1/3v2 even when defender shaded pass, defender rotates back to block!
            }
            if ((variant === '2v1' || variant === '3v2') && stallingAtRim && rimStallTimer > 0.25) {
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
              shake(3.6, 0.16);
              beginLoose('block', {
                x: runner.x, y: runner.y, z: 18,
                vx: (runner.x - frontDef.x) * 0.8, vy: -18, vz: 32
              }, {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.44,
                commentary: 'Abrandaste demasiado debaixo do cesto e o defesa recuperou para o ABAFÃO!!'
              }, 'ABAFÃO!', '#DF2935');
              return;
            }

            // Readable gather containment BEFORE body overlap:
            // Instead of crashing head-on through the defender into unpredictable fumbles,
            // runner gathers cleanly at ~27px clearance giving a brief readable beat to pass/shoot/euro!
            var canContain = !frontDef.beaten && (!euroEnabled || frontDef.stance !== 'wrong_footed') && (runner.euroTimer <= 0 || frontDef.stance === 'recovering');
            var dFrontNow = R.dist(frontDef.x, frontDef.y, runner.x, runner.y);
            if (canContain && dFrontNow <= 31) {
              frontGatherTimer += dt * (aimingShot ? 0.45 : 1.0);
              if (feedbackTimer <= 0 && !dunkReady) {
                if (variant === '2v1' || variant === '3v2') {
                  showFeedback('🤝 FECHOU! PASSA OU LANÇA!', '#F59E0B', 0.45);
                } else if (euroEnabled && frontDef.stance === 'committed') {
                  showFeedback('⚡ SWIPE EURO OU PULL-UP!', '#F59E0B', 0.45);
                } else {
                  showFeedback('⚠️ FECHOU! LANÇA AGORA!', '#F59E0B', 0.45);
                }
              }
              var gatherLimit = (euroEnabled && frontDef.stance === 'committed') ? 0.42 : 0.72;
              if (frontGatherTimer >= gatherLimit) {
                R.spawnBurst(env.particles, runner.x, runner.y, '#DF2935', 16);
                if (euroEnabled && frontDef.stance === 'committed' && frontDef.commitTimer >= 0.08) {
                  foulFlash = 0.5;
                  if (audio) audio.whistle();
                  shake(4.0, 0.18);
                  env.finish({
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, turnover: true,
                    committedFoul: true, foulGuaranteed: true, foulType: 'offensive_foul',
                    ratingDelta: -0.55,
                    commentary: 'FALTA ATACANTE (CHARGE)! Demoraste demasiado — o defesa fixou os pés no teu caminho!'
                  }, 'FALTA ATACANTE!', '#DF2935');
                  return;
                }
                frontDef.jumpZ = 22;
                shake(3.4, 0.16);
                if (audio) audio.block();
                var colCommentary = variant === '2v1'
                  ? 'O defesa travou-te no 2v1! Quando ele fecha em ti, passa ao colega ★!'
                  : (variant === '3v2'
                    ? 'O defesa travou-te no 3v2! Lê a rotação e passa ao colega livre!'
                    : (variant === 'chase_finish'
                      ? 'O protetor de aro fechou-te! Faz Euro-Step no timing certo ou sobe o pull-up!'
                      : (frontDef.stance === 'recovering'
                        ? 'Fizeste o Euro-Step cedo demais! O defesa recuperou a posição e fechou-te!'
                        : 'O defesa fechou o corredor! Faz swipe lateral no momento certo ou faz pull-up antes!')));
                beginLoose('block', {
                  x: runner.x, y: runner.y, z: 16,
                  vx: (runner.x - frontDef.x) * 0.7, vy: 18, vz: 30
                }, {
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.44,
                  commentary: colCommentary
                }, frontDef.stance === 'recovering' ? 'RECUPEROU!' : 'TRAVADO!', '#DF2935');
                return;
              }
            } else {
              frontGatherTimer = Math.max(0, frontGatherTimer - dt * 2.0);
            }
          }

          enforceFastbreakSpacing(aimingShot);

          ball.x = runner.x + 10;
          ball.y = runner.y - 3;
          ball.z = Math.abs(Math.sin(runner.dribblePhase)) * 10 + 5;

          // Safety cap if somehow stalled under the rim with no defender close yet (> 1.8s)
          if (rimStallTimer >= 1.8) {
            if (audio) audio.block();
            shake(3.6, 0.16);
            R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 16);
            beginLoose('block', {
              x: runner.x, y: runner.y, z: 16,
              vx: 24, vy: 12, vz: 28
            }, {
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.42,
              commentary: 'Hesitaste demasiado debaixo do cesto e a defesa fechou-te para o abafão!'
            }, 'ABAFÃO!', '#DF2935');
            return;
          }
          return;
        }

        // Ball flight physics (unified outcome-driven!)
        if (!ball.flying) return;
        if (allowAct('pass') && teammates.length && PH && PH.updateTeammatePursuit) {
          PH.updateTeammatePursuit(teammates, ball, dt, {
            allowShoot: allowAct('shoot'),
            minY: R.HOOP_Y + 18,
            maxY: R.COURT_BOTTOM - 20
          });
        }
        if (ball.intent === 'shoot' && !ball.scored) {
          var trailY = R.projectY(ball.y, Math.max(0, ball.z));
          shotTrail.push({ x: ball.x, y: trailY });
          if (shotTrail.length > 16) shotTrail.shift();
          if (env.hotHand && typeof R.spawnFlameParticles === 'function') {
            flameAccum += dt;
            if (flameAccum >= 0.035) {
              flameAccum = 0;
              R.spawnFlameParticles(env.particles, ball.x, trailY, 2);
            }
          }
        }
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

          // Pass to either teammate (2v1 ★, 3v2 ★/3PT or chase_finish 3PT)
          if (teammates.length && ball.intent === 'pass') {
            var passTarget = ball.targetTm || (teammates.length === 1 ? teammates[0] : null);
            updateTeammates(subDt * 0.7);

            if (ball.z <= 0) {
              ball.z = 0;
              var fbPassOob = (!ball.scored && R.getOutOfBounds) ? R.getOutOfBounds(ball) : null;
              if (fbPassOob && !env.isFinished()) {
                ball.flying = false;
                env.finish({
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, turnover: true, shotAttempt: false, shotIs3: false,
                  ratingDelta: -0.42,
                  commentary: 'Passe fora pela ' + fbPassOob.label + ' em transição!'
                }, 'PASSE FORA!', '#DF2935');
                return;
              }
              if (ball.canBounce && !ball.hasBounced) {
                ball.hasBounced = true;
                ball.vz = Math.abs(ball.vz) * 0.85 + 65;
                bounceRings.push({ x: ball.x, y: ball.y, life: 1.0, color: '#38BDF8' });
                if (audio) audio.bounce();
              } else {
                if (ball.vz < -18) {
                  ball.vz = Math.abs(ball.vz) * 0.42;
                  if (audio && audio.bounce) audio.bounce();
                } else {
                  ball.vz = 0;
                }
                ball.vx *= 0.965;
                ball.vy *= 0.965;
              }
            }

            // Any defender can intercept if the pass goes right through them low!
            if (ball.intent === 'pass' && !env.isFinished() && !ball.scored && ball.flightTime > 0.06 && ball.z < 26) {
              var interR = ball.styleId === 'bounce' ? 10.5 : 13.5;
              var passDefs = getDefenders();
              for (var pdi = 0; pdi < passDefs.length; pdi++) {
                var pd = passDefs[pdi];
                if (!pd || pd.beaten) continue;
                if (R.dist(ball.x, ball.y, pd.x, pd.y) < interR) {
                  pd.jumpZ = 18;
                  R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                  if (audio) audio.block();
                  shake(3.6, 0.16);
                  ball.vx = -ball.vx * 0.35 + side * 46;
                  ball.vy = Math.abs(ball.vy) * 0.45 + 26;
                  ball.vz = 34;
                  var intCommentary = variant === '3v2'
                    ? 'O defesa leu a linha de passe no 3v2 e intercetou! Lê a rotação e escolhe o colega livre!'
                    : (variant === 'chase_finish'
                      ? 'O defesa cortou o passe para o 3PT! Mantém o controlo e finaliza!'
                      : 'O defesa cobriu a linha de passe e intercetou! Se ele fecha o colega, ataca o cesto!');
                  beginLoose('deflected_pass', {
                    x: ball.x, y: ball.y, z: ball.z,
                    vx: ball.vx, vy: ball.vy, vz: ball.vz
                  }, {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.4,
                    commentary: intCommentary
                  }, 'INTERCETADO!', '#DF2935');
                  return;
                }
              }
            }
          }

          // Unified Outcome-Driven Teammate Catch (checks ALL teammates on passes, lobs, AND off-target shots!)
          ball.peakZ = Math.max(ball.peakZ || 0, ball.z);
          if (!env.isFinished() && !ball.scored && allowAct('pass') && teammates.length && PH && PH.tryTeammateCatch) {
            var catchR = 23 + (passSkill / 99) * 11 * env.energyFactor;
            var fbCatch = PH.tryTeammateCatch(teammates, ball, {
              origin: runner,
              allowShoot: allowAct('shoot'),
              catchR: catchR
            });
            if (fbCatch) {
              ball.flying = false;
              var catchTm = fbCatch.teammate;
              var catchPlan = fbCatch.plan;
              R.spawnBurst(env.particles, catchTm.x, R.projectY(catchTm.y, ball.z), (catchPlan.kind === 'alley_oop' || catchPlan.kind === 'drive_dunk') ? '#F6AE2D' : '#2EAD4B', 16);
              assistSeq = PH.createAssistSequence({
                teammate: catchTm,
                plan: catchPlan,
                catchZ: ball.z,
                isAlleyOop: catchPlan.isAlleyOop,
                isPutback: catchPlan.isPutback,
                isBouncePass: ball.hasBounced,
                wasDriveKick: catchTm.role === 'shooter',
                audio: audio,
                particles: env.particles,
                triggerShake: env.triggerShake,
                onNetScore: function () { netRipple = 1.0; },
                onComplete: function (out) { env.finish(out.result, out.banner, out.color); }
              });
              return;
            }
          }

          // Block check: any unbeaten defender in the shot path can swat it!
          if (!env.isFinished() && !ball.scored && ball.intent !== 'pass' && ball.flightTime < 0.34 && ball.flightTime > 0.04) {
            var shotDefs = getDefenders();
            for (var bdi = 0; bdi < shotDefs.length; bdi++) {
              var blocker = shotDefs[bdi];
              if (!blocker || blocker.beaten) continue;
              var dB = R.dist(ball.x, ball.y, blocker.x, blocker.y);
              var reachZ = 29 + blocker.jumpZ * 0.52;
              if (dB < 14 && ball.z < reachZ) {
                blocker.jumpZ = 22;
                ball.vx = -ball.vx * 0.35 + side * 60;
                ball.vy = Math.abs(ball.vy) * 0.5 + 40;
                ball.vz = 38;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                shake(3.6, 0.16);
                var blockCommentary = variant === '2v1'
                  ? 'ABAFÃO!! O defesa fechou em ti — passa ao colega livre!'
                  : (variant === '3v2'
                    ? 'ABAFÃO!! O defesa fechou a pintura — lê a rotação e passa ao colega livre!'
                    : (variant === 'chase_finish'
                      ? 'ABAFÃO!! Faz Euro-Step no timing certo ou sobe mais o arco no pull-up!'
                      : (variant === '1v1_euro'
                        ? 'ABAFÃO!! Faz Euro-Step no timing certo ou sobe mais o arco no pull-up!'
                        : 'ABAFÃO!! O defesa recuperou a tempo e negou a finalização!')));
                beginLoose('block', {
                  x: ball.x, y: ball.y, z: ball.z,
                  vx: ball.vx, vy: ball.vy, vz: ball.vz
                }, {
                  success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                  steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
                  commentary: blockCommentary
                }, 'ABAFÃO!', '#DF2935');
                return;
              }
            }
          }

          // Backboard collision (any flying ball — outcome-driven!)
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
              if (allowAct('shoot') && Math.abs(hitX - R.HOOP_X) <= 16 && hitZ >= R.RIM_Z && hitZ <= R.RIM_Z + 28) {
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

          // Rim & Swish cylinder (any flying ball — outcome-driven!)
          if (!ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
            var rFrac = (R.RIM_Z - prevZ) / (ball.z - prevZ);
            var rx = prevX + (ball.x - prevX) * rFrac;
            var ry = prevY + (ball.y - prevY) * rFrac;
            var dHoop = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
            var activeFinishSkill = ball.shotIs3 ? env.skills.shooting3 : finishSkill;
            var swishR = 8.4 + (activeFinishSkill / 99) * 3.0 + (env.hotHand ? 0.8 : 0);
            var rimOuterR = R.RIM_RADIUS + 5.0;

            if (allowAct('shoot') && dHoop <= swishR) {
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
                    ? 'EURO-STEP DE CLASSE!! Leste a fixação tardia do defesa e finalizaste limpo! (+' + pts + ' PTS)'
                    : (runner.euroUsed
                      ? 'Conseguiste finalizar apesar da recuperação do defesa! (+' + pts + ' PTS)'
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
              shake(2.2, 0.10);
              var nAng = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
              ball.z = R.RIM_Z + 1.5;
              ball.vx = Math.cos(nAng) * 72;
              ball.vy = Math.sin(nAng) * 72 + 16;
              ball.vz = 62;
            }
          }

          if (ball.intent !== 'pass' && ball.z <= 0) {
            ball.z = 0;
            var fbFloorOob = (!ball.scored && R.getOutOfBounds) ? R.getOutOfBounds(ball) : null;
            if (fbFloorOob && !env.isFinished()) {
              ball.flying = false;
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
                commentary: 'A bola saiu pela ' + fbFloorOob.label + ' em transição!'
              }, 'BOLA FORA!', '#DF2935');
              return;
            }
            ball.vz = Math.abs(ball.vz) * 0.5;
            ball.vx *= 0.88; ball.vy *= 0.88;
            if (ball.vz > 18) {
              ball.floorBounces += 1;
              if (audio && audio.bounce) audio.bounce();
            } else {
              ball.vz = 0;
            }
            if (!ball.scored && !env.isFinished() && ball.floorBounces >= 1) {
              beginLoose('missed_shot', {
                x: ball.x, y: ball.y, z: 0,
                vx: ball.vx, vy: Math.min(24, ball.vy + 14), vz: 0
              }, {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3, ratingDelta: -0.42,
                commentary: 'Desperdiçaste o contra-ataque! A finalização bateu no aro e saiu!'
              }, 'FALHADO!', '#DF2935');
              return;
            }
          }

          var fbAirOob = (!ball.scored && R.getOutOfBounds) ? R.getOutOfBounds(ball) : null;
          if (!ball.scored && !env.isFinished() && (fbAirOob || ball.flightTime > 2.8)) {
            ball.flying = false;
            var isPassOut = ball.intent === 'pass';
            var fbOobLabel = fbAirOob ? fbAirOob.label : 'linha final';
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0,
              turnover: isPassOut,
              shotAttempt: !isPassOut,
              shotIs3: isPassOut ? false : ball.shotIs3,
              ratingDelta: -0.42,
              commentary: (isPassOut ? 'Passe demasiado longo pela ' : 'A bola saiu pela ') + fbOobLabel + ' em transição!'
            }, isPassOut ? 'PASSE FORA!' : 'BOLA FORA!', '#DF2935');
            return;
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : (assistSeq ? assistSeq.getShake() : { x: 0, y: 0 });
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx, env.courtTheme);
        if (PH) PH.drawBounceRings(ctx, bounceRings);
        if (!loose.active() && shotTrail.length > 1 && typeof R.drawBallTrail === 'function') {
          R.drawBallTrail(ctx, shotTrail, { hotHand: env.hotHand });
        }
        var dunkOppDraw = getDunkOpp();
        var dunkReady = Boolean(dunkOppDraw);

        // Status pill top-left
        var topTxt = variant === '2v1'
          ? '⚡ CONTRA-ATAQUE 2v1'
          : (variant === '3v2'
            ? '⚡ CONTRA-ATAQUE 3v2'
            : (variant === 'chase_finish'
              ? '⚡ TRANSIÇÃO 3v3'
              : (variant === '1v1_euro' ? (euroEnabled ? '⚡ 1v1 · EURO-STEP' : '⚡ CONTRA-ATAQUE 1v1') : '⚡ APÓS ROUBO · 1v0')));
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
        var chaseWarn = variant === 'chase_finish' && chaser && R.dist(chaser.x, chaser.y, runner.x, runner.y) < 30 && !frontDef.beaten;
        if (variant === '2v1' && frontDef && frontDef.committed) {
          rightTxt = frontDef.committed === 'ball' ? '🤝 COLEGA ★ LIVRE!' : '🎯 CORREDOR LIVRE!';
          rightColor = '#FACC15';
        } else if (variant === '3v2' && frontDef && frontDef.committed) {
          rightTxt = frontDef.committed === 'ball' ? '🎯 3PT LIVRE!' : '★ LIVRE · CORREDOR!';
          rightColor = '#FACC15';
        } else if (variant === '3v2' && frontDef) {
          rightTxt = 'LÊ A ROTAÇÃO · ' + distM.toFixed(1) + 'm';
        } else if (euroEnabled && frontDef) {
          if (frontDef.stance === 'committed') {
            rightTxt = frontDef.commitSide > 0 ? '⚡ FIXOU DIR · SWIPE ⬅' : '⚡ FIXOU ESQ · SWIPE ➡';
            rightColor = '#FACC15';
          } else if (frontDef.stance === 'wrong_footed') {
            rightTxt = '🔥 BATIDO · FINALIZA!';
            rightColor = '#38BDF8';
          } else if (frontDef.stance === 'recovering') {
            rightTxt = '⚠️ A RECUPERAR...';
            rightColor = '#F59E0B';
          } else if (chaseWarn) {
            rightTxt = '⚠️ PERSEGUIDO! FINALIZA!';
            rightColor = '#F59E0B';
          } else {
            rightTxt = 'LÊ O DEF · ' + distM.toFixed(1) + 'm';
          }
        } else {
          rightTxt = (danger ? '⚠️ ' : '') + 'DEFESA A ' + distM.toFixed(1) + 'm';
        }
        ctx.fillStyle = (euroEnabled && frontDef && frontDef.stance === 'committed')
          ? 'rgba(242, 84, 27, 0.92)'
          : (danger || chaseWarn ? 'rgba(223,41,53,0.9)' : 'rgba(15,23,34,0.88)');
        ctx.fillRect(R.W - 142, 8, 130, 20);
        ctx.strokeStyle = (euroEnabled && frontDef && frontDef.stance === 'committed') ? '#FACC15' : (danger || chaseWarn ? '#F6AE2D' : '#38506B');
        ctx.strokeRect(R.W - 142, 8, 130, 20);
        ctx.fillStyle = rightColor;
        ctx.textAlign = 'right';
        ctx.fillText(rightTxt, R.W - 16, 18);

        // Diegetic visual cues for euro variants (NO spoiler before defender commits!)
        if (euroEnabled && frontDef && !ball.flying && !env.isFinished()) {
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

        for (var tdraw = 0; tdraw < teammates.length; tdraw++) {
          var tmDraw = teammates[tdraw];
          if (allowAct('pass') && !assistSeq && !loose.active() && PH) PH.drawTeammateCue(ctx, tmDraw, clockMs, env.getSpin().y > 0.22);
          R.drawPlayerSprite(ctx, tmDraw.x, tmDraw.y, '#2EAD4B', tmDraw.label, 11.5, '#F6AE2D', null, tmDraw.jumpZ);
        }
        if (backDef) {
          R.drawPlayerSprite(ctx, backDef.x, backDef.y, '#B91C1C', 'DEF', 10.5, null, Math.atan2(runner.y - backDef.y, runner.x - backDef.x), backDef.jumpZ);
        }
        if (frontDef) {
          var defFacing = (euroEnabled && frontDef.stance === 'committed')
            ? Math.atan2(runner.y - frontDef.y, (runner.x + frontDef.commitSide * 26) - frontDef.x)
            : Math.atan2(runner.y - frontDef.y, runner.x - frontDef.x);
          var defRing = (euroEnabled && frontDef.stance === 'committed')
            ? '#FACC15'
            : ((euroEnabled && frontDef.stance === 'recovering') ? '#F59E0B' : (danger ? '#F6AE2D' : null));
          R.drawPlayerSprite(
            ctx, frontDef.x, frontDef.y,
            frontDef.beaten ? '#991B1B' : '#DF2935', 'DEF', 11,
            defRing,
            defFacing,
            frontDef.jumpZ
          );
        }
        if (d2) {
          R.drawPlayerSprite(ctx, d2.x, d2.y, '#DF2935', 'D2', 10.5, null, Math.atan2(runner.y - d2.y, runner.x - d2.x), d2.jumpZ);
        }
        if (chaser && chaser.y <= R.H + 12) {
          R.drawPlayerSprite(ctx, chaser.x, chaser.y, '#DF2935', 'DEF', 10.5, danger || chaseWarn ? '#DF2935' : null, Math.atan2(runner.y - chaser.y, runner.x - chaser.x), chaser.jumpZ);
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
        } else if (!ball.flying && !assistSeq && !dunkSeq && !loose.active() && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.84)';
          ctx.fillRect(R.W / 2 - 134, R.H - 24, 268, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var hint = dunkOppDraw && dunkOppDraw.mode === 'poster'
            ? '💥 TOCA (TAP / ESPAÇO) PARA POSTERIZAR!!' + (allowAct('shoot') ? ' · ↓ BANDEJA' : '')
            : (dunkReady
              ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR!' + (allowAct('shoot') ? ' · ↓ BANDEJA' : '')
              : (variant === '3v2'
                ? (allowAct('pass') && allowAct('shoot') ? '3v2: ↓ ARRASTA P/ PASSAR ★ OU 3PT · CORRE P/ FINALIZAR!' : (allowAct('pass') ? '↓ ARRASTA P/ PASSAR ★ OU 3PT!' : '↓ ARRASTA PARA FINALIZAR!'))
                : (variant === 'chase_finish'
                  ? (euroEnabled ? '⬅➡ EURO-STEP · ' : '') + (allowAct('shoot') && allowAct('pass') ? '↓ PULL-UP / PASSA 3PT' : (allowAct('pass') ? '↓ PASSA 3PT' : '↓ PULL-UP / FINALIZAR')) + (allowAct('dunk') ? ' · TOCA P/ AFUNDAR' : '')
                  : (variant === '2v1'
                    ? (allowAct('pass') && allowAct('shoot') ? 'LÊ O DEFESA: PASSA AO COLEGA ★ OU ATACA O CESTO!' : (allowAct('pass') ? '↓ ARRASTA PARA PASSAR AO COLEGA ★!' : '↓ ARRASTA PARA FINALIZAR!'))
                    : (variant === '1v1_euro' && euroEnabled
                      ? (runner.euroUsed
                        ? '↓ ARRASTA PARA FINALIZAR NO ARO!'
                        : '⬅➡ SWIPE QUANDO FIXAR (EURO) · ↓ ARRASTA P/ PULL-UP')
                      : (allowAct('pass') && !allowAct('shoot') ? '↓ ARRASTA PARA PASSAR!' : '↓ ARRASTA PARA FINALIZAR EM VELOCIDADE! ↓'))))));
          ctx.fillText(hint, R.W / 2, R.H - 15);
        }

        var activeBall = dunkSeq ? dunkSeq.getBall() : (assistSeq ? assistSeq.getBall() : ball);
        activeBall = loose.getBall(activeBall);
        R.drawBasketAndBall(ctx, activeBall, netRipple, backboardFlash);
        loose.draw(ctx);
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

        if (introTimer > 0 && !ball.flying && !assistSeq && !dunkSeq && !loose.active()) {
          var introTxt = variant === '3v2'
            ? 'CONTRA-ATAQUE 3v2!'
            : (variant === 'chase_finish'
              ? 'TRANSIÇÃO 3v3!'
              : (variant === '2v1' ? 'CONTRA-ATAQUE 2v1!' : (variant === '1v1_euro' ? (euroEnabled ? '1v1 · EURO-STEP!' : 'CONTRA-ATAQUE 1v1!') : 'CONTRA-ATAQUE 1v0!')));
          R.drawBanner(ctx, introTxt, '#2EAD4B');
        }
        ctx.restore();
      },

      destroy: function () {
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', releaseFinish);
        canvas.removeEventListener('pointercancel', releaseFinish);
        loose.destroy();
        if (dunkSeq && dunkSeq.destroy) dunkSeq.destroy();
      }
    };
  };
})(window.NSB);
