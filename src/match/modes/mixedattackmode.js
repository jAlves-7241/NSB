(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * =========================================================================
   * MIXED OFFENSIVE SITUATIONS — READ & REACT / DOUBLE-TEAM TRAP
   * =========================================================================
   * Slingshot drag: aim at hoop = Shoot, aim at a teammate = Pass / Alley-Oop.
   * Supports multi-player spacing (sp.extraOffense / sp.extraDefense), the
   * double-team blitz trap, hot-hand juice and loose-ball scrambles.
   */
  NSB.match.modes.mixedAttack = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var DH = NSB.match.dunkHelper;
    var looseBall = NSB.match.looseBall || null;
    var type = env.type;
    var isPnR = type === 'pick_and_roll';
    var isTriple = type === 'triple_threat' || isPnR;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var sp = env.situationParams || {};
    var doubleTeamTrap = Boolean(sp.doubleTeamTrap);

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
      jumpZ: 0, jumpVel: 0
    };

    var ballHandlerSide = player.x >= R.HOOP_X ? -1 : 1;

    // ---------------------------------------------------------------------
    // Teammates: base setup, double-team trap spacing, and sp.extraOffense
    // ---------------------------------------------------------------------
    var baseTmDescs;
    if (doubleTeamTrap) {
      var weakSide = ballHandlerSide;
      var cornerX = weakSide < 0 ? 32 : R.W - 32;
      var wingX = weakSide < 0 ? R.W - 52 : 52;
      baseTmDescs = [
        {
          label: '★', x: R.clamp(R.HOOP_X + weakSide * 30, 60, R.W - 60), y: 108,
          vx: -weakSide * 26, vy: 12,
          minX: R.clamp(R.HOOP_X - 46, 36, R.W - 100), maxX: R.clamp(R.HOOP_X + 46, 100, R.W - 36),
          minY: 80, maxY: 154, alley: true
        },
        {
          label: '3PT', x: cornerX, y: 88, vx: 0, vy: -10,
          minX: Math.max(20, cornerX - 10), maxX: Math.min(R.W - 20, cornerX + 10),
          minY: 70, maxY: 124, alley: false
        },
        {
          label: 'C2', x: wingX, y: 176, vx: weakSide < 0 ? 12 : -12, vy: -18,
          minX: Math.max(22, wingX - 22), maxX: Math.min(R.W - 22, wingX + 22),
          minY: 140, maxY: 208, alley: false
        }
      ];
    } else {
      baseTmDescs = setup.tm;
    }

    var usedLabels = {};
    baseTmDescs.forEach(function (t) { usedLabels[t.label] = true; });

    function extraCountOf(raw) {
      if (Array.isArray(raw)) return raw.length;
      if (typeof raw === 'number' && raw > 0) return Math.floor(raw);
      if (raw === true) return 1;
      return 0;
    }

    function makeTeammateDesc(t, fallbackLabel, fallbackSpot) {
      var x = typeof t.x === 'number' ? t.x : fallbackSpot.x;
      var y = typeof t.y === 'number' ? t.y : fallbackSpot.y;
      var minX = typeof t.minX === 'number' ? t.minX : Math.max(22, x - 18);
      var maxX = typeof t.maxX === 'number' ? t.maxX : Math.min(R.W - 22, x + 18);
      if (maxX < minX) { var tmp = minX; minX = maxX; maxX = tmp; }
      var minY = typeof t.minY === 'number' ? t.minY : Math.max(70, y - 18);
      var maxY = typeof t.maxY === 'number' ? t.maxY : Math.min(R.HALFCOURT_Y - 20, y + 18);
      if (maxY < minY) { var tmpY = minY; minY = maxY; maxY = tmpY; }
      return {
        label: t.label || fallbackLabel,
        x: x, y: y,
        vx: typeof t.vx === 'number' ? t.vx : (fallbackSpot.vx || 0),
        vy: typeof t.vy === 'number' ? t.vy : (fallbackSpot.vy || -16),
        minX: minX, maxX: maxX, minY: minY, maxY: maxY,
        alley: Boolean(t.alley)
      };
    }

    var extraTmDescs = [];
    function addExtraTeammates(raw, slotsLeft) {
      if (!raw || slotsLeft <= 0) return;
      var want = Math.min(extraCountOf(raw), slotsLeft);
      var labelPool = ['C2', '3PT', 'C3', 'C4'];
      var cornerLeft = 34;
      var cornerRight = Math.max(54, R.W - 34);
      var wingLeft = 54;
      var wingRight = Math.max(74, R.W - 54);
      var weak = ballHandlerSide;
      var spots = [
        {
          x: weak < 0 ? cornerRight : cornerLeft, y: 86, vx: 0, vy: -10,
          minX: weak < 0 ? cornerRight - 12 : cornerLeft - 12,
          maxX: weak < 0 ? cornerRight + 12 : cornerLeft + 12,
          minY: 70, maxY: 124, alley: false
        },
        {
          x: weak < 0 ? wingLeft : wingRight, y: 176, vx: weak < 0 ? 12 : -12, vy: -16,
          minX: (weak < 0 ? wingLeft : wingRight) - 22,
          maxX: (weak < 0 ? wingLeft : wingRight) + 22,
          minY: 140, maxY: 212, alley: false
        },
        {
          x: weak < 0 ? wingRight - 34 : wingLeft + 34, y: 208, vx: 0, vy: -18,
          minX: (weak < 0 ? wingRight - 34 : wingLeft + 34) - 20,
          maxX: (weak < 0 ? wingRight - 34 : wingLeft + 34) + 20,
          minY: 174, maxY: 236, alley: false
        },
        {
          x: weak < 0 ? cornerLeft : cornerRight, y: 102, vx: 0, vy: -8,
          minX: (weak < 0 ? cornerLeft : cornerRight) - 12,
          maxX: (weak < 0 ? cornerLeft : cornerRight) + 12,
          minY: 76, maxY: 134, alley: false
        }
      ];
      for (var i = 0; i < want; i++) {
        var entry = Array.isArray(raw) ? raw[i] : null;
        var spot = spots[(i + (doubleTeamTrap ? 2 : 0)) % spots.length];
        var label = null;
        if (typeof entry === 'string') label = entry;
        else if (entry && typeof entry === 'object' && entry.label) label = entry.label;
        if (!label) {
          for (var li = 0; li < labelPool.length; li++) {
            if (!usedLabels[labelPool[li]]) { label = labelPool[li]; break; }
          }
        }
        if (!label) label = 'C' + (i + 2);
        if (usedLabels[label]) {
          label = 'C' + (i + 2);
        }
        usedLabels[label] = true;
        extraTmDescs.push(makeTeammateDesc(entry && typeof entry === 'object' ? entry : {}, label, spot));
      }
    }

    var maxTotalTeammates = 4;
    addExtraTeammates(sp.extraOffense, Math.max(0, maxTotalTeammates - baseTmDescs.length));

    var allTmDescs = baseTmDescs.concat(extraTmDescs).slice(0, maxTotalTeammates);
    var teammates = allTmDescs.map(function (t) {
      var desc = makeTeammateDesc(t, t.label, {
        x: R.clamp(t.x || R.HOOP_X, 34, Math.max(34, R.W - 34)),
        y: 160, vx: 0, vy: -14
      });
      return {
        label: desc.label, x: desc.x, y: desc.y, vx: desc.vx, vy: desc.vy,
        minX: desc.minX, maxX: desc.maxX, minY: desc.minY, maxY: desc.maxY,
        alley: desc.alley, jumpZ: 0, jumpVel: 0
      };
    });

    var extraTeammates = teammates.slice(baseTmDescs.length);

    // ---------------------------------------------------------------------
    // Defenders: on-ball (+ blitz in trap), help, extra & rotating off-ball
    // ---------------------------------------------------------------------
    var angToHoop = Math.atan2(R.HOOP_Y - player.y, R.HOOP_X - player.x);
    var perpX = -Math.sin(angToHoop);
    var perpY = Math.cos(angToHoop);
    var tightGuard = typeof sp.guardGap === 'number' ? (sp.guardGap <= 34) : (Math.random() < 0.55);
    var guardGap = typeof sp.guardGap === 'number' ? sp.guardGap : (tightGuard ? 30 : 54);
    if (doubleTeamTrap) guardGap = Math.min(guardGap, 26);
    var defSpdMult = sp.defSpeedMult || 1.0;
    var helpSpdMult = sp.helpSpeedMult || 1.0;

    var onBallDef = {
      label: 'DEF',
      baseX: player.x + Math.cos(angToHoop) * guardGap,
      baseY: player.y + Math.sin(angToHoop) * guardGap,
      x: player.x + Math.cos(angToHoop) * guardGap,
      y: player.y + Math.sin(angToHoop) * guardGap,
      gap: guardGap,
      phase: Math.random() * Math.PI * 2,
      speed: (1.85 + (env.oppRating - 50) * 0.032) * defSpdMult * (doubleTeamTrap ? 1.34 : 1),
      amp: doubleTeamTrap ? 11 : 22,
      jumpZ: 0, jumpVel: 0, beaten: false
    };

    var blitzSide = ballHandlerSide;
    var blitzDef = doubleTeamTrap ? {
      label: 'BLZ',
      baseX: player.x + Math.cos(angToHoop) * 24 + perpX * blitzSide * 20,
      baseY: player.y + Math.sin(angToHoop) * 24 + perpY * blitzSide * 20,
      x: player.x + Math.cos(angToHoop) * 24 + perpX * blitzSide * 20,
      y: player.y + Math.sin(angToHoop) * 24 + perpY * blitzSide * 20,
      gap: 24,
      side: blitzSide,
      phase: Math.random() * Math.PI * 2,
      speed: (2.35 + (env.oppRating - 50) * 0.04) * defSpdMult,
      amp: 16,
      jumpZ: 0, jumpVel: 0, beaten: false
    } : null;

    var offBallDefs = [];

    function makeOffBallDef(label, x, y, opts) {
      opts = opts || {};
      return {
        label: label,
        x: x, y: y,
        baseX: x, baseY: y,
        anchorTm: opts.anchorTm || null,
        offX: typeof opts.offX === 'number' ? opts.offX : 0,
        offY: typeof opts.offY === 'number' ? opts.offY : 0,
        phase: Math.random() * Math.PI * 2,
        speed: opts.speed || ((1.6 + (env.oppRating - 50) * 0.025) * helpSpdMult),
        amp: opts.amp || 20,
        rangeX: typeof opts.rangeX === 'number' ? opts.rangeX : 20,
        rangeY: typeof opts.rangeY === 'number' ? opts.rangeY : 8,
        jumpZ: 0, jumpVel: 0, beaten: false
      };
    }

    if (doubleTeamTrap) {
      var offCount = 3;
      if (typeof sp.extraDefense === 'number') offCount = R.clamp(Math.floor(sp.extraDefense), 2, 3);
      else if (Array.isArray(sp.extraDefense)) offCount = R.clamp(sp.extraDefense.length, 2, 3);
      for (var di = 0; di < offCount; di++) {
        var entryDef = Array.isArray(sp.extraDefense) && sp.extraDefense[di] && typeof sp.extraDefense[di] === 'object'
          ? sp.extraDefense[di] : null;
        var anchorTm = teammates[Math.min(di, teammates.length - 1)];
        var hx = R.HOOP_X - anchorTm.x;
        var hy = R.HOOP_Y - anchorTm.y;
        var hLen = Math.max(1, Math.hypot(hx, hy));
        var offX = (hx / hLen) * 20 + (di % 2 === 0 ? -8 : 8);
        var offY = (hy / hLen) * 20 + 10;
        var defLabel = entryDef && entryDef.label ? entryDef.label : ('D' + (di + 1));
        var defX = entryDef && typeof entryDef.x === 'number' ? entryDef.x : anchorTm.x + offX;
        var defY = entryDef && typeof entryDef.y === 'number' ? entryDef.y : anchorTm.y + offY;
        offBallDefs.push(makeOffBallDef(defLabel, defX, defY, {
          anchorTm: entryDef && (typeof entryDef.x === 'number' || typeof entryDef.y === 'number') ? null : anchorTm,
          offX: offX, offY: offY,
          rangeX: 14 + di * 2, rangeY: 8 + di,
          speed: (1.5 + di * 0.16 + (env.oppRating - 50) * 0.018) * helpSpdMult,
          amp: 16
        }));
      }
    } else {
      var helpX = R.HOOP_X + (player.x > R.HOOP_X ? -30 : 30);
      var helpDef = makeOffBallDef('AJD', helpX, 118, {
        rangeX: 24, rangeY: 0, amp: 24,
        speed: (1.6 + (env.oppRating - 50) * 0.025) * helpSpdMult
      });
      helpDef.homeX = helpX;
      helpDef.homeY = 118;
      offBallDefs.push(helpDef);
    }

    var maxExtraDefenders = 3;
    var extraDefRaw = sp.extraDefense;
    if (extraDefRaw && !doubleTeamTrap) {
      var wantExtraDef = Math.min(extraCountOf(extraDefRaw), maxExtraDefenders);
      var defAnchors = extraTeammates.length ? extraTeammates : teammates;
      for (var edi = 0; edi < wantExtraDef; edi++) {
        var entryED = Array.isArray(extraDefRaw) && extraDefRaw[edi] && typeof extraDefRaw[edi] === 'object'
          ? extraDefRaw[edi] : null;
        var aTm = defAnchors[edi % Math.max(1, defAnchors.length)];
        var ehx = aTm ? (R.HOOP_X - aTm.x) : 0;
        var ehy = aTm ? (R.HOOP_Y - aTm.y) : 0;
        var ehLen = Math.max(1, Math.hypot(ehx, ehy));
        var eOffX = aTm ? (ehx / ehLen) * 22 : 0;
        var eOffY = aTm ? (ehy / ehLen) * 22 : 0;
        var eLabel = entryED && entryED.label ? entryED.label : ('D' + (edi + 2));
        var eX = entryED && typeof entryED.x === 'number' ? entryED.x : (aTm ? aTm.x + eOffX : R.HOOP_X + (edi % 2 === 0 ? -46 : 46));
        var eY = entryED && typeof entryED.y === 'number' ? entryED.y : (aTm ? aTm.y + eOffY : 142);
        offBallDefs.push(makeOffBallDef(eLabel, eX, eY, {
          anchorTm: entryED && (typeof entryED.x === 'number' || typeof entryED.y === 'number') ? null : aTm,
          offX: eOffX, offY: eOffY,
          rangeX: 15 + edi * 2, rangeY: 8 + edi,
          speed: (1.42 + edi * 0.12 + (env.oppRating - 50) * 0.02) * helpSpdMult,
          amp: 18
        }));
      }
    }

    function getAllDefenders() {
      var list = [onBallDef];
      if (blitzDef) list.push(blitzDef);
      for (var i = 0; i < offBallDefs.length; i++) list.push(offBallDefs[i]);
      return list;
    }

    // ---------------------------------------------------------------------
    // State
    // ---------------------------------------------------------------------
    var drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, startTime: 0, movedDist: 0 };
    var ball = {
      x: player.x, y: player.y, z: 16,
      vx: 0, vy: 0, vz: 0, spin: 0,
      flying: false, scored: false, banked: false, rimHits: 0, floorBounces: 0,
      flightTime: 0, intent: 'shoot', shotIs3: false,
      styleId: 'chest', gravityMult: 1.0, canBounce: false, hasBounced: false
    };

    var bounceRings = [];
    var trail = [];
    var shotTrail = [];
    var assistSeq = null;
    var dunkSeq = null;
    var scramble = null;
    var netRipple = 0;
    var backboardFlash = 0;
    var aimedTeammate = null;
    var lastIntent = null;
    var lastTargetTm = null;
    var clockMs = 0;

    function startJump(entity, vel) {
      if (!entity) return;
      if (entity.jumpZ > 1) return;
      entity.jumpVel = Math.max(entity.jumpVel || 0, vel);
    }

    function updateJump(entity, dt) {
      if (!entity) return;
      if (entity.jumpVel || entity.jumpZ > 0) {
        entity.jumpZ += (entity.jumpVel || 0) * dt;
        entity.jumpVel = (entity.jumpVel || 0) - 360 * dt;
        if (entity.jumpZ <= 0) {
          entity.jumpZ = 0;
          entity.jumpVel = 0;
        }
      }
    }

    function getDunkOpp() {
      if (ball.flying || assistSeq || dunkSeq || scramble || env.isFinished() || !DH) return null;
      return DH.getOpportunity(player, getAllDefenders(), env.skills);
    }

    function isDunkReadyNow() {
      return Boolean(getDunkOpp());
    }

    function launchOneTapDunk() {
      var opp = getDunkOpp();
      if (!opp) return false;
      drag.active = false;
      env.markBallReleased && env.markBallReleased();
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
        triggerShake: env.triggerShake,
        markBallReleased: env.markBallReleased,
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

    function currentIs3PT() {
      return R.dist(player.x, player.y, R.HOOP_X, R.HOOP_Y) >= 140;
    }

    function updateStatusText() {
      if (doubleTeamTrap) {
        env.setStatus('DOUBLE TEAM! Passa rápido (Picado/Lob) ao ★, 3PT ou C2 antes do blitz!');
      } else if (tightGuard) {
        env.setStatus('Defesa colado! Passa (Picado/Lob) ao colega verde ou sobe o arco!');
      } else {
        env.setStatus('Defesa recuado! Lança livre ou lê o corte do colega!');
      }
    }
    updateStatusText();

    function computeLaunch(dx, dy) {
      var pullX = -dx, pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 145);
      if (pullLen < PH.CANCEL_PULL_RADIUS) return null;
      var dirX = pullX / pullLen, dirY = pullY / pullLen;
      var spin = env.getSpin();
      var tmMatch = PH.classifyShotOrPass(player, dirX, dirY, teammates, lastIntent, lastTargetTm);
      aimedTeammate = tmMatch;

      if (tmMatch) {
        var defs = getAllDefenders();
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

    // ---------------------------------------------------------------------
    // Loose-ball scramble
    // ---------------------------------------------------------------------
    function getChaseActors() {
      var actors = [
        { ref: player, speed: 128, team: 'off', label: 'TU' },
        { ref: onBallDef, speed: 112, team: 'def', label: onBallDef.label }
      ];
      if (blitzDef) actors.push({ ref: blitzDef, speed: 112, team: 'def', label: blitzDef.label });
      teammates.forEach(function (tm) {
        actors.push({ ref: tm, speed: 112, team: 'off', label: tm.label });
      });
      offBallDefs.forEach(function (df) {
        actors.push({ ref: df, speed: 102, team: 'def', label: df.label });
      });
      return actors;
    }

    function startScramble(kind, payload, statusText) {
      if (scramble || env.isFinished()) return;
      var chasers = getChaseActors();
      var s = {
        active: true,
        kind: kind || 'loose',
        t: 0, elapsed: 0, timer: 0,
        dur: 0.7, duration: 0.7, maxTime: 0.7,
        age: 0, life: 1.0,
        x: ball.x, y: ball.y, z: Math.max(0, ball.z),
        startX: ball.x, startY: ball.y, startZ: Math.max(0, ball.z),
        vx: ball.vx, vy: ball.vy, vz: ball.vz,
        spin: ball.spin || 0,
        chasers: chasers,
        players: chasers,
        recovered: false,
        recoveredBy: null,
        payload: payload,
        color: (payload && payload.color) || '#DF2935',
        ball: ball
      };
      scramble = s;
      if (looseBall && typeof looseBall.createScramble === 'function') {
        var ext = looseBall.createScramble();
        for (var k in ext) {
          if (Object.prototype.hasOwnProperty.call(ext, k)) scramble[k] = ext[k];
        }
        if (typeof looseBall.activate === 'function') {
          looseBall.activate(scramble, ball, s.kind || 'loose');
        }
        scramble.chasers = chasers;
        scramble.players = chasers;
        scramble.dur = 0.72;
        scramble.duration = 0.72;
        scramble.elapsed = 0;
      }
      if (typeof scramble.x === 'number') { ball.x = scramble.x; ball.y = scramble.y; ball.z = Math.max(0, scramble.z); }
      if (typeof scramble.vx === 'number') { ball.vx = scramble.vx; ball.vy = scramble.vy; ball.vz = scramble.vz; }
      if (!scramble.squeaked) {
        scramble.squeaked = true;
        if (audio && typeof audio.squeak === 'function') audio.squeak();
      }
      ball.flying = false;
      ball.scored = false;
      env.setStatus(statusText || 'Bola solta! Disputa o ressalto...');
    }

    function finishScramble() {
      var s = scramble;
      if (!s) return;
      scramble = null;
      if (env.isFinished()) return;
      var p = s.payload || null;
      if (!p) {
        var fallbackIsPass = ball.intent === 'pass';
        env.finish({
          success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
          steal: 0, rebound: 0, drive: 0,
          turnover: fallbackIsPass,
          shotAttempt: !fallbackIsPass,
          shotIs3: !fallbackIsPass && Boolean(ball.shotIs3),
          ratingDelta: -0.35,
          commentary: 'Bola solta e recuperada pela defesa.'
        }, 'BOLA SOLTA!', '#DF2935');
        return;
      }
      env.finish(p.result, p.banner, p.color);
    }

    function updateScramble(dt) {
      if (!scramble) return;
      scramble.elapsed += dt;
      scramble.t = scramble.elapsed;
      scramble.timer = scramble.elapsed;
      scramble.age = scramble.elapsed;
      var dur = typeof scramble.dur === 'number' ? scramble.dur : 0.7;
      scramble.life = Math.max(0, 1 - scramble.elapsed / dur);

      var chasers = scramble.chasers || scramble.players || [];
      for (var ci = 0; ci < chasers.length; ci++) {
        var actor = chasers[ci];
        var obj = actor && (actor.ref || actor.obj || actor);
        if (!obj || typeof obj.x !== 'number' || typeof obj.y !== 'number') continue;
        var dx = scramble.x - obj.x;
        var dy = scramble.y - obj.y;
        var d = Math.hypot(dx, dy);
        if (d > 0.5) {
          var spd = actor.speed || 106;
          var step = Math.min(d, spd * dt);
          obj.x = R.clamp(obj.x + (dx / d) * step, 20, R.W - 20);
          obj.y = R.clamp(obj.y + (dy / d) * step, R.HOOP_Y + 16, R.HALFCOURT_Y - 10);
        }
      }

      scramble.vz -= R.GRAVITY * dt;
      scramble.x += scramble.vx * dt;
      scramble.y += scramble.vy * dt;
      scramble.z += scramble.vz * dt;
      var didBounce = false;
      if (scramble.z <= 0) {
        scramble.z = 0;
        if (scramble.vz < -18) {
          scramble.vz = Math.abs(scramble.vz) * 0.48;
          didBounce = true;
        } else {
          scramble.vz = 0;
        }
        var fr = Math.max(0, 1 - dt * 2.4);
        scramble.vx *= fr;
        scramble.vy *= fr;
        scramble.spin += dt * 6;
      }
      if (didBounce) {
        bounceRings.push({ x: scramble.x, y: scramble.y, life: 0.8, color: '#38BDF8' });
        if (audio && audio.bounce) audio.bounce();
      }
      scramble.x = R.clamp(scramble.x, 12, R.W - 12);
      scramble.y = R.clamp(scramble.y, R.BASELINE_Y + 4, R.HALFCOURT_Y - 8);
      if (looseBall && typeof looseBall.predictLanding === 'function' && scramble.z > 12 && scramble.vz !== 0) {
        var landing = looseBall.predictLanding(scramble);
        scramble.targetX = landing.x;
        scramble.targetY = landing.y;
      } else {
        scramble.targetX = R.clamp(scramble.x, 26, R.W - 26);
        scramble.targetY = R.clamp(scramble.y, R.BASELINE_Y + 14, R.HALFCOURT_Y - 12);
      }

      ball.x = scramble.x;
      ball.y = scramble.y;
      ball.z = Math.max(0, scramble.z);
      ball.vx = scramble.vx;
      ball.vy = scramble.vy;
      ball.vz = scramble.vz;
      ball.spin = scramble.spin || 0;

      if (scramble.elapsed >= 0.16) {
        var recoverR = 18;
        for (var ri = 0; ri < chasers.length; ri++) {
          var a = chasers[ri];
          var o = a && (a.ref || a.obj || a);
          if (!o || typeof o.x !== 'number') continue;
          if (R.dist(o.x, o.y, scramble.x, scramble.y) <= recoverR && ball.z < 30) {
            scramble.recovered = true;
            scramble.recoveredBy = { label: a.label || '', team: a.team || 'off' };
            break;
          }
        }
      }

      if (scramble.recovered || scramble.elapsed >= dur) {
        finishScramble();
      }
    }

    // ---------------------------------------------------------------------
    // Input
    // ---------------------------------------------------------------------
    var activePointerId = null;
    function onPointerDown(e) {
      if (env.isFinished() || ball.flying || assistSeq || dunkSeq || scramble) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      var pt = R.getCanvasPos(canvas, e);
      activePointerId = e.pointerId;
      drag.active = true;
      drag.sx = pt.x; drag.sy = pt.y;
      drag.cx = pt.x; drag.cy = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      lastIntent = null;
      lastTargetTm = null;
      aimedTeammate = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
    canvas.addEventListener('pointerdown', onPointerDown);

    function onPointerMove(e) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (!drag.active || ball.flying || assistSeq || dunkSeq || scramble || env.isFinished()) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
      drag.cx = pt.x; drag.cy = pt.y;
    }
    canvas.addEventListener('pointermove', onPointerMove);

    function releaseAction(e) {
      if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      if (!drag.active || ball.flying || assistSeq || dunkSeq || scramble || env.isFinished()) return;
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
      if (!launch) {
        aimedTeammate = null;
        lastIntent = null;
        lastTargetTm = null;
        return;
      }

      if (launch.intent !== 'pass') env.markBallReleased && env.markBallReleased();
      else env.markPassReleased && env.markPassReleased();
      ball.flying = true;
      ball.intent = launch.intent;
      ball.shotIs3 = launch.intent === 'shoot' ? currentIs3PT() : false;
      ball.styleId = launch.styleId;
      ball.gravityMult = launch.gravityMult;
      ball.canBounce = launch.canBounce;
      ball.hasBounced = false;
      ball.x = player.x; ball.y = player.y; ball.z = 16;
      ball.vx = launch.vx; ball.vy = launch.vy; ball.vz = launch.vz;
      ball.flightTime = 0;
      trail = [];
      shotTrail = [];
      player.jumpVel = launch.intent === 'shoot' ? 108 : 38;

      if (launch.intent === 'shoot') {
        var defsForJump = getAllDefenders();
        for (var ji = 0; ji < defsForJump.length; ji++) {
          var jd = defsForJump[ji];
          if (jd.beaten) continue;
          var contestDist = R.dist(jd.x, jd.y, player.x, player.y);
          if (contestDist < (doubleTeamTrap ? 88 : 76)) {
            startJump(jd, (jd === onBallDef || jd === blitzDef) ? 116 : 98);
          }
        }
        if (env.hotHand && R.spawnFlameParticles) {
          R.spawnFlameParticles(env.particles, player.x, R.projectY(player.y, 16), 12);
        }
      }
      if (audio) audio.pass();
      env.setStatus(launch.intent === 'pass' ? 'Passe em voo...' : 'Lançamento no ar...');
    }
    canvas.addEventListener('pointerup', releaseAction);
    canvas.addEventListener('pointercancel', releaseAction);

    function updateOnBallDefenders(dt) {
      var hoopAng = Math.atan2(R.HOOP_Y - player.y, R.HOOP_X - player.x);
      var dirX = Math.cos(hoopAng);
      var dirY = Math.sin(hoopAng);
      var pX = -dirY;
      var pY = dirX;

      onBallDef.phase += dt * onBallDef.speed;
      var off = Math.sin(onBallDef.phase) * onBallDef.amp;
      onBallDef.x = R.clamp(player.x + dirX * onBallDef.gap + pX * off, 22, R.W - 22);
      onBallDef.y = R.clamp(player.y + dirY * onBallDef.gap + pY * off, R.HOOP_Y + 20, R.HALFCOURT_Y - 12);

      if (blitzDef) {
        blitzDef.phase += dt * blitzDef.speed;
        var bOff = blitzDef.side * (blitzDef.amp + Math.sin(blitzDef.phase) * 4);
        blitzDef.x = R.clamp(player.x + dirX * blitzDef.gap + pX * bOff, 22, R.W - 22);
        blitzDef.y = R.clamp(player.y + dirY * blitzDef.gap + pY * bOff, R.HOOP_Y + 20, R.HALFCOURT_Y - 12);
      }
    }

    function updateOffBallDef(df, dt) {
      df.phase = (df.phase || 0) + dt * (df.speed || 1.5);
      var tx, ty;
      if (df.anchorTm) {
        tx = df.anchorTm.x + df.offX;
        ty = df.anchorTm.y + df.offY;
      } else {
        tx = df.baseX;
        ty = df.baseY;
      }
      tx += Math.sin(df.phase) * (df.rangeX || 14);
      ty += Math.cos(df.phase * 0.85) * (df.rangeY || 0);
      var k = Math.min(1, dt * 4.2);
      df.x += (tx - df.x) * k;
      df.y += (ty - df.y) * k;
      df.x = R.clamp(df.x, 20, R.W - 20);
      df.y = R.clamp(df.y, R.HOOP_Y + 18, R.HALFCOURT_Y - 12);
    }

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.35);
        if (backboardFlash > 0) backboardFlash = Math.max(0, backboardFlash - dt * 3.2);
        if (!dunkSeq) {
          updateJump(player, dt);
          var defsAll = getAllDefenders();
          for (var dji = 0; dji < defsAll.length; dji++) updateJump(defsAll[dji], dt);
          for (var tji = 0; tji < teammates.length; tji++) updateJump(teammates[tji], dt);
        }
        PH.updateRings(bounceRings, dt);

        if (scramble) {
          updateScramble(dt);
          return;
        }

        if (dunkSeq) {
          dunkSeq.update(dt);
          return;
        }

        if (assistSeq) {
          assistSeq.update(dt);
          return;
        }

        teammates.forEach(function (tm) {
          tm.x += tm.vx * dt;
          tm.y += tm.vy * dt;
          if (tm.x < tm.minX || tm.x > tm.maxX) {
            tm.vx = -tm.vx;
            tm.x = R.clamp(tm.x, tm.minX, tm.maxX);
          }
          if (tm.y < tm.minY || tm.y > tm.maxY) {
            tm.vy = -tm.vy;
            tm.y = R.clamp(tm.y, tm.minY, tm.maxY);
          }
        });

        updateOnBallDefenders(dt);
        offBallDefs.forEach(function (df) { updateOffBallDef(df, dt); });

        if (!ball.flying) {
          ball.x = player.x + 9;
          ball.y = player.y - 2;
          ball.z = 12;
          return;
        }

        var subSteps = 2;
        var subDt = dt / subSteps;
        var spin = env.getSpin();
        var is3 = Boolean(ball.shotIs3);
        var shotSkill = is3 ? env.skills.shooting3 : env.skills.shooting2;
        var activeDefs = getAllDefenders();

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
          if (s === 0 && ball.intent === 'shoot') {
            shotTrail.push({ x: ball.x, y: R.projectY(ball.y, Math.max(0, ball.z)) });
            if (shotTrail.length > 14) shotTrail.shift();
          }

          // Real bounce pass floor bounce
          if (ball.intent === 'pass' && ball.z <= 0) {
            ball.z = 0;
            if (ball.canBounce && !ball.hasBounced) {
              ball.hasBounced = true;
              ball.vz = Math.abs(ball.vz) * 0.85 + 65;
              bounceRings.push({ x: ball.x, y: ball.y, life: 1.0, color: '#38BDF8' });
              if (audio) audio.bounce();
            } else {
              ball.vz = 0;
              ball.vx *= 0.80;
              ball.vy *= 0.80;
            }
          }

          // 1. Defender Block / Deflect
          if (!env.isFinished() && !ball.scored && ball.flightTime > 0.05) {
            for (var dIdx = 0; dIdx < activeDefs.length; dIdx++) {
              var df = activeDefs[dIdx];
              if (df.beaten) continue;
              var isPassNow = ball.intent === 'pass';
              var hitR = isPassNow ? (ball.styleId === 'bounce' ? 11.5 : 14) : 12;
              if (R.dist(ball.x, ball.y, df.x, df.y) < hitR && ball.z <= 21 + df.jumpZ * 0.85 && (isPassNow || ball.flightTime < 0.44)) {
                var isPassBlock = isPassNow;
                if (isPassBlock) {
                  ball.vx = -ball.vx * 0.35 + (Math.random() - 0.5) * 35;
                  ball.vy = Math.abs(ball.vy) * 0.45 + 28;
                  ball.vz = Math.max(28, ball.vz * 0.4);
                  startJump(df, 82);
                } else {
                  startJump(df, 108);
                  ball.vx = -ball.vx * 0.35;
                  ball.vy = Math.abs(ball.vy) * 0.5 + 35;
                  ball.vz = 36;
                }
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                startScramble(
                  isPassBlock ? 'deflect' : 'block',
                  {
                    result: {
                      success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                      steal: 0, rebound: 0, drive: 0,
                      turnover: isPassBlock,
                      shotAttempt: !isPassBlock,
                      shotIs3: !isPassBlock && Boolean(ball.shotIs3),
                      ratingDelta: -0.42,
                      commentary: isPassBlock
                        ? 'Passe intercetado na linha de passe! Antecipa melhor o corte do colega!'
                        : 'ABAFÃO!! O defesa contestou o lançamento — tenta passar ou cria espaço!'
                    },
                    banner: isPassBlock ? 'INTERCETADO!' : 'ABAFÃO!',
                    color: '#DF2935'
                  },
                  isPassBlock ? 'Passe desviado! Disputa a bola...' : 'Bola bloqueada! Disputa o ressalto...'
                );
                return;
              }
            }
          }

          // 2. Teammate Pass Catch -> Animated Finish Sequence
          if (!env.isFinished() && !ball.scored && ball.intent === 'pass' && ball.flightTime > 0.08) {
            var catchR = 21 + (env.skills.passing / 99) * 10 * env.energyFactor;
            for (var tIdx = 0; tIdx < teammates.length; tIdx++) {
              var tm = teammates[tIdx];
              if (R.dist(ball.x, ball.y, tm.x, tm.y) <= catchR && ball.z < 68) {
                ball.flying = false;
                var isTrueAlley = Boolean(tm.alley && (ball.styleId === 'lob' || (!ball.hasBounced && ball.z >= 26)));
                R.spawnBurst(env.particles, tm.x, R.projectY(tm.y, ball.z), isTrueAlley ? '#F6AE2D' : '#2EAD4B', 14);
                env.setStatus(isTrueAlley ? '🔥 NO AR PARA O ALLEY-OOP!!' : 'Colega recebeu! A finalizar...');

                assistSeq = PH.createAssistSequence({
                  teammate: tm,
                  isAlleyOop: isTrueAlley,
                  isBouncePass: ball.hasBounced,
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
          }

          // 3. Glass Backboard Collision (shots only)
          var crossedF2B = prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0;
          if (ball.intent !== 'pass' && crossedF2B) {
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

          // 4. Hoop & Rim Physics (shots only)
          if (ball.intent !== 'pass' && !ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
            var rf = (R.RIM_Z - prevZ) / (ball.z - prevZ);
            var rx = prevX + (ball.x - prevX) * rf;
            var ry = prevY + (ball.y - prevY) * rf;
            var dH = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
            var swishR = 8.2 + (shotSkill / 99) * 4.2 * env.energyFactor + (env.hotHand ? 0.8 : 0);
            var rimOuterR = R.RIM_RADIUS + 5.2 + (shotSkill / 99) * 2.0;

            if (dH <= swishR) {
              ball.scored = true;
              ball.x = R.HOOP_X; ball.y = R.HOOP_Y;
              ball.vx *= 0.18; ball.vy *= 0.18; ball.vz = Math.max(ball.vz * 0.45, -80);
              netRipple = 1.0;
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 26);
              if (env.hotHand && R.spawnFlameParticles) {
                R.spawnFlameParticles(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), 18);
              }
              if (audio) audio.swish();
              if (!env.isFinished()) {
                var pts = is3 ? 3 : 2;
                var qual = ball.rimHits === 0 ? 'perfect' : 'good';
                env.finish({
                  success: true, quality: qual, points: pts,
                  made2: is3 ? 0 : 1, made3: is3 ? 1 : 0,
                  assist: 0, steal: 0, rebound: 0, drive: 0,
                  ratingDelta: (is3 ? 0.85 : 0.72) + (qual === 'perfect' ? 0.25 : 0),
                  commentary: is3
                    ? 'DECISÃO DE ESTRELA!! Triplo certeiro após ler a defesa! (+3 PTS)'
                    : 'Lançamento clínico! (+2 PTS)'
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
              startScramble(
                'miss',
                {
                  result: {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: Boolean(ball.shotIs3), ratingDelta: -0.35,
                    commentary: 'Lançamento ao lado! Disputa o ressalto.'
                  },
                  banner: 'AO LADO!',
                  color: '#DF2935'
                },
                'Lançamento ao lado! Bola solta — disputa o ressalto...'
              );
              return;
            }
          }
          if (!ball.scored && !env.isFinished() && (ball.x < -10 || ball.x > R.W + 10 || ball.y < -12 || ball.y > R.H + 12 || ball.flightTime > 2.8)) {
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0,
              turnover: ball.intent === 'pass',
              shotAttempt: ball.intent !== 'pass',
              shotIs3: ball.intent !== 'pass' && Boolean(ball.shotIs3),
              ratingDelta: -0.35,
              commentary: ball.intent === 'pass' ? 'Passe demasiado longo pela linha final!' : 'Bola fora pela linha final!'
            }, ball.intent === 'pass' ? 'PASSE FORA' : 'FORA!', '#DF2935');
            return;
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : (assistSeq ? assistSeq.getShake() : { x: 0, y: 0 });
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx, env.courtTheme);
        PH.drawBounceRings(ctx, bounceRings);
        var dunkOppDraw = getDunkOpp();
        var dunkReady = Boolean(dunkOppDraw);

        var pillTxt = doubleTeamTrap
          ? '🔥 DOUBLE TEAM!'
          : (isPnR
            ? '🧠 PICK & ROLL'
            : (isTriple ? '🎭 AMEAÇA TRIPLA' : '🧠 LÊ O ATAQUE'));
        var pillCol = '#F6AE2D';
        var curLaunch = null;
        var mCancelling = drag.active && !ball.flying && !assistSeq && !dunkSeq && !scramble && PH.isCancelZone(drag.cx - drag.sx, drag.cy - drag.sy, drag.movedDist);
        if (drag.active && !ball.flying && !assistSeq && !dunkSeq && !scramble) {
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
        if (shotTrail.length > 1 && R.drawBallTrail) {
          R.drawBallTrail(ctx, shotTrail, { hotHand: env.hotHand });
        }

        teammates.forEach(function (tm) {
          var isAimed = drag.active && aimedTeammate === tm;
          R.drawPlayerSprite(ctx, tm.x, tm.y, '#2EAD4B', tm.label, 11.5, isAimed ? '#FFFFFF' : (tm.alley ? '#F6AE2D' : '#86EFAC'), null, tm.jumpZ);
        });

        if (dunkOppDraw && DH) {
          DH.drawDunkCue(ctx, player, clockMs, dunkOppDraw.mode);
        }

        var defsToDraw = getAllDefenders();
        for (var di = 0; di < defsToDraw.length; di++) {
          var dfd = defsToDraw[di];
          var isPrimary = dfd === onBallDef;
          var isBlitz = dfd === blitzDef;
          var dfCol = (dfd.beaten || dfd.stumbleTimer > 0) ? '#991B1B' : '#DF2935';
          var dfLabel = dfd.label || (isPrimary ? 'DEF' : (isBlitz ? 'BLZ' : 'AJD'));
          R.drawPlayerSprite(
            ctx, dfd.x, dfd.y, dfCol, dfLabel, isPrimary ? 11 : 10.5,
            isBlitz ? '#FACC15' : null,
            Math.atan2(player.y - dfd.y, player.x - dfd.x),
            dfd.jumpZ
          );
        }
        R.drawPlayerSprite(ctx, player.x, player.y, '#F26419', 'TU', 12, dunkSeq ? '#FACC15' : '#F6AE2D', Math.atan2(R.HOOP_Y - player.y, R.HOOP_X - player.x), player.jumpZ);

        if (mCancelling) {
          if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
          PH.drawCancelCue(ctx, player.x, player.y);
        } else if (drag.active && drag.movedDist >= 10 && !ball.flying && !assistSeq && !dunkSeq && !scramble && curLaunch) {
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
        } else if (!ball.flying && !assistSeq && !dunkSeq && !scramble && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.82)';
          ctx.fillRect(R.W / 2 - 134, R.H - 24, 268, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(
            dunkOppDraw && dunkOppDraw.mode === 'poster'
              ? '💥 TOCA (TAP / ESPAÇO) PARA POSTERIZAR!! · ↓ LANÇAR/PASSAR'
              : (dunkReady
                ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR! · ↓ LANÇAR/PASSAR'
                : (doubleTeamTrap
                  ? 'ARRASTA: LANÇAR OU PASSAR RÁPIDO (★ / 3PT / C2)'
                  : 'ARRASTA P/ O CESTO OU COLEGA (LOB = ★ ALLEY-OOP)')),
            R.W / 2, R.H - 15
          );
        }

        var activeBall = dunkSeq ? dunkSeq.getBall() : (assistSeq ? assistSeq.getBall() : ball);
        R.drawBasketAndBall(ctx, activeBall, netRipple, backboardFlash);
        if (assistSeq) assistSeq.drawEffects(ctx);
        if (dunkSeq) dunkSeq.drawEffects(ctx);
        if (scramble && looseBall && typeof looseBall.drawScrambleEffects === 'function') {
          looseBall.drawScrambleEffects(ctx, scramble);
        }

        ctx.restore();
      },

      destroy: function () {
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', releaseAction);
        canvas.removeEventListener('pointercancel', releaseAction);
        if (dunkSeq && dunkSeq.destroy) dunkSeq.destroy();
      }
    };
  };
})(window.NSB);
