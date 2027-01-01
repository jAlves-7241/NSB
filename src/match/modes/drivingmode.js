(function (NSB) {
  'use strict';

  NSB.match.modes = NSB.match.modes || {};

  /**
   * =========================================================================
   * 1v1 ISOLATION & DRIBBLING (Skill-Driven Handles, Speed & Defender Balance!)
   * =========================================================================
   * Clean Attribute Separation:
   *   - DRIBBLING (dribQ): Crossover snap/width, cadence (cooldown), ball protection,
   *       and power to drain the defender's Balance meter on counter-moves!
   *   - SPEED (spdQ): First-step burst & blow-by running velocity when overtaking!
   *   - DEFENDER QUALITY (defQ / oppRating): Reaction delay, footwork acceleration,
   *       balance resistance & recovery rate, chase speed, and steal threat vs low handles!
   *   - ONE-TAP DUNK (dunkHelper): When unlocked (VEL >= 80 & DRIB/2PT >= 75) and
   *       alone near the rim after beating your man, TAP (or Space) to SLAM DUNK!
   */
  NSB.match.modes.driving = function (env) {
    var R = NSB.match.renderer;
    var PH = NSB.match.passHelper;
    var DH = NSB.match.dunkHelper;
    var looseBall = NSB.match.looseBall || null;
    var canvas = env.canvas;
    var ctx = env.ctx;
    var audio = env.audio;
    var dribSkill = env.skills.dribbling;
    var speedSkill = typeof env.skills.speed === 'number' ? env.skills.speed : 30;
    var shoot2Skill = env.skills.shooting2;
    var shoot3Skill = env.skills.shooting3;
    var passSkill = env.skills.passing || 30;
    var finishSkill = Math.round((shoot2Skill + dribSkill) / 2);

    var sp = env.situationParams || {};
    var cl = sp.customLayout || env.customLayout || null;
    function allowAct(k) { return !env.isActionAllowed || env.isActionAllowed(k); }
    var defSpdMult = sp.defSpeedMult || 1.0;
    var chaseMult = sp.chaseMult || 1.0;
    var isLowPost = sp.startZone === 'low_post';
    var hasHelpRead = Boolean(sp.hasHelpRead) || isLowPost;
    var hasScreener = Boolean(sp.hasScreener);
    var defenseScheme = sp.defenseScheme || (cl && cl.defenseScheme) || 'man_to_man';
    var screenCoverage = sp.screenCoverage || (cl && cl.screenCoverage) || (hasScreener ? 'drop' : 'auto');
    var helpPolicy = sp.helpPolicy || (cl && cl.helpPolicy) || 'auto';
    var screenSide = (typeof sp.screenSide === 'number' && sp.screenSide !== 0)
      ? (sp.screenSide > 0 ? 1 : -1)
      : (sp.screenSide === 'left' ? -1 : (sp.screenSide === 'right' ? 1 : (Math.random() < 0.5 ? -1 : 1)));
    var hasExternalShotClock = Boolean(env.shotClock);

    // Normalized attribute factors (0..1) + nonlinear elite defender ceiling (ramps hard at OVR 78-88!)
    var dribQ = R.clamp((dribSkill - 20) / 79, 0, 1);
    var spdQ = R.clamp((speedSkill - 20) / 79, 0, 1);
    var defQ = R.clamp((env.oppRating - 50) / 38, 0, 1);
    var eliteDef = Math.pow(defQ, 1.55);
    var skillDiff = dribSkill - env.oppRating;

    // Varied 1v1 isolation start spots (Top of Key, Left Wing, Right Wing)
    var isoSpots = [
      { rx: 170, ry: 244, weakSide: Math.random() < 0.5 ? -1 : 1 },
      { rx: 86, ry: 218, weakSide: 1 },
      { rx: 254, ry: 218, weakSide: -1 }
    ];
    var postSide = (sp.postSide === 'right' || sp.postSide === 1) ? 1 : ((sp.postSide === 'left' || sp.postSide === -1) ? -1 : (Math.random() < 0.5 ? -1 : 1));
    var pick = isLowPost
      ? { rx: postSide < 0 ? 94 : 246, ry: 118, weakSide: -postSide }
      : isoSpots[Math.floor(Math.random() * isoSpots.length)];

    var initAng = Math.atan2(R.HOOP_Y - pick.ry, R.HOOP_X - pick.rx);
    var initGap = typeof sp.guardGap === 'number' ? sp.guardGap : (isLowPost ? 24 : (38 - defQ * 4));
    var isoMinX = isLowPost ? 64 : 32;
    var isoMaxX = isLowPost ? R.W - 64 : R.W - 32;
    var isoMinY = isLowPost ? 84 : 184;
    var isoMaxY = isLowPost ? 178 : 256;
    var guardMinY = isLowPost ? R.HOOP_Y + 20 : R.HOOP_Y + 34;
    var guardMaxY = isLowPost ? 200 : 236;

    // Optional Weakside Corner/Wing Teammate + Help Defender (Drive & Kick / Charge Read!)
    var cornerSide = pick.weakSide; // -1 = Left Corner, +1 = Right Corner
    var cornerTm = null;
    if (isLowPost) {
      cornerTm = {
        label: '3PT',
        x: postSide < 0 ? 38 : R.W - 38,
        y: 104,
        vx: 0,
        vy: 0,
        alley: false,
        jumpZ: 0,
        jumpVel: 0
      };
    } else if (hasHelpRead || hasScreener) {
      var cornerWingX = hasScreener
        ? (screenSide > 0 ? 34 : R.W - 34)
        : (cornerSide > 0 ? R.W - 34 : 34);
      cornerTm = {
        label: '3PT',
        x: cornerWingX,
        y: 84,
        vx: 0,
        vy: 0,
        alley: false,
        jumpZ: 0,
        jumpVel: 0
      };
    }

    var helpRoll = Math.random();
    // Stunt fake frequency scales with defender quality (weak help rarely stunts ~14%; elite help stunts ~36%!)
    var stuntProb = R.clamp(0.14 + defQ * 0.22, 0.12, 0.38);
    var commitProb = 0.46;
    var helpPlan = helpRoll < commitProb ? 'commit_charge' : (helpRoll < (commitProb + stuntProb) ? 'stunt_fake' : 'stay_shooter');
    var helpHomeX = R.HOOP_X + cornerSide * 54;
    var helpHomeY = 108;
    var helpDef = hasHelpRead ? {
      x: helpHomeX,
      y: helpHomeY,
      homeX: helpHomeX,
      homeY: helpHomeY,
      plantX: R.HOOP_X,
      plantY: R.HOOP_Y + 34,
      jumpZ: 0,
      jumpVel: 0,
      plan: helpPlan, // 'commit_charge' | 'stay_shooter' | 'stunt_fake'
      phase: 'idle',  // 'idle' | 'stunting' | 'committed' | 'staying'
      phaseTimer: 0,
      stuntDur: R.clamp((0.46 - defQ * 0.14 - eliteDef * 0.08) / Math.sqrt(defSpdMult), 0.24, 0.48),
      planted: false
    } : null;

    var runner = {
      x: pick.rx,
      y: pick.ry,
      vx: 0,
      vy: 0,
      dribblePhase: 0,
      jumpZ: 0,
      jumpVel: 0,
      crossTimer: 0,
      crossCooldown: 0,
      crossDir: 0,
      lastCrossDir: 0,
      lastCrossAge: 9.0,
      crossCount: 0,
      brokeAnkles: false
    };

    var guard = {
      label: 'DEF',
      x: pick.rx + Math.cos(initAng) * initGap,
      y: pick.ry + Math.sin(initAng) * initGap,
      vx: 0,
      vy: 0,
      targetX: pick.rx + Math.cos(initAng) * initGap,
      targetY: pick.ry + Math.sin(initAng) * initGap,
      reactTimer: 0,
      balance: 100, // hidden internal stability; expressed visually through movement/lean (no health bar!)
      balRegenDelay: 0,
      stumbleTimer: 0,
      stumbleDirX: 0,
      stumbleDirY: 0,
      avoidFoulTimer: 0, // defender pulls back hands to avoid committing a cheap trailing foul
      postBumpTimer: 0,  // defender recovering/closing out cautiously after being bumped back
      jumpZ: 0,
      jumpVel: 0,
      beaten: false
    };

    // Physical screener + screen defender (Pick & Roll coverage)
    var screener = null;
    var screenDef = null;
    var spawnTaken = [
      { x: runner.x, y: runner.y },
      { x: guard.x, y: guard.y }
    ];
    if (cornerTm) spawnTaken.push({ x: cornerTm.x, y: cornerTm.y });
    if (helpDef) spawnTaken.push({ x: helpDef.x, y: helpDef.y });

    if (hasScreener) {
      var scrAng = Math.atan2(R.HOOP_Y - runner.y, R.HOOP_X - runner.x);
      var scrUx = Math.cos(scrAng);
      var scrUy = Math.sin(scrAng);
      var scrPx = -scrUy;
      var scrPy = scrUx;
      var scrSpot = R.findClearSpot(
        runner.x + scrUx * 26 + scrPx * screenSide * 24,
        runner.y + scrUy * 26 + scrPy * screenSide * 24,
        spawnTaken,
        { minX: 30, maxX: R.W - 30, minY: R.HOOP_Y + 26, maxY: R.HALFCOURT_Y - 20, minDist: 28 }
      );
      screener = {
        label: 'SCR',
        x: scrSpot.x,
        y: scrSpot.y,
        vx: 0,
        vy: 0,
        alley: false,
        rolling: false,
        rollTargetX: R.clamp(R.HOOP_X + screenSide * 18, R.HOOP_X - 34, R.HOOP_X + 34),
        rollTargetY: R.clamp(R.HOOP_Y + 38, R.HOOP_Y + 28, 128),
        jumpZ: 0,
        jumpVel: 0
      };
      spawnTaken.push({ x: screener.x, y: screener.y });

      var bigSpot = R.findClearSpot(
        screener.x + scrUx * 32,
        screener.y + scrUy * 32,
        spawnTaken,
        { minX: 30, maxX: R.W - 30, minY: R.HOOP_Y + 24, maxY: R.HALFCOURT_Y - 20, minDist: 29 }
      );
      screenDef = {
        label: 'BIG',
        coverage: screenCoverage,
        x: bigSpot.x,
        y: bigSpot.y,
        vx: 0,
        vy: 0,
        jumpZ: 0,
        jumpVel: 0
      };
      spawnTaken.push({ x: screenDef.x, y: screenDef.y });
    }

    function extraCountOf(raw) {
      if (Array.isArray(raw)) return raw.length;
      if (typeof raw === 'number' && raw > 0) return Math.floor(raw);
      if (raw === true) return 1;
      return 0;
    }

    var extraTeammates = [];
    var extraDefenders = [];
    var usedTmLabels = {};
    if (cornerTm) usedTmLabels[cornerTm.label] = true;
    if (screener) usedTmLabels[screener.label] = true;

    function makeExtraTeammate(x, y, halfW, minY, maxY, label, vx, vy, alley) {
      var clampedMinY = R.clamp(Math.min(minY, y - 10), 68, R.HALFCOURT_Y - 24);
      var clampedMaxY = R.clamp(Math.max(maxY, y + 10), clampedMinY + 12, R.HALFCOURT_Y - 18);
      return {
        label: label, x: x, y: y, vx: vx || 0, vy: vy || -10,
        minX: R.clamp(x - halfW, 24, R.W - 24),
        maxX: R.clamp(x + halfW, 24, R.W - 24),
        minY: clampedMinY, maxY: clampedMaxY, alley: Boolean(alley),
        jumpZ: 0, jumpVel: 0
      };
    }

    if (isLowPost) {
      var cutStartX = postSide < 0 ? 252 : 88;
      var cutDir = postSide < 0 ? -1 : 1;
      var cutSpot = R.findClearSpot(cutStartX, 134, spawnTaken, {
        minX: 34, maxX: R.W - 34, minY: 78, maxY: 162, minDist: 36
      });
      var cutterTm = {
        label: '★', x: cutSpot.x, y: cutSpot.y,
        vx: cutDir * 24, vy: -10,
        minX: postSide < 0 ? 186 : 64,
        maxX: postSide < 0 ? 276 : 154,
        minY: 78, maxY: 148, alley: true,
        jumpZ: 0, jumpVel: 0
      };
      usedTmLabels[cutterTm.label] = true;
      extraTeammates.push(cutterTm);
      spawnTaken.push({ x: cutterTm.x, y: cutterTm.y });
    }

    var extraOffRaw = sp.extraOffense;
    var extraOffWant = Math.min(extraCountOf(extraOffRaw), 3);
    if (extraOffWant > 0) {
      var labelPool = ['C2', '3PT', 'C3', 'C4'];
      var weak = runner.x >= R.HOOP_X ? -1 : 1;
      var cornerLeft = 34;
      var cornerRight = Math.max(54, R.W - 34);
      var wingLeft = 52;
      var wingRight = Math.max(74, R.W - 52);
      // Full 5-out perimeter pool so extras never collide with cornerTm or runner!
      var tmSpots = [
        { x: weak < 0 ? cornerRight : cornerLeft, y: 86, vx: 0, vy: -8, halfW: 10, minY: 72, maxY: 112 },
        { x: weak < 0 ? cornerLeft : cornerRight, y: 88, vx: 0, vy: -8, halfW: 10, minY: 72, maxY: 114 },
        { x: weak < 0 ? wingLeft : wingRight, y: 174, vx: weak < 0 ? 8 : -8, vy: -10, halfW: 14, minY: 152, maxY: 200 },
        { x: weak < 0 ? wingRight : wingLeft, y: 176, vx: weak < 0 ? -8 : 8, vy: -10, halfW: 14, minY: 154, maxY: 202 },
        { x: weak < 0 ? 116 : 224, y: 232, vx: 0, vy: -8, halfW: 14, minY: 214, maxY: 252 }
      ];
      for (var eo = 0; eo < extraOffWant; eo++) {
        var entryO = Array.isArray(extraOffRaw) ? extraOffRaw[eo] : null;
        // Pick the first candidate spot that is comfortably clear of all existing players
        var spotTm = tmSpots[eo % tmSpots.length];
        if (!(entryO && typeof entryO === 'object' && typeof entryO.x === 'number')) {
          var bestCand = null;
          var bestClear = -1;
          for (var si = 0; si < tmSpots.length; si++) {
            var cand = tmSpots[si];
            var minC = 9999;
            for (var ti = 0; ti < spawnTaken.length; ti++) {
              var dC = R.dist(cand.x, cand.y, spawnTaken[ti].x, spawnTaken[ti].y);
              if (dC < minC) minC = dC;
            }
            if (minC >= 46) { bestCand = cand; break; }
            if (minC > bestClear) { bestClear = minC; bestCand = cand; }
          }
          if (bestCand) spotTm = bestCand;
        }
        var tmLbl = null;
        if (typeof entryO === 'string') tmLbl = entryO;
        else if (entryO && typeof entryO === 'object' && entryO.label) tmLbl = entryO.label;
        if (!tmLbl) {
          for (var li = 0; li < labelPool.length; li++) {
            if (!usedTmLabels[labelPool[li]]) { tmLbl = labelPool[li]; break; }
          }
        }
        if (!tmLbl) tmLbl = 'C' + (eo + 2);
        if (usedTmLabels[tmLbl]) tmLbl = 'C' + (eo + 4);
        usedTmLabels[tmLbl] = true;
        var rawEx = entryO && typeof entryO === 'object' && typeof entryO.x === 'number' ? entryO.x : spotTm.x;
        var rawEy = entryO && typeof entryO === 'object' && typeof entryO.y === 'number' ? entryO.y : spotTm.y;
        var clearOff = R.findClearSpot(rawEx, rawEy, spawnTaken, {
          minX: 28, maxX: R.W - 28, minY: 70, maxY: R.HALFCOURT_Y - 22, minDist: 42
        });
        var etm = makeExtraTeammate(
          clearOff.x, clearOff.y,
          entryO && typeof entryO === 'object' && typeof entryO.halfW === 'number' ? entryO.halfW : spotTm.halfW,
          clearOff.y - 14, clearOff.y + 14, tmLbl,
          entryO && typeof entryO === 'object' && typeof entryO.vx === 'number' ? entryO.vx : spotTm.vx,
          entryO && typeof entryO === 'object' && typeof entryO.vy === 'number' ? entryO.vy : spotTm.vy,
          entryO && typeof entryO === 'object' ? entryO.alley : false
        );
        extraTeammates.push(etm);
        spawnTaken.push({ x: etm.x, y: etm.y });
      }
    }

    var extraDefRaw = sp.extraDefense;
    var extraDefWant = Math.min(extraCountOf(extraDefRaw), 3);
    if (isLowPost && extraDefWant < 1) extraDefWant = 1;
    if (extraDefWant > 0) {
      // Match extra defenders primarily to extra teammates (leaving cornerTm to helpDef when present)
      var defAnchors = extraTeammates.length ? extraTeammates.slice() : (cornerTm ? [cornerTm] : []);
      for (var edi = 0; edi < extraDefWant; edi++) {
        var entryD = Array.isArray(extraDefRaw) ? extraDefRaw[edi] : null;
        if (entryD === undefined) entryD = null;
        var dAnch = defAnchors.length ? defAnchors[edi % defAnchors.length] : null;
        var dLabel = entryD && typeof entryD === 'object' && entryD.label ? entryD.label : ('D' + (edi + 2));
        var dhx = dAnch ? (R.HOOP_X - dAnch.x) : 0;
        var dhy = dAnch ? (R.HOOP_Y - dAnch.y) : 0;
        var dhl = Math.max(1, Math.hypot(dhx, dhy));
        var dOffX = dAnch ? (dhx / dhl) * 32 : 0;
        var dOffY = dAnch ? (dhy / dhl) * 32 : 0;
        var rawDx = entryD && typeof entryD === 'object' && typeof entryD.x === 'number'
          ? entryD.x : (dAnch ? dAnch.x + dOffX : R.HOOP_X + (edi % 2 === 0 ? -52 : 52));
        var rawDy = entryD && typeof entryD === 'object' && typeof entryD.y === 'number'
          ? entryD.y : (dAnch ? dAnch.y + dOffY : 146);
        var clearDef = R.findClearSpot(rawDx, rawDy, spawnTaken, {
          minX: 26, maxX: R.W - 26, minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 18, minDist: 30
        });
        if (dAnch) {
          dOffX = clearDef.x - dAnch.x;
          dOffY = clearDef.y - dAnch.y;
        }
        extraDefenders.push({
          label: dLabel, x: clearDef.x, y: clearDef.y, baseX: clearDef.x, baseY: clearDef.y,
          anchorTm: entryD && typeof entryD === 'object' && (typeof entryD.x === 'number' || typeof entryD.y === 'number') ? null : dAnch,
          offX: dOffX, offY: dOffY,
          phase: Math.random() * Math.PI * 2,
          speed: (1.25 + edi * 0.12 + (env.oppRating - 50) * 0.015) * (sp.helpSpeedMult || 1.0),
          rangeX: 5 + (edi % 2), rangeY: 3 + (edi % 2),
          amp: 6, jumpZ: 0, jumpVel: 0
        });
        spawnTaken.push({ x: clearDef.x, y: clearDef.y });
      }
    }

    if (cl && cl.player && typeof cl.player.x === 'number' && typeof cl.player.y === 'number') {
      runner.x = R.clamp(cl.player.x, 26, R.W - 26);
      runner.y = R.clamp(cl.player.y, R.HOOP_Y + 24, R.HALFCOURT_Y - 14);
      isoMinX = Math.min(isoMinX, runner.x - 16);
      isoMaxX = Math.max(isoMaxX, runner.x + 16);
      isoMinY = Math.min(isoMinY, runner.y - 24);
      isoMaxY = Math.max(isoMaxY, runner.y + 24);
    }
    if (cl && (Array.isArray(cl.offense) || Array.isArray(cl.defense))) {
      cornerTm = null;
      screener = null;
      screenDef = null;
      helpDef = null;
      extraTeammates = [];
      extraDefenders = [];
      (cl.offense || []).forEach(function (o, idx) {
        var ox = R.clamp(o.x, 24, R.W - 24);
        var oy = R.clamp(o.y, R.BASELINE_Y + 18, R.HALFCOURT_Y - 14);
        if (o.role === 'screener' && !screener) {
          var rollEnd = (Array.isArray(o.waypoints) && o.waypoints.length) ? o.waypoints[o.waypoints.length - 1] : { x: R.HOOP_X, y: R.HOOP_Y + 38 };
          screener = {
            label: o.label || 'SCR', x: ox, y: oy, vx: 0, vy: 0,
            alley: Boolean(o.alley), rolling: false,
            rollTargetX: R.clamp(rollEnd.x, 30, R.W - 30),
            rollTargetY: R.clamp(rollEnd.y, R.HOOP_Y + 24, R.HALFCOURT_Y - 18),
            jumpZ: 0, jumpVel: 0
          };
          if (R.attachScript) R.attachScript(screener, o);
        } else {
          var tm = {
            label: o.label || (o.alley ? '★' : ('C' + (idx + 1))),
            x: ox, y: oy, vx: 0, vy: 0,
            minX: 24, maxX: R.W - 24, minY: R.BASELINE_Y + 18, maxY: R.HALFCOURT_Y - 14,
            alley: Boolean(o.alley), jumpZ: 0, jumpVel: 0
          };
          if (R.attachScript) R.attachScript(tm, o);
          if (!cornerTm && (o.label === '3PT' || o.role === 'spacer')) cornerTm = tm;
          else extraTeammates.push(tm);
        }
      });
      var clDefs = cl.defense || [];
      var assignedGuard = false;
      clDefs.forEach(function (d, idx) {
        var dx = R.clamp(d.x, 24, R.W - 24);
        var dy = R.clamp(d.y, R.HOOP_Y + 18, R.HALFCOURT_Y - 14);
        if (!assignedGuard && (d.role === 'onball' || idx === 0)) {
          assignedGuard = true;
          guard.x = dx; guard.y = dy;
          guard.targetX = dx; guard.targetY = dy;
          if (R.attachScript) R.attachScript(guard, d);
        } else if (d.role === 'help' && !helpDef) {
          helpDef = {
            x: dx, y: dy, homeX: dx, homeY: dy,
            plantX: R.HOOP_X, plantY: R.HOOP_Y + 34,
            jumpZ: 0, jumpVel: 0,
            plan: helpPlan, phase: 'idle', phaseTimer: 0,
            stuntDur: 0.36, planted: false
          };
          if (R.attachScript) R.attachScript(helpDef, d);
        } else if ((d.role === 'drop' || d.role === 'hedge') && !screenDef) {
          screenDef = {
            label: d.label || 'BIG', coverage: d.role === 'hedge' ? 'hedge' : 'drop',
            x: dx, y: dy, vx: 0, vy: 0, jumpZ: 0, jumpVel: 0
          };
          if (R.attachScript) R.attachScript(screenDef, d);
        } else {
          var ed = {
            label: d.label || ('D' + (idx + 1)), x: dx, y: dy, baseX: dx, baseY: dy,
            anchorTm: null, offX: 0, offY: 0, phase: idx * 1.2,
            speed: 1.3, rangeX: 5, rangeY: 3, amp: 5, jumpZ: 0, jumpVel: 0
          };
          if (R.attachScript) R.attachScript(ed, d);
          extraDefenders.push(ed);
        }
      });
    }

    function ensureGuardFields(d) {
      if (!d) return d;
      if (typeof d.vx !== 'number') d.vx = 0;
      if (typeof d.vy !== 'number') d.vy = 0;
      if (typeof d.targetX !== 'number') d.targetX = d.x;
      if (typeof d.targetY !== 'number') d.targetY = d.y;
      if (typeof d.reactTimer !== 'number') d.reactTimer = 0;
      if (typeof d.balance !== 'number') d.balance = 100;
      if (typeof d.balRegenDelay !== 'number') d.balRegenDelay = 0;
      if (typeof d.stumbleTimer !== 'number') d.stumbleTimer = 0;
      if (typeof d.stumbleDirX !== 'number') d.stumbleDirX = 0;
      if (typeof d.stumbleDirY !== 'number') d.stumbleDirY = 0;
      if (typeof d.avoidFoulTimer !== 'number') d.avoidFoulTimer = 0;
      if (typeof d.postBumpTimer !== 'number') d.postBumpTimer = 0;
      if (typeof d.beaten !== 'boolean') d.beaten = false;
      return d;
    }

    ensureGuardFields(guard);
    ensureGuardFields(helpDef);
    ensureGuardFields(screenDef);
    for (var gfi = 0; gfi < extraDefenders.length; gfi++) ensureGuardFields(extraDefenders[gfi]);

    function enforceCourtSpacing(pinRunner) {
      if (!R.resolvePlayerSpacing) return;
      var actors = [
        { ref: runner, r: 12, pinned: Boolean(pinRunner) },
        { ref: guard, r: 11, pinned: false }
      ];
      if (helpDef && helpDef !== guard) actors.push({ ref: helpDef, r: 11, pinned: Boolean(helpDef.planted) });
      if (screener) actors.push({ ref: screener, r: 11.5, pinned: Boolean(!screener.rolling) });
      if (screenDef && screenDef !== guard) actors.push({ ref: screenDef, r: 11, pinned: false });
      if (cornerTm) actors.push({ ref: cornerTm, r: 11.5, pinned: true });
      for (var ti = 0; ti < extraTeammates.length; ti++) {
        actors.push({ ref: extraTeammates[ti], r: 11.5, pinned: false });
      }
      for (var di = 0; di < extraDefenders.length; di++) {
        if (extraDefenders[di] !== guard) actors.push({ ref: extraDefenders[di], r: 10.5, pinned: false });
      }
      R.resolvePlayerSpacing(actors, {
        passes: 2,
        pad: 2.2,
        minDist: 24.5,
        minX: 24,
        maxX: R.W - 24,
        minY: R.BASELINE_Y + 18,
        maxY: R.HALFCOURT_Y - 14
      });
    }
    enforceCourtSpacing(true);

    var allTeammates = [];
    function refreshAllTeammates() {
      allTeammates.length = 0;
      if (cornerTm) allTeammates.push(cornerTm);
      if (screener && screener.rolling) allTeammates.push(screener);
      for (var i = 0; i < extraTeammates.length && allTeammates.length < 4; i++) {
        allTeammates.push(extraTeammates[i]);
      }
      return allTeammates;
    }

    function getAllDefenders() {
      var list = [];
      function addUnique(d) {
        if (d && list.indexOf(d) === -1) list.push(d);
      }
      addUnique(guard);
      addUnique(helpDef);
      addUnique(screenDef);
      for (var i = 0; i < extraDefenders.length; i++) addUnique(extraDefenders[i]);
      return list;
    }

    var defAI = (NSB.match.defenseAI && typeof NSB.match.defenseAI.createTeamDefense === 'function')
      ? NSB.match.defenseAI.createTeamDefense({
        R: R,
        scheme: defenseScheme,
        screenCoverage: screenCoverage,
        helpPolicy: helpPolicy,
        oppRating: env.oppRating,
        defSpeedMult: defSpdMult,
        helpSpeedMult: sp.helpSpeedMult || defSpdMult,
        chaseMult: chaseMult,
        guardGap: typeof sp.guardGap === 'number' ? sp.guardGap : null,
        skillDiff: skillDiff,
        playerSkills: env.skills,
        hotHand: Boolean(env.hotHand),
        mode: 'driving',
        isoMinX: isoMinX,
        isoMaxX: isoMaxX,
        guardMinY: guardMinY,
        guardMaxY: guardMaxY,
        onPlant: function () {
          if (audio && audio.click) audio.click();
        },
        onSwitch: function (refA, refB, defA, defB) {
          // Seamless atomic switch: update live on-ball guard ref so 1v1 physics track the switched defender!
          var newGuard = (defA && defA.role === 'onball') ? refA : ((defB && defB.role === 'onball') ? refB : null);
          if (newGuard && newGuard !== guard) {
            var oldGuard = guard;
            ensureGuardFields(newGuard);
            if (screenDef === newGuard) screenDef = oldGuard;
            else if (helpDef === newGuard) helpDef = oldGuard;
            else {
              var exIdx = extraDefenders.indexOf(newGuard);
              if (exIdx !== -1) extraDefenders[exIdx] = oldGuard;
            }
            guard = newGuard;
            guard.beaten = false;
            guard.stumbleTimer = 0;
            guard.targetX = guard.x;
            guard.targetY = guard.y;
          }
        }
      })
      : null;

    function buildDefenseRoster() {
      var list = [];
      function pushDef(ref, id, role) {
        if (!ref) return;
        for (var i = 0; i < list.length; i++) {
          if (list[i].ref === ref) return;
        }
        list.push({ id: id, ref: ref, role: role, r: role === 'roam' ? 10.5 : 11 });
      }
      pushDef(guard, 'def_guard', 'onball');
      pushDef(helpDef, 'def_help', 'help');
      pushDef(screenDef, 'def_big', screenCoverage === 'hedge' ? 'hedge' : 'drop');
      for (var i = 0; i < extraDefenders.length; i++) {
        pushDef(extraDefenders[i], 'def_ex_' + i, 'roam');
      }
      return list;
    }

    function buildOffenseRoster() {
      var list = [{ id: 'off_runner', ref: runner, role: 'ballhandler', isBallHandler: true, r: 12 }];
      if (cornerTm) list.push({ id: 'off_corner', ref: cornerTm, role: 'spacer', isBallHandler: false, r: 11.5 });
      if (screener) list.push({ id: 'off_screener', ref: screener, role: 'screener', rolling: Boolean(screener.rolling), isBallHandler: false, r: 11.5 });
      for (var i = 0; i < extraTeammates.length; i++) {
        list.push({ id: 'off_ex_' + i, ref: extraTeammates[i], role: 'cutter', isBallHandler: false, r: 11.5 });
      }
      return list;
    }

    function stepTeamDefense(stepDt, extraOpts) {
      if (!defAI) return null;
      extraOpts = extraOpts || {};
      return defAI.update(stepDt, {
        defenders: buildDefenseRoster(),
        offense: buildOffenseRoster(),
        ball: ball,
        isDriving: state === 'driving',
        onBallBeaten: Boolean(guard.beaten || guard.stumbleTimer > 0),
        stallingAtRim: Boolean(extraOpts.stallingAtRim),
        rimStallTimer: rimStallTimer,
        screenUseWindow: screenUseWindow,
        isAiming: Boolean(drag.active && drag.mode === 'shoot'),
        dribbled: Boolean(runner.crossCount > 0),
        runnerCrossing: Boolean(runner.crossTimer > 0),
        stumbleSlideDt: extraOpts.stumbleSlideDt,
        scriptEvents: getScriptEvents(),
        minX: 24,
        maxX: R.W - 24,
        minY: typeof extraOpts.minY === 'number' ? extraOpts.minY : (R.HOOP_Y + 18),
        maxY: typeof extraOpts.maxY === 'number' ? extraOpts.maxY : (R.HALFCOURT_Y - 14)
      });
    }

    var state = 'iso'; // 'iso' | 'driving' | 'bump_recoil' | 'charge_impact' | 'ball_flight' | 'dunking'
    var driveStartedWalled = false;
    var driveElapsed = 0;
    var rimStallTimer = 0;
    var bumpResetCount = 0;
    var bumpRecoil = null; // animated shoulder-bump recoil & step-back hop
    var chargeSeq = null;  // animated charge collision (defender falls back, ball pops loose!)
    var bumpShakeTimer = 0;
    var bumpShakeDur = 0.14;
    var bumpStepbackTimer = 0; // tracks active post-bump step-back reward window
    var shotClock = hasHelpRead ? 8.2 : 7.5;
    var clockMs = 0;
    var dunkSeq = null;
    var assistSeq = null;
    var scramble = null;
    var bounceRings = [];
    var passTrail = [];
    var shotTrail = [];
    var screenUseWindow = 0;
    var squeakBlowByDone = false;
    // Separation Pocket (brief tactical slow-mo & shooting margin when creating space off the dribble!)
    var spacePocketTimer = 0;
    var spacePocketMax = 0.6;
    var crossPocketGranted = false;
    var drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, startTime: 0, movedDist: 0, mode: 'undecided' };

    var ball = {
      x: runner.x + 10, y: runner.y - 3, z: 10,
      vx: 0, vy: 0, vz: 0, spin: 0,
      flying: false, scored: false, banked: false, rimHits: 0, floorBounces: 0,
      flightTime: 0, shotIs3: false, shotFromDrive: false, shotInSpacePocket: false, shotFromBump: false,
      intent: 'shoot', styleId: 'shoot', gravityMult: 1.0, canBounce: false, hasBounced: false
    };

    var netRipple = 0;
    var backboardFlash = 0;
    var foulFlash = 0;
    var feedbackText = '';
    var feedbackColor = '#F6AE2D';
    var feedbackTimer = 0;
    var crossRings = [];

    function showFeedback(txt, col, dur) {
      feedbackText = txt;
      feedbackColor = col || '#F6AE2D';
      feedbackTimer = dur || 0.9;
    }

    function activateScreenRoll() {
      if (!screener || screener.rolling) return;
      screener.rolling = true;
      screener.label = '★';
      screener.alley = true;
      screener.rollTargetX = R.clamp(R.HOOP_X + screenSide * 14, R.HOOP_X - 30, R.HOOP_X + 30);
      screener.rollTargetY = R.clamp(R.HOOP_Y + 36, R.HOOP_Y + 26, 128);
    }

    function checkScreenClip() {
      if (!screener || screener.rolling || screenUseWindow <= 0 || guard.stumbleTimer > 0) return;
      if (R.dist(guard.x, guard.y, screener.x, screener.y) > 29) return;
      guard.stumbleTimer = Math.max(guard.stumbleTimer, 0.55);
      guard.balance = Math.min(guard.balance, 32);
      guard.postBumpTimer = 0;
      guard.balRegenDelay = Math.max(guard.balRegenDelay, 0.45);
      audio && audio.squeak && audio.squeak();
      if (env.triggerShake) env.triggerShake(2.4, 0.11);
      showFeedback('BLOQUEIO!', '#F6AE2D', 0.82);
      if (env.setPadCue) env.setPadCue('stumble', 'BLOQUEIO! PASSA AO ★ OU ATACA O ARO!');
      activateScreenRoll();
    }

    function updateScreener(dt) {
      if (!screener) return;
      if (screener.rolling) {
        var rdx = screener.rollTargetX - screener.x;
        var rdy = screener.rollTargetY - screener.y;
        var rd = Math.hypot(rdx, rdy);
        if (rd > 1) {
          var rSpd = 128 + speedSkill * 0.5;
          var rStep = Math.min(rd, rSpd * dt);
          screener.x = R.clamp(screener.x + (rdx / rd) * rStep, 26, R.W - 26);
          screener.y = R.clamp(screener.y + (rdy / rd) * rStep, R.HOOP_Y + 18, R.HALFCOURT_Y - 16);
        }
      } else {
        // Hold the screen cleanly on the ball-handler's hip (outside personal space) until used.
        var sAng = Math.atan2(R.HOOP_Y - runner.y, R.HOOP_X - runner.x);
        var sUx = Math.cos(sAng);
        var sUy = Math.sin(sAng);
        var sPx = -sUy;
        var sPy = sUx;
        var hipX = R.clamp(runner.x + sUx * 26 + sPx * screenSide * 24, 30, R.W - 30);
        var hipY = R.clamp(runner.y + sUy * 26 + sPy * screenSide * 24, R.HOOP_Y + 24, R.HALFCOURT_Y - 18);
        var followK = Math.min(1, dt * 8);
        screener.x += (hipX - screener.x) * followK;
        screener.y += (hipY - screener.y) * followK;
      }
    }

    function updateScreenDef(dt) {
      if (!screenDef) return;
      if (screenDef._script && R.stepScriptedActor && R.stepScriptedActor(screenDef, dt, { minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 16, events: getScriptEvents() })) {
        return;
      }
      var tx, ty, spd;
      if (screenDef.coverage === 'hedge') {
        // Hedge cleanly outside guard & runner (never stacking onto guard!)
        var hAng = Math.atan2(R.HOOP_Y - runner.y, R.HOOP_X - runner.x);
        var hUx = Math.cos(hAng);
        var hUy = Math.sin(hAng);
        var hPx = -hUy;
        var hPy = hUx;
        tx = R.clamp(runner.x + hUx * 34 + hPx * screenSide * 26, 32, R.W - 32);
        ty = R.clamp(runner.y + hUy * 34 + hPy * screenSide * 26, R.HOOP_Y + 26, R.HALFCOURT_Y - 18);
        spd = 132 + defQ * 46;
      } else {
        tx = R.clamp(R.HOOP_X + (runner.x < R.HOOP_X ? 18 : -18), 76, R.W - 76);
        ty = R.clamp(126 + Math.sin(clockMs * 0.004) * 6, 118, 134);
        spd = 96;
      }
      var dx = tx - screenDef.x;
      var dy = ty - screenDef.y;
      var d = Math.hypot(dx, dy);
      if (d > 1) {
        var step = Math.min(d, spd * dt);
        screenDef.x = R.clamp(screenDef.x + (dx / d) * step, 28, R.W - 28);
        screenDef.y = R.clamp(screenDef.y + (dy / d) * step, R.HOOP_Y + 22, R.HALFCOURT_Y - 16);
      }
    }

    function getScriptEvents() {
      return {
        aiming: Boolean(drag.active && drag.mode === 'shoot'),
        released: Boolean(ball.flying),
        dribbled: Boolean(runner.crossCount > 0),
        driving: Boolean(state === 'driving'),
        player: runner
      };
    }

    function updateExtraTeammates(dt, skipTm) {
      var evs = getScriptEvents();
      if (cornerTm && cornerTm !== skipTm && cornerTm._script && R.stepScriptedActor) {
        R.stepScriptedActor(cornerTm, dt, { minY: R.BASELINE_Y + 18, maxY: R.HALFCOURT_Y - 14, events: evs });
      }
      for (var i = 0; i < extraTeammates.length; i++) {
        var tm = extraTeammates[i];
        if (tm === skipTm) continue;
        if (tm._script && R.stepScriptedActor && R.stepScriptedActor(tm, dt, { minY: R.BASELINE_Y + 18, maxY: R.HALFCOURT_Y - 14, events: evs })) {
          continue;
        }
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
      }
    }

    function updateExtraDefenders(dt) {
      var evs = getScriptEvents();
      if (helpDef && helpDef._script && R.stepScriptedActor) {
        helpDef._scriptActive = R.stepScriptedActor(helpDef, dt, { minY: R.HOOP_Y + 20, maxY: R.HALFCOURT_Y - 14, events: evs });
      }
      for (var i = 0; i < extraDefenders.length; i++) {
        var df = extraDefenders[i];
        if (df._script && R.stepScriptedActor && R.stepScriptedActor(df, dt, { minY: R.HOOP_Y + 18, maxY: R.HALFCOURT_Y - 12, events: evs })) {
          continue;
        }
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
        ty += Math.cos(df.phase * 0.85) * (df.rangeY || 8);
        var k = Math.min(1, dt * 4.2);
        df.x += (tx - df.x) * k;
        df.y += (ty - df.y) * k;
        df.x = R.clamp(df.x, 20, R.W - 20);
        df.y = R.clamp(df.y, R.HOOP_Y + 18, R.HALFCOURT_Y - 12);
      }
    }

    // ---------------------------------------------------------------------
    // Loose-ball scramble (missed shots, blocks, charge fumbles, deflections)
    // ---------------------------------------------------------------------
    function getChaseActors() {
      var actors = [
        { ref: runner, speed: 126, team: 'off', label: 'TU' },
        { ref: guard, speed: 110, team: 'def', label: 'DEF' }
      ];
      if (helpDef) actors.push({ ref: helpDef, speed: 102, team: 'def', label: 'AJD' });
      if (screenDef) actors.push({ ref: screenDef, speed: 104, team: 'def', label: 'BIG' });
      for (var i = 0; i < extraDefenders.length; i++) {
        actors.push({ ref: extraDefenders[i], speed: 100, team: 'def', label: extraDefenders[i].label });
      }
      if (cornerTm) actors.push({ ref: cornerTm, speed: 108, team: 'off', label: cornerTm.label });
      if (screener) actors.push({ ref: screener, speed: 108, team: 'off', label: screener.label });
      for (var j = 0; j < extraTeammates.length; j++) {
        actors.push({ ref: extraTeammates[j], speed: 108, team: 'off', label: extraTeammates[j].label });
      }
      return actors;
    }

    function startLooseBallScramble(kind, payload, statusText) {
      if (scramble || env.isFinished()) return;
      drag.active = false;
      drag.mode = 'undecided';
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
      env.setStatus(statusText || 'Bola solta! Toda a equipa disputa o ressalto...');
    }

    function finishScramble() {
      var s = scramble;
      if (!s) return;
      scramble = null;
      if (env.isFinished()) return;
      var p = s.payload;
      if (!p) {
        env.finish({
          success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
          steal: 0, rebound: 0, drive: 0, ratingDelta: -0.35,
          commentary: 'Bola solta recuperada pela defesa.'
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
          obj.y = R.clamp(obj.y + (dy / d) * step, R.BASELINE_Y + 10, R.HALFCOURT_Y - 10);
        }
      }

      if (R.resolvePlayerSpacing) {
        var scActors = [];
        for (var sci = 0; sci < chasers.length; sci++) {
          var sca = chasers[sci];
          var sco = sca && (sca.ref || sca.obj || sca);
          if (sco && typeof sco.x === 'number') scActors.push({ ref: sco, r: 11.5, pinned: false });
        }
        R.resolvePlayerSpacing(scActors, {
          passes: 3, pad: 3.0, minDist: 25.5,
          minX: 20, maxX: R.W - 20, minY: R.BASELINE_Y + 14, maxY: R.HALFCOURT_Y - 10
        });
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
      var scOob = R.getOutOfBounds ? R.getOutOfBounds(scramble) : null;
      ball.x = scramble.x;
      ball.y = scramble.y;
      ball.z = Math.max(0, scramble.z);
      ball.vx = scramble.vx;
      ball.vy = scramble.vy;
      ball.vz = scramble.vz;
      ball.spin = scramble.spin || 0;
      if (scOob) {
        if (scramble.payload && !scramble.payload.result.committedFoul) {
          scramble.payload.banner = 'BOLA FORA!';
          scramble.payload.result.commentary = 'A bola saiu pela ' + scOob.label + '!';
        }
        finishScramble();
        return;
      }
      if (looseBall && typeof looseBall.predictLanding === 'function' && scramble.z > 12 && scramble.vz !== 0) {
        var landing = looseBall.predictLanding(scramble);
        scramble.targetX = landing.x;
        scramble.targetY = landing.y;
      } else {
        scramble.targetX = R.clamp(scramble.x, 26, R.W - 26);
        scramble.targetY = R.clamp(scramble.y, R.BASELINE_Y + 14, R.HALFCOURT_Y - 12);
      }

      if (scramble.elapsed >= 0.16) {
        for (var ri = 0; ri < chasers.length; ri++) {
          var a = chasers[ri];
          var o = a && (a.ref || a.obj || a);
          if (!o || typeof o.x !== 'number') continue;
          if (R.dist(o.x, o.y, scramble.x, scramble.y) <= 18 && ball.z < 30) {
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

    function getDunkOpp() {
      if (!allowAct('dunk') || state !== 'driving' || dunkSeq || assistSeq || chargeSeq || scramble || env.isFinished() || !DH) return null;
      return DH.getOpportunity(runner, getAllDefenders(), env.skills);
    }

    function isDunkReadyNow() {
      return Boolean(getDunkOpp());
    }

    function launchOneTapDunk() {
      var opp = getDunkOpp();
      if (!opp) return false;
      state = 'dunking';
      drag.active = false;
      drag.mode = 'undecided';
      env.markBallReleased && env.markBallReleased();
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
        ratingDelta: runner.brokeAnkles ? 1.12 : 0.98,
        triggerShake: env.triggerShake,
        markBallReleased: env.markBallReleased,
        banner: opp.mode === 'poster' ? null : (runner.brokeAnkles ? 'ANKLE BREAKER SLAM!! 🔥' : null),
        commentary: runner.brokeAnkles
          ? 'QUEBRA DE RINS + AFUNDANÇO MONSTRUOSO!! Deixaste o defesa para trás e esmagaste o aro! (+2 PTS)'
          : 'AFUNDANÇO EXPLOSIVO NO 1v1!! Bateste a marcação e concluíste com autoridade! (+2 PTS)',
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

    function startChargeImpact(hitDef, commentaryText, ratingDeltaVal) {
      state = 'charge_impact';
      drag.active = false;
      drag.mode = 'undecided';
      foulFlash = 0.55;
      bumpShakeTimer = 0.24;
      bumpShakeDur = 0.24;
      if (env.triggerShake) env.triggerShake(4.5, 0.20);
      if (audio) audio.whistle();

      var dx = hitDef.x - runner.x;
      var dy = hitDef.y - runner.y;
      var dLen = Math.max(1, Math.hypot(dx, dy));
      var nx = dx / dLen;
      var ny = dy / dLen;
      var midX = (runner.x + hitDef.x) * 0.5;
      var midY = (runner.y + hitDef.y) * 0.5;

      crossRings.push({ x: midX, y: midY, life: 1.0, color: '#EF4444' });
      R.spawnBurst(env.particles, midX, midY, '#EF4444', 24);

      ball.x = midX;
      ball.y = midY;
      ball.z = 16;
      ball.vx = (nx * 40) + (Math.random() < 0.5 ? -55 : 55);
      ball.vy = ny * 40 - 25;
      ball.vz = 92;

      chargeSeq = {
        t: 0,
        dur: 0.44,
        def: hitDef,
        rStartX: runner.x,
        rStartY: runner.y,
        rEndX: R.clamp(runner.x - nx * 16, 26, R.W - 26),
        rEndY: R.clamp(runner.y - ny * 16, R.BASELINE_Y + 12, R.HALFCOURT_Y - 16),
        dStartX: hitDef.x,
        dStartY: hitDef.y,
        dEndX: R.clamp(hitDef.x + nx * 28, 26, R.W - 26),
        dEndY: R.clamp(hitDef.y + ny * 28, R.BASELINE_Y + 8, R.HALFCOURT_Y - 18),
        commentary: commentaryText,
        ratingDelta: ratingDeltaVal || -0.55
      };
    }

    function getHoopAxes() {
      var hx = R.HOOP_X - runner.x;
      var hy = (R.HOOP_Y + 10) - runner.y;
      var hLen = Math.max(1, Math.hypot(hx, hy));
      var ux = hx / hLen;
      var uy = hy / hLen;
      // Lateral axis perpendicular to hoop line (pointing roughly right on screen)
      var px = -uy;
      var py = ux;
      if (px < 0) { px = -px; py = -py; }
      return { ux: ux, uy: uy, px: px, py: py, dist: hLen };
    }

    function getShotQualityAtRunner() {
      var is3 = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) >= 142;
      var sk = is3 ? shoot3Skill : shoot2Skill;
      return R.clamp((sk - 20) / 79, 0, 1);
    }

    function openSeparationPocket(intensity) {
      var shotQ = getShotQualityAtRunner();
      // Margin duration & slow-mo scale with Shooting (2PT/3PT) + Dribbling + Speed vs Defender Ceiling!
      var dur = R.clamp((0.46 + shotQ * 0.32 + dribQ * 0.22 + spdQ * 0.10 - defQ * 0.16 - eliteDef * 0.26) * (intensity || 1.0), 0.22, 0.92);
      spacePocketTimer = Math.max(spacePocketTimer, dur);
      spacePocketMax = Math.max(dur, 0.36);
    }

    function getDriveAdvantage() {
      var ax = getHoopAxes();
      var dx = guard.x - runner.x;
      var dy = guard.y - runner.y;
      var along = dx * ax.ux + dy * ax.uy;
      var perp = dx * ax.px + dy * ax.py;
      var absPerp = Math.abs(perp);
      var inFront = along > 4 && along < 78;

      // Containment width scales with relative matchup + elite perimeter ceiling!
      var relPress = R.clamp((-skillDiff) / 36, -0.35, 0.72);
      var openReq = R.clamp(19 + defQ * 3.8 + eliteDef * 3.6 + relPress * 3.8, 16, 27.5);
      var edgeReq = R.clamp(10.5 + defQ * 2.4 + eliteDef * 2.4 + relPress * 2.5, 9, 17);

      var status = 'walled';
      if (guard.beaten || guard.stumbleTimer > 0 || !inFront || absPerp >= openReq) {
        status = 'wide_open';
      } else if (absPerp >= edgeReq || guard.balance < 45) {
        status = 'edge';
      }
      return {
        status: status,
        along: along,
        perp: perp,
        absPerp: absPerp,
        openSign: perp >= 0 ? -1 : 1,
        axes: ax
      };
    }

    function getOpenLaneMarker() {
      var adv = getDriveAdvantage();
      var ax = adv.axes;
      var latOff = adv.openSign * 14;
      return {
        x: R.clamp(runner.x + ax.ux * 50 + ax.px * latOff, 36, R.W - 36),
        y: R.clamp(runner.y + ax.uy * 50 + ax.py * latOff, R.HOOP_Y + 34, R.HALFCOURT_Y - 30)
      };
    }

    function triggerCrossover(dir) {
      if (!allowAct('crossover') || state !== 'iso' || env.isFinished() || runner.crossCooldown > 0) return;
      var sign = dir >= 0 ? 1 : -1;
      var ax = getHoopAxes();

      // Prevent crossing straight out of bounds — redirect inward near sidelines
      if ((runner.x < 46 && sign < 0) || (runner.x > R.W - 46 && sign > 0)) {
        sign = -sign;
      }

      // Check defender's lateral AND forward-closeout velocity BEFORE our cut!
      var defLatVel = guard.vx * ax.px + guard.vy * ax.py;
      // Positive closeoutVel means defender is rushing outward toward runner (e.g. contesting after a bump!)
      var defCloseoutVel = -(guard.vx * ax.ux + guard.vy * ax.uy);
      var distDef = R.dist(runner.x, runner.y, guard.x, guard.y);

      // Sloppy spam risk when defender significantly outclasses you (e.g. 65 vs 88!)
      var eliteStealThreat = (skillDiff <= -12 && defQ >= 0.74) || skillDiff <= -20;
      if (eliteStealThreat && runner.crossCount >= 3 && distDef < 38 && guard.stumbleTimer <= 0 && guard.postBumpTimer <= 0) {
        var stripProb = R.clamp(((-skillDiff - 8) * 0.014 + eliteDef * 0.08) * defSpdMult, 0.10, 0.46);
        if (Math.random() < stripProb) {
          R.spawnBurst(env.particles, runner.x, runner.y, '#DF2935', 18);
          if (audio) audio.block();
          ball.x = runner.x;
          ball.y = runner.y;
          ball.z = 14;
          ball.vx = (Math.random() < 0.5 ? -1 : 1) * (48 + Math.random() * 26);
          ball.vy = -24;
          ball.vz = 48;
          startLooseBallScramble('strip', {
            result: {
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.45,
              commentary: 'ROUBO NO DRIBLE!! Este defesa é muito superior no 1v1 — cria espaço rápido ou lança!'
            },
            banner: 'ROUBADO!',
            color: '#DF2935'
          }, 'Bola roubada! Toda a gente disputa...');
          return;
        }
      }

      // Authentic momentum-reversal checks:
      //   1. True Counter-Crossover: reversed direction while defender was genuinely sliding opposite!
      //   2. Closeout Punish: sharp crossover catching defender stepping forward after a bump!
      var isDirectionReversal = (runner.lastCrossDir === -sign && runner.lastCrossAge <= 0.92 && (defLatVel * sign) < -22);
      var isCloseoutPunish = (guard.postBumpTimer > 0 && (defCloseoutVel > 14 || guard.reactTimer > 0));
      var isCounter = isDirectionReversal || isCloseoutPunish;

      runner.crossDir = sign;
      runner.lastCrossDir = sign;
      runner.lastCrossAge = 0;
      runner.crossCount += 1;
      crossPocketGranted = false;
      if (screener && !screener.rolling && sign === screenSide) {
        screenUseWindow = 0.58;
        checkScreenClip();
      }

      // DRIBBLING governs crossover snap, width, and snappy cadence!
      runner.crossTimer = 0.21 + dribQ * 0.05;
      runner.crossCooldown = R.clamp(0.30 - dribQ * 0.15, 0.15, 0.31);
      var crossBurst = (132 + dribQ * 96) * env.energyFactor;
      runner.vx = ax.px * sign * crossBurst;
      runner.vy = ax.py * sign * crossBurst * 0.42;

      // Reaction lag scales with relative matchup + elite defender ceiling (extra lag when caught closing out!)
      var relLagBonus = R.clamp(skillDiff * 0.0022, -0.04, 0.08);
      guard.reactTimer = R.clamp((0.25 - defQ * 0.13 - eliteDef * 0.07 + relLagBonus + (isCloseoutPunish ? 0.08 : 0)) / Math.sqrt(defSpdMult), 0.04, 0.34);
      // Pause defender balance regen during active combo
      guard.balRegenDelay = R.clamp(0.70 - eliteDef * 0.30, 0.38, 0.72);

      // Balance damage: 85 vs 88 slightly tougher; 65 vs 88 genuinely tough; 75 vs 77 balanced!
      var spamDecay = runner.crossCount >= 5 ? 0.80 : 1.0;
      var balDmg;
      if (isCounter) {
        balDmg = R.clamp((53 + skillDiff * 1.22 + dribQ * 11 - eliteDef * 21) * spamDecay / Math.sqrt(defSpdMult), 10, 96);
      } else {
        balDmg = R.clamp((23 + skillDiff * 0.56 + dribQ * 7 - eliteDef * 14) * spamDecay, 5, 48);
      }

      if (guard.stumbleTimer <= 0) {
        // Without a real direction reversal or closeout punish, balance softens down to 18 (never fake-breaks ankles!)
        var minBalFloor = isCounter ? 0 : 18;
        guard.balance = R.clamp(guard.balance - balDmg, minBalFloor, 100);
      }

      crossRings.push({ x: runner.x, y: runner.y, life: 1.0, color: isCounter ? '#F6AE2D' : '#38BDF8' });
      if (audio) audio.bounce();
      audio && audio.squeak && audio.squeak();

      // ANKLE BREAKER triggers ONLY on a genuine direction/speed change (counter-cross or closeout punish)!
      if (guard.stumbleTimer <= 0 && isCounter && guard.balance <= 14) {
        guard.balance = 0;
        guard.postBumpTimer = 0;
        guard.stumbleTimer = R.clamp(0.72 + dribQ * 0.30 - defQ * 0.18, 0.50, 1.00);
        // Carry the defender's REAL momentum straight out of your lane in the direction they bit!
        var slideDirX, slideDirY;
        if (isCloseoutPunish) {
          // Caught rushing forward on closeout -> flies past you outward & opposite!
          slideDirX = -ax.ux * 0.72 + ax.px * (-sign) * 0.69;
          slideDirY = -ax.uy * 0.72 + ax.py * (-sign) * 0.69;
        } else {
          // Caught sliding sideways on counter-cross -> skates cleanly out of the lane in that direction!
          var curSpd = Math.hypot(guard.vx, guard.vy);
          if (curSpd > 35 && (defLatVel * sign) < -18) {
            slideDirX = (guard.vx / curSpd) * 0.55 + (ax.px * (-sign)) * 0.45;
            slideDirY = (guard.vy / curSpd) * 0.55 + (ax.py * (-sign)) * 0.45;
          } else {
            slideDirX = ax.px * (-sign);
            slideDirY = ax.py * (-sign) * 0.45;
          }
        }
        var sLen = Math.max(0.001, Math.hypot(slideDirX, slideDirY));
        guard.stumbleDirX = slideDirX / sLen;
        guard.stumbleDirY = slideDirY / sLen;
        var slideBurst = R.clamp(168 + dribQ * 38 - defQ * 26, 136, 200);
        guard.vx = guard.stumbleDirX * slideBurst;
        guard.vy = guard.stumbleDirY * slideBurst;
        runner.brokeAnkles = true;
        openSeparationPocket(1.15);
        crossPocketGranted = true;
        crossRings.push({ x: guard.x, y: guard.y, life: 1.0, color: '#FACC15' });
        R.spawnBurst(env.particles, guard.x, guard.y, '#F6AE2D', 20);
        showFeedback('⚡ TORNOZELOS! ATACA!', '#F6AE2D', 1.0);
        if (env.triggerShake) env.triggerShake(2.6, 0.12);
        if (audio) audio.click();
      } else if (isCounter && balDmg >= 30) {
        R.spawnBurst(env.particles, guard.x, guard.y, '#38BDF8', 10);
        showFeedback(isCloseoutPunish ? 'QUEBRA NO CLOSEOUT!' : (guard.balance <= 45 ? 'ESPAÇO CRIADO!' : 'BOM CROSSOVER!'), '#38BDF8', 0.68);
      } else {
        R.spawnBurst(env.particles, runner.x, runner.y, '#38BDF8', 7);
      }
    }

    function triggerDrive() {
      if (!allowAct('drive') || state !== 'iso' || env.isFinished()) return;
      var adv = getDriveAdvantage();
      var ax = adv.axes;

      state = 'driving';
      driveStartedWalled = (adv.status === 'walled');
      driveElapsed = 0;
      runner.crossTimer = 0;
      squeakBlowByDone = false;
      drag.active = false;
      drag.mode = 'undecided';
      if (screener && !screener.rolling) activateScreenRoll();

      // SPEED primarily drives blow-by movement & overtaking pace!
      var driveSpd = (76 + spdQ * 78 + dribQ * 10) * env.energyFactor * (guard.stumbleTimer > 0 ? 1.12 : 1.0);
      var curveWeight = adv.status === 'walled' ? 0.12 : (0.28 + spdQ * 0.08);
      var dirX = ax.ux + ax.px * adv.openSign * curveWeight;
      var dirY = ax.uy + ax.py * adv.openSign * curveWeight;
      var dLen = Math.max(1, Math.hypot(dirX, dirY));
      runner.vx = (dirX / dLen) * driveSpd;
      runner.vy = (dirY / dLen) * driveSpd;

      if (adv.status === 'wide_open') {
        showFeedback('⚡ PRIMEIRO PASSO!', '#2EAD4B', 0.75);
        audio && audio.squeak && audio.squeak();
        squeakBlowByDone = true;
      } else if (guard.stumbleTimer > 0) {
        audio && audio.squeak && audio.squeak();
        squeakBlowByDone = true;
      }
      if (audio) audio.bounce();
      R.spawnBurst(env.particles, runner.x, runner.y, '#2EAD4B', 10);
    }

    var dLastIntent = null;
    var dLastTargetTm = null;

    function computeShotLaunch(dx, dy) {
      var pullX = -dx;
      var pullY = -dy;
      var pullLen = R.clamp(Math.hypot(pullX, pullY), 0, 145);
      if (pullLen < (PH ? PH.CANCEL_PULL_RADIUS : 18)) return null;
      var dirX = pullX / pullLen;
      var dirY = pullY / pullLen;
      var spin = env.getSpin();

      // If any active teammate is present and slingshot points toward them (or pass-only mode!) -> AUTO PASS
      var passTargets = allowAct('pass') ? refreshAllTeammates() : [];
      if (passTargets.length && PH) {
        var tmMatch = PH.classifyShotOrPass(runner, dirX, dirY, passTargets, dLastIntent, dLastTargetTm);
        if (tmMatch || !allowAct('shoot')) {
          var defs = getAllDefenders();
          var pL = PH.computeAutoPassLaunch(runner, dx, dy, passTargets, defs, 145, tmMatch, dLastTargetTm);
          if (pL) {
            dLastIntent = 'pass';
            dLastTargetTm = tmMatch || pL.targetTm || null;
            return {
              intent: 'pass',
              targetTm: dLastTargetTm,
              passLaunch: pL,
              vx: pL.vx,
              vy: pL.vy,
              vz: pL.vz,
              styleId: pL.style.id,
              gravityMult: pL.gravityMult,
              canBounce: pL.canBounce,
              power: pL.power
            };
          }
        }
      }

      if (!allowAct('shoot')) return null;

      dLastIntent = 'shoot';
      dLastTargetTm = null;
      var targetDist = pullLen * 2.12;
      var flightT = R.clamp(0.48 + targetDist / 380 + spin.y * 0.15, 0.42, 1.32);
      var horizSpeed = targetDist / flightT;
      var vz0 = ((R.RIM_Z - 17) + 0.5 * R.GRAVITY * flightT * flightT) / flightT;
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
        power: R.clamp(pullLen / 115, 0, 1)
      };
    }

    function onKeyDown(e) {
      if (env.isFinished() || scramble) return;
      if (e.code === 'Space' && isDunkReadyNow()) {
        e.preventDefault();
        launchOneTapDunk();
        return;
      }
      if (state !== 'iso') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        triggerCrossover(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        triggerCrossover(1);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        triggerDrive();
      }
    }
    window.addEventListener('keydown', onKeyDown);

    function buildIsoHint(isPad) {
      var parts = [];
      var hasScr = Boolean(hasScreener && screener && !screener.rolling);
      var canCross = allowAct('crossover');
      var canDrive = allowAct('drive');
      var canShoot = allowAct('shoot');
      var canPass = allowAct('pass');
      if (canCross) parts.push(hasScr ? '⬅➡ BLOQUEIO' : '⬅➡ CROSSOVER');
      if (canDrive) parts.push(hasScr ? '⬆ SPLIT' : '⬆ PENETRAR');
      if (canShoot && canPass) {
        if (canCross || canDrive) {
          parts.push(hasScr || refreshAllTeammates().length ? '↓ LANÇAR/PASSAR' : '↓ PULL-UP');
        } else {
          parts.push(isPad ? '↓ LANÇAR / PASSAR' : '↓ ARRASTA: LANÇAR OU PASSAR');
        }
      } else if (canShoot) {
        parts.push((canCross || canDrive) ? '↓ PULL-UP' : (isPad ? '↓ LANÇAR' : '↓ ARRASTA PARA LANÇAR'));
      } else if (canPass) {
        parts.push((canCross || canDrive) ? '↓ PASSAR' : (isPad ? '↓ PASSAR' : '↓ ARRASTA PARA PASSAR'));
      }
      return parts.join(' · ') || 'ARRASTA PARA JOGAR';
    }

    var activePointerId = null;
    function onPointerDown(e) {
      if (env.isFinished() || state === 'ball_flight' || state === 'dunking' || state === 'charge_impact' || assistSeq || scramble) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      var pt = R.getCanvasPos(canvas, e);

      // In 'iso', tapping directly on the green open-lane chevron triggers the drive (only when drive is allowed!)
      if (allowAct('drive') && state === 'iso') {
        var adv = getDriveAdvantage();
        if (adv.status !== 'walled') {
          var lanePt = getOpenLaneMarker();
          if (R.dist(pt.x, pt.y, lanePt.x, lanePt.y) < 28) {
            triggerDrive();
            return;
          }
        }
      }

      // Allow seamless slingshot pullback right during 'bump_recoil' (or immediately when swipe actions are disabled!)
      var canSwipeIso = allowAct('drive') || allowAct('crossover');
      activePointerId = e.pointerId;
      drag.active = true;
      drag.sx = pt.x; drag.sy = pt.y;
      drag.cx = pt.x; drag.cy = pt.y;
      drag.startTime = performance.now();
      drag.movedDist = 0;
      drag.mode = (state === 'driving' || state === 'bump_recoil' || !canSwipeIso) ? 'shoot' : 'undecided';
      dLastIntent = null;
      dLastTargetTm = null;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
    canvas.addEventListener('pointerdown', onPointerDown);

    function onPointerMove(e) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (!drag.active || env.isFinished() || state === 'ball_flight' || state === 'dunking' || state === 'charge_impact' || assistSeq || scramble) return;
      var pt = R.getCanvasPos(canvas, e);
      drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
      drag.cx = pt.x; drag.cy = pt.y;

      if (state === 'iso' && drag.mode === 'undecided') {
        var dx = drag.cx - drag.sx;
        var dy = drag.cy - drag.sy;
        var dLen = Math.hypot(dx, dy);
        if (dLen >= 16) {
          // Swipe Left/Right -> Instant Crossover (only if crossover is allowed!)
          if (allowAct('crossover') && Math.abs(dx) > Math.abs(dy) * 1.15 && dy < 22) {
            if (Math.abs(dx) >= 24) {
              drag.active = false;
              activePointerId = null;
              drag.mode = 'undecided';
              triggerCrossover(dx > 0 ? 1 : -1);
            }
          } else if (allowAct('drive') && dy <= -22 && Math.abs(dy) > Math.abs(dx) * 1.15) {
            // Swipe Up -> Explosive First-Step Drive (only if drive is allowed!)
            drag.active = false;
            activePointerId = null;
            drag.mode = 'undecided';
            triggerDrive();
          } else if (dy >= 14 || (!allowAct('drive') && dy <= -14) || (!allowAct('crossover') && Math.abs(dx) >= 14)) {
            // Drag to aim Shot / Pass slingshot!
            drag.mode = 'shoot';
          }
        }
      }
    }
    canvas.addEventListener('pointermove', onPointerMove);

    function releaseGesture(e) {
      if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      if (!drag.active || env.isFinished() || state === 'ball_flight' || state === 'dunking' || state === 'charge_impact' || assistSeq || scramble) return;
      var dx = drag.cx - drag.sx;
      var dy = drag.cy - drag.sy;
      var dur = performance.now() - drag.startTime;
      var wasTap = drag.movedDist < 13 && dur <= 260;
      var mode = drag.mode;
      drag.active = false;
      drag.mode = 'undecided';

      // ONE-TAP DUNK when open under/near the basket (if unlocked by stats!)
      if (wasTap && isDunkReadyNow()) {
        launchOneTapDunk();
        return;
      }

      if (PH && PH.isCancelZone(dx, dy, drag.movedDist)) {
        dLastIntent = null;
        dLastTargetTm = null;
        if (env.setPadCue) env.setPadCue('idle', '');
        return;
      }

      if (state === 'iso' && mode === 'undecided') {
        if (allowAct('crossover') && Math.abs(dx) >= 14 && Math.abs(dx) > Math.abs(dy) * 1.05 && dy < 22) {
          triggerCrossover(dx > 0 ? 1 : -1);
          return;
        }
        if (allowAct('drive') && dy <= -15 && Math.abs(dy) > Math.abs(dx) * 1.05) {
          triggerDrive();
          return;
        }
      }

      if (mode !== 'shoot' && state === 'iso') return;

      var launch = computeShotLaunch(dx, dy);
      if (!launch) return;
      if (launch.intent !== 'pass') env.markBallReleased && env.markBallReleased();
      else env.markPassReleased && env.markPassReleased();

      ball.flying = true;
      ball.intent = launch.intent || 'shoot';
      ball.targetTm = launch.targetTm || null;
      ball.styleId = launch.styleId || 'shoot';
      ball.gravityMult = launch.gravityMult || 1.0;
      ball.canBounce = Boolean(launch.canBounce);
      ball.hasBounced = false;
      ball.peakZ = 17;
      passTrail = [];
      shotTrail = [];
      ball.shotIs3 = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) >= 142;
      ball.shotFromDrive = (state === 'driving');
      ball.shotFromBump = (bumpStepbackTimer > 0 || state === 'bump_recoil');
      ball.shotInSpacePocket = (ball.shotFromBump || (state === 'iso' && (spacePocketTimer > 0 || guard.stumbleTimer > 0 || getDriveAdvantage().status !== 'walled')));
      if (state === 'bump_recoil') bumpRecoil = null;
      ball.x = runner.x;
      ball.y = runner.y;
      ball.z = 17;
      ball.vx = launch.vx;
      ball.vy = launch.vy;
      ball.vz = launch.vz;
      ball.flightTime = 0;
      runner.jumpZ = ball.intent === 'pass' ? 6 : 18;
      // Defender can only jump cleanly to contest if they aren't pushed back / stumbling / separated!
      var contestDist = ball.shotFromBump ? 30 : (ball.shotInSpacePocket ? 36 : 52);
      if (ball.intent === 'shoot' && !guard.beaten && guard.stumbleTimer <= 0 && R.dist(guard.x, guard.y, runner.x, runner.y) < contestDist) {
        guard.jumpZ = ball.shotInSpacePocket ? 14 : 22;
      }
      if (ball.intent === 'shoot' && helpDef && R.dist(helpDef.x, helpDef.y, runner.x, runner.y) < 54) {
        helpDef.jumpZ = 22;
      }
      if (ball.intent === 'shoot' && env.hotHand && R.spawnFlameParticles) {
        R.spawnFlameParticles(env.particles, runner.x, R.projectY(runner.y, 18), 12);
      }
      state = 'ball_flight';
      if (audio) audio.pass();
    }

    canvas.addEventListener('pointerup', releaseGesture);
    canvas.addEventListener('pointercancel', releaseGesture);

    return {
      update: function (dt) {
        clockMs += dt * 1000;
        if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
        if (backboardFlash > 0) backboardFlash = Math.max(0, backboardFlash - dt * 3.2);
        if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (foulFlash > 0) foulFlash = Math.max(0, foulFlash - dt);
        if (bumpShakeTimer > 0) bumpShakeTimer = Math.max(0, bumpShakeTimer - dt);
        if (bumpStepbackTimer > 0 && !(drag.active && drag.mode === 'shoot')) {
          bumpStepbackTimer = Math.max(0, bumpStepbackTimer - dt);
        }
        if (runner.jumpZ > 0 && state !== 'dunking' && state !== 'bump_recoil') runner.jumpZ = Math.max(0, runner.jumpZ - dt * 34);
        if (guard.jumpZ > 0 && !dunkSeq) guard.jumpZ = Math.max(0, guard.jumpZ - dt * 34);
        if (helpDef && helpDef.jumpZ > 0 && !dunkSeq) helpDef.jumpZ = Math.max(0, helpDef.jumpZ - dt * 34);
        if (PH) PH.updateRings(bounceRings, dt);
        if (runner.crossCooldown > 0) runner.crossCooldown = Math.max(0, runner.crossCooldown - dt);
        if (guard.avoidFoulTimer > 0) guard.avoidFoulTimer = Math.max(0, guard.avoidFoulTimer - dt);
        if (guard.postBumpTimer > 0 && state !== 'bump_recoil') guard.postBumpTimer = Math.max(0, guard.postBumpTimer - dt);
        if (guard.stumbleTimer > 0) {
          guard.stumbleTimer = Math.max(0, guard.stumbleTimer - dt);
          if (guard.stumbleTimer <= 0) {
            guard.balance = 55;
            guard.targetX = guard.x;
            guard.targetY = guard.y;
          }
        }

        for (var ri = crossRings.length - 1; ri >= 0; ri--) {
          crossRings[ri].life -= dt * 2.6;
          if (crossRings[ri].life <= 0) crossRings.splice(ri, 1);
        }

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

        // =================================================================
        // ANIMATED CHARGE COLLISION ('charge_impact'):
        //   Defender absorbs chest impact & slides/falls backward while ball
        //   pops loose and runner recoils!
        // =================================================================
        if (state === 'charge_impact' && chargeSeq) {
          chargeSeq.t += dt;
          var cp = R.clamp(chargeSeq.t / chargeSeq.dur, 0, 1);
          var cEase = 1 - Math.pow(1 - cp, 3);
          runner.x = chargeSeq.rStartX + (chargeSeq.rEndX - chargeSeq.rStartX) * cEase;
          runner.y = chargeSeq.rStartY + (chargeSeq.rEndY - chargeSeq.rStartY) * cEase;
          runner.jumpZ = Math.sin(cp * Math.PI) * 5;
          chargeSeq.def.x = chargeSeq.dStartX + (chargeSeq.dEndX - chargeSeq.dStartX) * cEase;
          chargeSeq.def.y = chargeSeq.dStartY + (chargeSeq.dEndY - chargeSeq.dStartY) * cEase;
          chargeSeq.def.jumpZ = Math.sin(Math.min(1, cp * 1.4) * Math.PI) * 4;

          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.vz -= R.GRAVITY * dt;
          ball.z += ball.vz * dt;
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) * 0.45;
            ball.vx *= 0.72;
            ball.vy *= 0.72;
          }
          ball.spin += dt * 14;

          if (cp >= 1 && !env.isFinished()) {
            var cMsg = chargeSeq.commentary;
            var cDelta = chargeSeq.ratingDelta;
            chargeSeq = null;
            startLooseBallScramble('charge', {
              result: {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true,
                committedFoul: true, foulGuaranteed: true, foulType: 'offensive_foul',
                ratingDelta: cDelta,
                commentary: cMsg
              },
              banner: 'FALTA ATACANTE!',
              color: '#DF2935'
            }, 'Choque! Bola solta — disputa o ressalto...');
          }
          return;
        }

        if (env.isFinished()) return;

        var flightPursuedTm = (state === 'ball_flight' && ball.flying && allowAct('pass') && PH && PH.updateTeammatePursuit)
          ? PH.updateTeammatePursuit(refreshAllTeammates(), ball, dt, {
            allowShoot: allowAct('shoot'),
            minY: R.BASELINE_Y + 16,
            maxY: R.HALFCOURT_Y - 12
          })
          : null;

        if (screener !== flightPursuedTm) updateScreener(dt);
        updateExtraTeammates(dt, flightPursuedTm);
        if (!defAI) {
          updateScreenDef(dt);
          updateExtraDefenders(dt);
        }

        // =================================================================
        // PHASE 1.5: ANIMATED SHOULDER BUMP & STEP-BACK RECOIL ('bump_recoil')
        //   Defender gets pushed back toward the hoop while runner hops back
        //   into a clean Step-Back jumper (or live dribble re-attack)!
        // =================================================================
        if (state === 'bump_recoil' && bumpRecoil) {
          var recSlow = (drag.active && drag.mode === 'shoot') ? 0.55 : 1.0;
          bumpRecoil.t += dt * recSlow;
          var p = R.clamp(bumpRecoil.t / bumpRecoil.dur, 0, 1);
          var ease = 1 - Math.pow(1 - p, 3); // snappy cubic ease-out!

          runner.x = bumpRecoil.rStartX + (bumpRecoil.rEndX - bumpRecoil.rStartX) * ease;
          runner.y = bumpRecoil.rStartY + (bumpRecoil.rEndY - bumpRecoil.rStartY) * ease;
          runner.jumpZ = Math.sin(p * Math.PI) * 9.5; // crisp step-back gather hop!

          guard.x = bumpRecoil.gStartX + (bumpRecoil.gEndX - bumpRecoil.gStartX) * ease;
          guard.y = bumpRecoil.gStartY + (bumpRecoil.gEndY - bumpRecoil.gStartY) * ease;

          ball.x = runner.x + 9;
          ball.y = runner.y - 2;
          ball.z = 11 + runner.jumpZ * 0.7;

          enforceCourtSpacing(true);

          if (env.setPadCue) {
            var recoilCue = (allowAct('shoot') ? '🎯 STEP-BACK! ↓ LANÇA AGORA' : (allowAct('pass') ? '🎯 ESPAÇO! ↓ PASSA AGORA' : '🎯 ESPAÇO ABERTO!'));
            if (allowAct('crossover') || allowAct('drive')) recoilCue += ' · ⬅➡ REATACA';
            env.setPadCue('steal', recoilCue);
          }

          if (p >= 1) {
            runner.jumpZ = 0;
            runner.vx = 0;
            runner.vy = 0;
            guard.vx = 0;
            guard.vy = 0;
            // Sync defender target to their pushed-back spot so they recover smoothly (no snap-charge!)
            guard.targetX = guard.x;
            guard.targetY = guard.y;
            bumpRecoil = null;
            state = 'iso';
          }
          return;
        }

        // =================================================================
        // PHASE 1: PERIMETER 1v1 ISOLATION ('iso')
        // =================================================================
        if (state === 'iso') {
          var aimingIsoShot = drag.active && drag.mode === 'shoot';
          // Separation Pocket slow-mo scales with Shooting + Dribbling + Speed vs Defender Quality!
          var shotQNow = getShotQualityAtRunner();
          var pocketSlowScale = R.clamp(0.70 - shotQNow * 0.16 - dribQ * 0.08 - spdQ * 0.04 + defQ * 0.08 + eliteDef * 0.16, 0.42, 0.86);
          var isoTimeScale = aimingIsoShot
            ? 0.30
            : (spacePocketTimer > 0 && runner.crossTimer <= 0 ? pocketSlowScale : 1.0);
          var effDt = dt * isoTimeScale;
          runner.lastCrossAge += effDt;

          if (screenUseWindow > 0) {
            screenUseWindow = Math.max(0, screenUseWindow - effDt);
            checkScreenClip();
            if (screenUseWindow <= 0 && screener && !screener.rolling) activateScreenRoll();
          }

          if (spacePocketTimer > 0 && !aimingIsoShot && runner.crossTimer <= 0) {
            spacePocketTimer = Math.max(0, spacePocketTimer - dt);
          }

          if (!hasExternalShotClock) {
            shotClock = Math.max(0, shotClock - effDt);
            if (shotClock <= 0) {
              if (audio) audio.buzzer();
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.42,
                commentary: 'Esgotaste o tempo no isolamento 1v1! Ataca o cesto ou lança mais cedo!'
              }, 'TEMPO ESGOTADO!', '#DF2935');
              return;
            }
          }

          runner.dribblePhase += effDt * (runner.crossTimer > 0 ? 18 : 11);

          // Active crossover burst (runs at crisp speed, then opens Separation Pocket if you created space!)
          if (runner.crossTimer > 0) {
            var crossDt = aimingIsoShot ? effDt : dt;
            runner.crossTimer = Math.max(0, runner.crossTimer - crossDt);
            runner.x = R.clamp(runner.x + runner.vx * crossDt, isoMinX, isoMaxX);
            runner.y = R.clamp(runner.y + runner.vy * crossDt, isoMinY, isoMaxY);
            if (runner.crossTimer <= 0) {
              runner.vx = 0;
              runner.vy = 0;
              // Check if this crossover created genuine shooting/driving separation (even without ankle breaker!)
              var postAdv = getDriveAdvantage();
              var postDist = R.dist(runner.x, runner.y, guard.x, guard.y);
              if (!crossPocketGranted && (postAdv.status !== 'walled' || postDist >= 43)) {
                crossPocketGranted = true;
                openSeparationPocket(postAdv.status === 'wide_open' ? 1.05 : 0.86);
              }
            }
          }

          // Unified Team Defense AI (on-ball containment, shell man-to-man, screen reads/switches & smooth script handoff!)
          var isoSlideDt = aimingIsoShot ? (dt * 0.35) : (dt * 0.90);
          if (defAI) {
            stepTeamDefense(effDt, {
              stumbleSlideDt: isoSlideDt,
              minY: guardMinY,
              maxY: R.HALFCOURT_Y - 14
            });
          } else {
            var ax = getHoopAxes();
            if (guard._script && guard.stumbleTimer <= 0 && R.stepScriptedActor && R.stepScriptedActor(guard, effDt, { minY: guardMinY, maxY: guardMaxY, events: getScriptEvents() })) {
              // driven by scripted motion
            } else if (guard.stumbleTimer > 0) {
              guard.x = R.clamp(guard.x + guard.vx * isoSlideDt, 24, R.W - 24);
              guard.y = R.clamp(guard.y + guard.vy * isoSlideDt, guardMinY, guardMaxY);
              var friction = Math.max(0, 1 - isoSlideDt * 4.2);
              guard.vx *= friction;
              guard.vy *= friction;
              guard.targetX = guard.x;
              guard.targetY = guard.y;
            }
          }
          if (screenUseWindow > 0) checkScreenClip();
          enforceCourtSpacing(true);

          ball.x = runner.x + (runner.crossDir < 0 ? -10 : 10);
          ball.y = runner.y - 3;
          ball.z = Math.abs(Math.sin(runner.dribblePhase)) * 10 + 4;

          // Update thumb-pad diegetic cue (strictly honoring allowed actions!)
          if (env.setPadCue) {
            var advIso = getDriveAdvantage();
            if (allowAct('drive') && advIso.status === 'wide_open') {
              var openPadTxt = '⬆ SWIPE CIMA: ATACAR!';
              if (allowAct('shoot') && allowAct('pass')) openPadTxt += ' · ↓ LANÇAR/PASSAR';
              else if (allowAct('shoot')) openPadTxt += ' · ↓ PULL-UP';
              else if (allowAct('pass')) openPadTxt += ' · ↓ PASSAR';
              env.setPadCue('steal', openPadTxt);
            } else if (spacePocketTimer > 0) {
              var spParts = [];
              if (allowAct('shoot')) spParts.push('↓ PULL-UP');
              else if (allowAct('pass')) spParts.push('↓ PASSAR');
              if (allowAct('drive')) spParts.push('⬆ ATACAR');
              env.setPadCue('contest', '🎯 ESPAÇO! ' + (spParts.join(' · ') || buildIsoHint(true)));
            } else {
              env.setPadCue('idle', buildIsoHint(true));
            }
          }
          return;
        }

        // =================================================================
        // PHASE 2: EXPLOSIVE DRIVE TO THE BASKET ('driving')
        // =================================================================
        if (state === 'driving') {
          var aimingFinish = drag.active && drag.mode === 'shoot' && drag.movedDist >= 10;
          var distToHoop = R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y + 10);
          var dunkOpp = getDunkOpp();
          var dunkReady = Boolean(dunkOpp);
          var helpReadingNow = Boolean(helpDef && distToHoop <= 138 && distToHoop > 28);
          // Generous tactical slow-mo when reading Help Defender (scales slightly tighter vs elite OVR) OR gathering near rim!
          var helpReadScale = R.clamp(0.52 + defQ * 0.10, 0.50, 0.64);
          var gatherScale = distToHoop < 68 ? 0.50 : (helpReadingNow ? helpReadScale : 1.0);
          var timeScale = aimingFinish ? 0.30 : gatherScale;
          var effDt = dt * timeScale;

          if (env.setPadCue) {
            if (dunkOpp && dunkOpp.mode === 'poster') {
              env.setPadCue('steal', '💥 TOCA (TAP): POSTERIZAR!! · ↓ PASSAR/LANÇAR');
            } else if (dunkReady) {
              env.setPadCue('steal', '🔥 TOCA (TAP): AFUNDAR! · ↓ BANDEJA');
            } else if (helpDef && (helpDef.phase === 'committed' || helpDef.phase === 'contesting')) {
              env.setPadCue('steal', '🤝 AJUDA FECHOU! PASSA AO CANTO 3PT!');
            } else if (helpDef && helpDef.phase === 'staying') {
              env.setPadCue('contest', '🎯 ARO LIVRE! ↓ FINALIZA NO CESTO!');
            } else {
              env.setPadCue('contest', helpDef ? 'LÊ A AJUDA: PASSA 3PT OU FINALIZA!' : '↓ ARRASTA PARA FINALIZAR NO ARO!');
            }
          }

          runner.dribblePhase += effDt * 15;
          driveElapsed += effDt;

          // True HOOP-ORIENTED axes (works accurately from Left Wing, Top of Key, AND Right Wing!)
          var drvAx = getHoopAxes();
          var relGx = guard.x - runner.x;
          var relGy = guard.y - runner.y;
          var gAlong = relGx * drvAx.ux + relGy * drvAx.uy;
          var gPerp = relGx * drvAx.px + relGy * drvAx.py;
          var guardDistToHoop = R.dist(guard.x, guard.y, R.HOOP_X, R.HOOP_Y + 10);

          if (gAlong <= -3 || (distToHoop < guardDistToHoop - 4) || (guard.stumbleTimer > 0 && distToHoop <= guardDistToHoop + 4)) {
            guard.beaten = true;
            if (!squeakBlowByDone) {
              squeakBlowByDone = true;
              audio && audio.squeak && audio.squeak();
            }
          }

          // ALWAYS curve smoothly toward the basket after the brief initial first-step burst!
          if (guard.beaten || driveElapsed >= 0.22 || distToHoop < 122) {
            var toHX = R.HOOP_X - runner.x;
            var toHY = (R.HOOP_Y + 10) - runner.y;
            var dH = Math.max(1, Math.hypot(toHX, toHY));
            var targetSpd = Math.hypot(runner.vx, runner.vy);
            var steerRate = guard.beaten ? 6.2 : 4.6;
            runner.vx += ((toHX / dH) * targetSpd - runner.vx) * Math.min(1, effDt * steerRate);
            runner.vy += ((toHY / dH) * targetSpd - runner.vy) * Math.min(1, effDt * steerRate);
          }

          // Smoothly steer runner around defenders to avoid unnatural head-on body collisions!
          if (guard.beaten || guard.stumbleTimer > 0 || Math.abs(gPerp) >= 10) {
            var dAvoidG = R.dist(runner.x, runner.y, guard.x, guard.y);
            if (dAvoidG < 38 && dAvoidG > 1) {
              var avoidSign = gPerp >= 0 ? -1 : 1;
              var avoidPush = (1 - dAvoidG / 38) * 95;
              runner.vx += drvAx.px * avoidSign * avoidPush * effDt;
              runner.vy += drvAx.py * avoidSign * avoidPush * effDt;
            }
          }
          if (helpDef && helpDef.phase === 'committed' && !helpDef.planted) {
            var dAvoidH = R.dist(runner.x, runner.y, helpDef.x, helpDef.y);
            if (dAvoidH < 36 && dAvoidH > 1) {
              var hSide = ((helpDef.x - runner.x) * drvAx.px + (helpDef.y - runner.y) * drvAx.py) >= 0 ? -1 : 1;
              var hPush = (1 - dAvoidH / 36) * 85;
              runner.vx += drvAx.px * hSide * hPush * effDt;
              runner.vy += drvAx.py * hSide * hPush * effDt;
            }
          }

          // Smooth rim slowdown & readable gather brake before a planted help defender!
          var stallingAtRim = distToHoop <= 30;
          var rimBrake = distToHoop <= 20 ? 0.0 : (distToHoop <= 40 ? ((distToHoop - 20) / 20) * 0.65 : 1.0);
          var helpDistNow = (helpDef && helpDef.phase === 'committed' && helpDef.planted)
            ? R.dist(runner.x, runner.y, helpDef.x, helpDef.y) : 999;
          var helpBrake = helpDistNow <= 38 ? R.clamp((helpDistNow - 24) / 14, 0.25, 1.0) : 1.0;
          var effBrake = Math.min(rimBrake, helpBrake);
          runner.x = R.clamp(runner.x + runner.vx * effBrake * effDt, R.COURT_LEFT + 10, R.COURT_RIGHT - 10);
          runner.y = R.clamp(runner.y + runner.vy * effBrake * effDt, R.BASELINE_Y + 14, R.HALFCOURT_Y - 16);

          if (stallingAtRim) {
            rimStallTimer += dt * (aimingFinish ? 0.45 : 1.0);
            if (rimStallTimer > 0.25 && feedbackTimer <= 0 && !dunkReady) {
              showFeedback('⚠️ FINALIZA AGORA!', '#F59E0B', 0.45);
            }
          } else {
            rimStallTimer = 0;
          }

          // =================================================================
          // UNIFIED TEAM DEFENSE UPDATE DURING DRIVE:
          //   Coordinates On-Ball chase/cut-off, Help-Side Rim Reaction
          //   (commit_charge / commit_contest / stunt_fake / stay_shooter),
          //   Weak-Side X-Out rotations, Screen Coverages & Proactive Steering!
          // =================================================================
          var drvSlideDt = aimingFinish ? (dt * 0.35) : (dt * 0.85);
          var driveStepDt = (stallingAtRim && rimStallTimer > 0.22) ? (dt * (aimingFinish ? 0.50 : 1.0)) : effDt;
          if (defAI) {
            stepTeamDefense(driveStepDt, {
              stallingAtRim: stallingAtRim,
              stumbleSlideDt: drvSlideDt,
              minY: R.HOOP_Y + 18,
              maxY: R.HALFCOURT_Y - 14
            });
          }

          // Predictable contact with firmly planted Help Defender (resolved BEFORE sprites overlap!):
          if (helpDef && helpDef.phase === 'committed' && helpDef.planted && R.dist(runner.x, runner.y, helpDef.x, helpDef.y) < 25.0) {
            startChargeImpact(
              helpDef,
              'FALTA ATACANTE NA AJUDA!! O defesa fixou os pés fora da área restrita — abre para o 3PT ou tenta Posterizar!',
              -0.56
            );
            return;
          }

          // Chasedown Block by Help Defender if stalled under the rim!
          if (helpDef && stallingAtRim && rimStallTimer > 0.35 && R.dist(runner.x, runner.y, helpDef.x, helpDef.y) < 26) {
            helpDef.jumpZ = 24;
            R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 18);
            if (audio) audio.block();
            if (env.triggerShake) env.triggerShake(3.6, 0.16);
            ball.x = runner.x;
            ball.y = runner.y - 4;
            ball.z = 22;
            ball.vx = (Math.random() < 0.5 ? -1 : 1) * 68;
            ball.vy = -32;
            ball.vz = 54;
            startLooseBallScramble('block', {
              result: {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.44,
                commentary: 'Abrandaste demasiado debaixo do cesto e a ajuda defensiva chegou para o ABAFÃO!!'
              },
              banner: 'ABAFÃO!',
              color: '#DF2935'
            }, 'Abafão! Bola solta — disputa o ressalto...');
            return;
          }

          // Chasedown Block if runner slowed/stalled under the basket and on-ball defender caught up!
          if (stallingAtRim && rimStallTimer > 0.28 && R.dist(runner.x, runner.y, guard.x, guard.y) < 22) {
            guard.jumpZ = 24;
            R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 18);
            if (audio) audio.block();
            if (env.triggerShake) env.triggerShake(3.6, 0.16);
            ball.x = runner.x;
            ball.y = runner.y - 4;
            ball.z = 22;
            ball.vx = (Math.random() < 0.5 ? -1 : 1) * 68;
            ball.vy = -32;
            ball.vz = 54;
            startLooseBallScramble('block', {
              result: {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.42,
                commentary: 'Abrandaste demasiado debaixo do cesto e o defesa recuperou para o ABAFÃO!!'
              },
              banner: 'ABAFÃO!',
              color: '#DF2935'
            }, 'Abafão! Bola solta — disputa o ressalto...');
            return;
          }

          // Recompute exact hoop-relative orientation after movement for contact resolution
          var postAx = getHoopAxes();
          var pRelX = guard.x - runner.x;
          var pRelY = guard.y - runner.y;
          var postAlong = pRelX * postAx.ux + pRelY * postAx.uy;
          var postPerp = pRelX * postAx.px + pRelY * postAx.py;
          var absPostPerp = Math.abs(postPerp);

          // Clean, Predictable Hoop-Oriented Containment (resolved BEFORE sprites overlap!):
          //   1. Trailing behind: defender stays cleanly behind the hip (no RNG surprise fouls or teleports!).
          //   2. Front containment (guard squarely in front at dist < 25.5px):
          //      - First bump with space -> clean Bump & Step-Back recoil!
          //      - Otherwise -> runner gathers cleanly in front of the defender (no chaotic fumble/overlap!),
          //        letting you pull up, pass, or re-cross with 100% visual clarity!
          var hitRadius = 25.5;
          if (guard.stumbleTimer <= 0 && guard.avoidFoulTimer <= 0 && R.dist(runner.x, runner.y, guard.x, guard.y) < hitRadius) {
            var isTrailing = guard.beaten || postAlong <= -2;
            if (isTrailing) {
              guard.beaten = true;
              guard.avoidFoulTimer = 0.45;
              var yieldSign = postPerp >= 0 ? 1 : -1;
              guard.x = R.clamp(runner.x - postAx.ux * 22 + postAx.px * yieldSign * 16, 26, R.W - 26);
              guard.y = R.clamp(runner.y - postAx.uy * 22 + postAx.py * yieldSign * 16, R.HOOP_Y + 20, R.HALFCOURT_Y - 18);
            } else {
              var canBumpStepback = bumpResetCount < 1 && distToHoop > 52;
              if (canBumpStepback) {
                bumpResetCount += 1;
                state = 'bump_recoil';
                drag.active = false;
                drag.mode = 'undecided';
                runner.vx = 0;
                runner.vy = 0;
                guard.vx = 0;
                guard.vy = 0;

                var pushSide = postPerp >= 0 ? 1 : -1;
                var defPushBack = R.clamp(25 - eliteDef * 7 + spdQ * 4, 16, 28);
                var runStepBack = R.clamp(20 + dribQ * 5, 17, 25);

                bumpRecoil = {
                  t: 0,
                  dur: 0.24,
                  rStartX: runner.x,
                  rStartY: runner.y,
                  rEndX: R.clamp(runner.x - postAx.ux * runStepBack - postAx.px * pushSide * 6, 30, R.W - 30),
                  rEndY: R.clamp(runner.y - postAx.uy * runStepBack - postAx.py * pushSide * 6, isLowPost ? isoMinY : 126, 258),
                  gStartX: guard.x,
                  gStartY: guard.y,
                  gEndX: R.clamp(guard.x + postAx.ux * defPushBack + postAx.px * pushSide * 9, 28, R.W - 28),
                  gEndY: R.clamp(guard.y + postAx.uy * defPushBack + postAx.py * pushSide * 9, R.HOOP_Y + 26, 236)
                };

                guard.balance = Math.min(guard.balance, 36 + eliteDef * 14);
                guard.balRegenDelay = R.clamp(0.75 - eliteDef * 0.22, 0.48, 0.78);
                guard.reactTimer = R.clamp(0.32 - eliteDef * 0.10, 0.18, 0.34);
                guard.postBumpTimer = R.clamp(0.95 - eliteDef * 0.20, 0.65, 0.98);
                guard.beaten = false;

                bumpShakeTimer = 0.14;
                bumpShakeDur = 0.14;
                if (env.triggerShake) env.triggerShake(3.0, 0.14);
                bumpStepbackTimer = R.clamp(1.25 - eliteDef * 0.30, 0.85, 1.30);
                openSeparationPocket(1.18 - eliteDef * 0.16);

                var midX = (runner.x + guard.x) * 0.5;
                var midY = (runner.y + guard.y) * 0.5;
                crossRings.push({ x: midX, y: midY, life: 1.0, color: '#FACC15' });
                R.spawnBurst(env.particles, midX, midY, '#FACC15', 14);
                if (audio) audio.bounce();
                showFeedback('💥 BUMP · STEP-BACK!', '#FACC15', 0.95);
                enforceCourtSpacing(true);
                return;
              }

              // Clean containment gather: keep both players separated and return to controlled gather!
              runner.vx = 0;
              runner.vy = 0;
              guard.vx = 0;
              guard.vy = 0;
              runner.x = R.clamp(guard.x - postAx.ux * 27, isoMinX, isoMaxX);
              runner.y = R.clamp(guard.y - postAx.uy * 27, R.HOOP_Y + 34, isoMaxY);
              state = 'iso';
              drag.active = false;
              drag.mode = 'undecided';
              if (audio && audio.squeak) audio.squeak();
              showFeedback('🛡️ FECHOU! LANÇA OU FINTA!', '#F59E0B', 0.85);
              enforceCourtSpacing(true);
              return;
            }
          }

          enforceCourtSpacing(false);

          ball.x = runner.x + 10;
          ball.y = runner.y - 3;
          ball.z = Math.abs(Math.sin(runner.dribblePhase)) * 10 + 5;

          // Safety cap if somehow stalled under the rim with no defender close yet (> 1.8s)
          if (rimStallTimer >= 1.8) {
            if (audio) audio.block();
            R.spawnBurst(env.particles, runner.x, R.projectY(runner.y, 18), '#DF2935', 16);
            if (env.triggerShake) env.triggerShake(3.6, 0.16);
            ball.x = runner.x;
            ball.y = runner.y - 4;
            ball.z = 22;
            ball.vx = (Math.random() < 0.5 ? -1 : 1) * 68;
            ball.vy = -32;
            ball.vz = 54;
            startLooseBallScramble('block', {
              result: {
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.42,
                commentary: 'Hesitaste demasiado debaixo do cesto e a defesa fechou-te para o abafão!'
              },
              banner: 'ABAFÃO!',
              color: '#DF2935'
            }, 'Abafão! Bola solta — disputa o ressalto...');
            return;
          }
          return;
        }

        // =================================================================
        // PHASE 3: 2.5D UNIFIED BALL FLIGHT (Outcome-driven: Basket, Alley-Oop, Drive-Dunk, Catch & Shoot, or Deflection!)
        // =================================================================
        var flightTeammates = allowAct('pass') ? refreshAllTeammates() : [];
        if (defAI) {
          stepTeamDefense(dt, { minY: R.HOOP_Y + 18, maxY: R.HALFCOURT_Y - 14 });
        }
        enforceCourtSpacing(true);
        if (!ball.flying) return;
        var subSteps = 2;
        var subDt = dt / subSteps;
        var spin = env.getSpin();

        for (var s = 0; s < subSteps; s++) {
          var prevX = ball.x, prevY = ball.y, prevZ = ball.z;
          ball.flightTime += subDt;
          if (!ball.scored && ball.floorBounces === 0) {
            ball.vx += (-spin.x * (ball.intent === 'pass' ? 42 : 50)) * subDt;
          }
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          ball.vz -= R.GRAVITY * ball.gravityMult * subDt;
          ball.z += ball.vz * subDt;
          ball.peakZ = Math.max(ball.peakZ || 0, ball.z);
          ball.spin += subDt * (ball.floorBounces > 0 ? 5 : 11);

          if (s === 0 && ball.intent === 'pass') {
            passTrail.push({ x: ball.x, y: R.projectY(ball.y, Math.max(0, ball.z)) });
            if (passTrail.length > 10) passTrail.shift();
          }
          if (s === 0 && ball.intent !== 'pass') {
            shotTrail.push({ x: ball.x, y: R.projectY(ball.y, Math.max(0, ball.z)) });
            if (shotTrail.length > 14) shotTrail.shift();
          }

          // Off-ball defenders can deflect low passes -> loose-ball scramble
          if (ball.intent === 'pass' && !env.isFinished() && !ball.scored && ball.flightTime > 0.06 && ball.z < (ball.styleId === 'bounce' ? 20 : 26)) {
            var passDefs = [];
            if (helpDef) passDefs.push(helpDef);
            if (screenDef) passDefs.push(screenDef);
            for (var pd = 0; pd < extraDefenders.length; pd++) passDefs.push(extraDefenders[pd]);
            var interR = ball.styleId === 'bounce' ? 10.5 : 13.5;
            for (var pi = 0; pi < passDefs.length; pi++) {
              var pdf = passDefs[pi];
              if (R.dist(ball.x, ball.y, pdf.x, pdf.y) < interR) {
                pdf.jumpZ = 18;
                ball.vx = -ball.vx * 0.35 + (Math.random() - 0.5) * 34;
                ball.vy = Math.abs(ball.vy) * 0.45 + 28;
                ball.vz = Math.max(28, ball.vz * 0.4);
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                startLooseBallScramble('deflect', {
                  result: {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.40,
                    commentary: 'Passe intercetado na linha de passe! Antecipa melhor o corte do colega!'
                  },
                  banner: 'INTERCETADO!',
                  color: '#DF2935'
                }, 'Passe desviado! Disputa a bola...');
                return;
              }
            }
          }

          // Unified outcome-driven teammate catch (works on passes, lobs, AND off-target shots!)
          if (!env.isFinished() && !ball.scored && flightTeammates.length && PH && PH.tryTeammateCatch) {
            var catchR = 23 + (passSkill / 99) * 10 * env.energyFactor;
            var catchHit = PH.tryTeammateCatch(flightTeammates, ball, {
              origin: runner,
              allowShoot: allowAct('shoot'),
              catchR: catchR
            });
            if (catchHit) {
              ball.flying = false;
              var catchTm = catchHit.teammate;
              var catchPlan = catchHit.plan;
              R.spawnBurst(env.particles, catchTm.x, R.projectY(catchTm.y, ball.z), (catchPlan.kind === 'alley_oop' || catchPlan.kind === 'drive_dunk') ? '#F6AE2D' : '#2EAD4B', 16);
              assistSeq = PH.createAssistSequence({
                teammate: catchTm,
                plan: catchPlan,
                catchZ: ball.z,
                isAlleyOop: catchPlan.isAlleyOop,
                isPutback: catchPlan.isPutback,
                isBouncePass: ball.hasBounced,
                wasDriveKick: Boolean(ball.shotFromDrive),
                audio: audio,
                particles: env.particles,
                triggerShake: env.triggerShake,
                onNetScore: function () { netRipple = 1.0; },
                onComplete: function (out) { env.finish(out.result, out.banner, out.color); }
              });
              return;
            }
          }

          // Block check if unbeaten on-ball defender OR committed help defender is right in shot path!
          if (!env.isFinished() && !ball.scored && ball.intent !== 'pass' && ball.flightTime > 0.04 && ball.flightTime < 0.34) {
            var blockers = [];
            if (!guard.beaten && guard.stumbleTimer <= 0) blockers.push(guard);
            if (helpDef && (helpDef.phase === 'committed' || helpDef.phase === 'contesting')) blockers.push(helpDef);
            for (var bi = 0; bi < blockers.length; bi++) {
              var blk = blockers[bi];
              var dB = R.dist(ball.x, ball.y, blk.x, blk.y);
              var reachZ = 28 + blk.jumpZ * 0.50;
              if (dB < 13.5 && ball.z < reachZ) {
                blk.jumpZ = 22;
                ball.vx = -ball.vx * 0.35;
                ball.vy = Math.abs(ball.vy) * 0.5 + 35;
                ball.vz = 36;
                R.spawnBurst(env.particles, ball.x, R.projectY(ball.y, ball.z), '#DF2935', 16);
                if (audio) audio.block();
                if (env.triggerShake) env.triggerShake(3.6, 0.16);
                startLooseBallScramble('block', {
                  result: {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3,
                    ratingDelta: -0.40,
                    commentary: blk === helpDef
                      ? 'ABAFÃO DA AJUDA!! Quando o defesa de ajuda fecha no aro, abre para o colega 3PT no canto!'
                      : 'ABAFÃO!! O defesa estava colado — desequilibra-o com crossover antes de lançar!'
                  },
                  banner: 'ABAFÃO!',
                  color: '#DF2935'
                }, 'Abafão! Bola solta — disputa o ressalto...');
                return;
              }
            }
          }

          // Glass Backboard Collision (any flying ball — outcome-driven!)
          var crossedF2B = prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0;
          if (crossedF2B) {
            var frac = (R.BACKBOARD_Y - prevY) / (ball.y - prevY);
            var hitX = prevX + (ball.x - prevX) * frac;
            var hitZ = prevZ + (ball.z - prevZ) * frac;
            if (Math.abs(hitX - R.HOOP_X) <= R.BACKBOARD_HALF_W + 3 && hitZ >= R.BACKBOARD_Z_MIN - 3 && hitZ <= R.BACKBOARD_Z_MAX + 3) {
              ball.x = hitX; ball.y = R.BACKBOARD_Y + 2.5; ball.z = hitZ;
              ball.vy = -ball.vy * 0.50;
              ball.vx = ball.vx * 0.65 - spin.x * 24;
              ball.vz = ball.vz * 0.78;
              if (allowAct('shoot') && Math.abs(hitX - R.HOOP_X) <= 16 && hitZ >= R.RIM_Z && hitZ <= R.RIM_Z + 28) {
                var dropT = Math.max(0.20, (Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * R.GRAVITY * (ball.z - R.RIM_Z))) + ball.vz) / R.GRAVITY);
                ball.vx = ball.vx * 0.42 + ((R.HOOP_X - ball.x) / dropT) * 0.58;
                ball.vy = ball.vy * 0.42 + ((R.HOOP_Y - ball.y) / dropT) * 0.58;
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
            var activeSk = ball.shotIs3 ? shoot3Skill : (ball.shotFromDrive ? finishSkill : shoot2Skill);
            var activeSkQ = R.clamp((activeSk - 20) / 79, 0, 1);
            var bumpBonus = ball.shotFromBump ? (1.15 + activeSkQ * 1.05 - eliteDef * 0.45) : 0;
            var spaceTouchBonus = ball.shotFromBump
              ? Math.max(0.65, bumpBonus)
              : (ball.shotInSpacePocket ? (0.85 + activeSkQ * 1.15) : 0);
            var swishR = 8.4 + (activeSk / 99) * 3.4 * env.energyFactor + spaceTouchBonus + (env.hotHand ? 0.8 : 0);
            var rimOuterR = R.RIM_RADIUS + 5.2 + spaceTouchBonus * 0.5;

            if (allowAct('shoot') && dHoop <= swishR) {
              ball.scored = true;
              ball.x = R.HOOP_X; ball.y = R.HOOP_Y;
              ball.vx *= 0.18; ball.vy *= 0.18;
              ball.vz = Math.max(ball.vz * 0.45, -80);
              netRipple = 1.0;
              R.spawnBurst(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 28);
              if (env.hotHand && R.spawnFlameParticles) {
                R.spawnFlameParticles(env.particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), 18);
              }
              if (audio) audio.swish();

              if (!env.isFinished()) {
                var pts = ball.shotIs3 ? 3 : 2;
                var qual = (ball.rimHits === 0 || ball.shotFromBump) ? 'perfect' : 'good';
                var closeDrive = ball.shotFromDrive && R.dist(runner.x, runner.y, R.HOOP_X, R.HOOP_Y) < 88;
                var underdogBonus = (ball.shotFromBump && skillDiff <= -8) ? 0.12 : 0;
                var bumpReward = ball.shotFromBump ? (0.24 + underdogBonus) : 0;
                var ankleBonus = runner.brokeAnkles ? 0.18 : 0;
                var banner = ball.shotFromBump
                  ? (ball.shotIs3 ? 'BUMP STEP-BACK 3PT!! 🔥' : 'STEP-BACK DE CONTACTO!! 🔥')
                  : (runner.brokeAnkles
                    ? (ball.shotIs3 ? 'ANKLE BREAKER 3PT!!' : 'ANKLE BREAKER!! 🔥')
                    : (ball.shotIs3 ? 'STEP-BACK 3PT!!' : (ball.banked ? 'BANDEJA TABELA!' : (closeDrive ? 'PENETRAÇÃO LIMPA!' : 'PULL-UP 2PT!'))));
                env.finish({
                  success: true,
                  quality: qual,
                  points: pts,
                  made2: ball.shotIs3 ? 0 : 1,
                  made3: ball.shotIs3 ? 1 : 0,
                  assist: 0, steal: 0, rebound: 0,
                  drive: ball.shotFromDrive ? 1 : 0,
                  shotAttempt: true,
                  shotIs3: ball.shotIs3,
                  ratingDelta: (qual === 'perfect' ? 0.90 : 0.70) + ankleBonus + bumpReward + (ball.shotIs3 ? 0.12 : 0),
                  commentary: ball.shotFromBump
                    ? (ball.shotIs3
                      ? 'STEP-BACK DE SUPERESTRELA!! Provocaste o contacto, empurraste o defesa para trás e meteste o triplo! (+3 PTS)'
                      : 'BUMP & STEP-BACK DE ELITE!! Criaste espaço com o corpo contra a marcação e finalizaste com classe! (+2 PTS)')
                    : (runner.brokeAnkles
                      ? (ball.shotIs3
                        ? 'QUEBRA DE RINS + TRIPLO!! Deixaste o defesa no chão e fuzilaste de fora! (+3 PTS)'
                        : 'CROSSOVER MORTÍFERO!! Desequilibraste o defesa no 1v1 e finalizaste com classe! (+2 PTS)')
                      : (ball.shotFromDrive
                        ? (ball.banked ? 'Penetração limpa e bandeja macia na tabela! (+2 PTS)' : 'Primeiro passo explosivo e finalização no aro! (+2 PTS)')
                        : (ball.shotIs3 ? 'Pull-up de 3 pontos em isolamento! (+3 PTS)' : 'Pull-up limpo de meia-distância no 1v1! (+2 PTS)')))
                }, banner, (qual === 'perfect' || runner.brokeAnkles || ball.shotFromBump) ? '#F6AE2D' : '#2EAD4B');
              }
            } else if (dHoop <= rimOuterR && ball.rimHits < 2) {
              ball.rimHits += 1;
              if (audio) audio.rimHit();
              if (env.triggerShake) env.triggerShake(2.2, 0.10);
              var nAng = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
              ball.z = R.RIM_Z + 1.5;
              ball.vx = Math.cos(nAng) * 70;
              ball.vy = Math.sin(nAng) * 70 + 16;
              ball.vz = 62;
            }
          }

          // Floor bounce handling + authentic FIBA out-of-bounds checks
          if (ball.z <= 0) {
            ball.z = 0;
            var floorOob = (!ball.scored && R.getOutOfBounds) ? R.getOutOfBounds(ball) : null;
            if (floorOob && !env.isFinished()) {
              ball.flying = false;
              var isPassF = ball.intent === 'pass';
              env.finish({
                success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                steal: 0, rebound: 0, drive: 0,
                turnover: isPassF,
                shotAttempt: !isPassF,
                shotIs3: !isPassF && Boolean(ball.shotIs3),
                ratingDelta: -0.38,
                commentary: (isPassF ? 'Passe fora pela ' : 'A bola saiu pela ') + floorOob.label + '!'
              }, isPassF ? 'PASSE FORA!' : 'BOLA FORA!', '#DF2935');
              return;
            }
            if (ball.canBounce && !ball.hasBounced) {
              ball.hasBounced = true;
              ball.vz = Math.abs(ball.vz) * 0.85 + 65;
              bounceRings.push({ x: ball.x, y: ball.y, life: 1.0, color: '#38BDF8' });
              if (audio) audio.bounce();
            } else if (ball.intent === 'pass') {
              if (ball.vz < -18) {
                ball.vz = Math.abs(ball.vz) * 0.42;
                ball.floorBounces += 1;
                if (audio) audio.bounce();
              } else {
                ball.vz = 0;
              }
              ball.vx *= 0.965;
              ball.vy *= 0.965;
              if (!ball.scored && !env.isFinished() && Math.hypot(ball.vx, ball.vy) < 18 && ball.flightTime > 0.35) {
                startLooseBallScramble('deflect', {
                  result: {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, turnover: true, ratingDelta: -0.38,
                    commentary: 'Passe curto sem recetor! A defesa recuperou a bola solta.'
                  },
                  banner: 'PERDA DE BOLA!',
                  color: '#DF2935'
                }, 'Bola solta no campo...');
                return;
              }
            } else {
              ball.vz = Math.abs(ball.vz) * 0.5;
              ball.vx *= 0.88; ball.vy *= 0.88;
              if (ball.vz > 18) {
                ball.floorBounces += 1;
                if (audio) audio.bounce();
              } else {
                ball.vz = 0;
              }
              if (!ball.scored && !env.isFinished() && ball.floorBounces >= 1) {
                startLooseBallScramble('miss', {
                  result: {
                    success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
                    steal: 0, rebound: 0, drive: 0, shotAttempt: true, shotIs3: ball.shotIs3,
                    ratingDelta: -0.38,
                    commentary: ball.shotFromDrive
                      ? 'A bandeja bateu no aro e saiu! Controla a força na finalização!'
                      : 'Lançamento ao lado no 1v1! Disputa o ressalto.'
                  },
                  banner: 'AO LADO!',
                  color: '#DF2935'
                }, 'Lançamento ao lado! Bola solta — disputa o ressalto...');
                return;
              }
            }
          }

          var airOob = (!ball.scored && R.getOutOfBounds) ? R.getOutOfBounds(ball) : null;
          if (!ball.scored && !env.isFinished() && (airOob || ball.flightTime > 2.8)) {
            ball.flying = false;
            var isPassOut = ball.intent === 'pass';
            var oobLabel = airOob ? airOob.label : (isPassOut ? 'linha lateral' : 'linha final');
            env.finish({
              success: false, quality: 'miss', points: 0, made2: 0, made3: 0, assist: 0,
              steal: 0, rebound: 0, drive: 0,
              turnover: isPassOut,
              shotAttempt: !isPassOut,
              shotIs3: !isPassOut && Boolean(ball.shotIs3),
              ratingDelta: -0.38,
              commentary: (isPassOut ? 'Passe demasiado longo pela ' : 'A bola saiu pela ') + oobLabel + '!'
            }, isPassOut ? 'PASSE FORA!' : 'BOLA FORA!', '#DF2935');
            return;
          }
        }
      },

      draw: function () {
        var shake = dunkSeq ? dunkSeq.getShake() : (assistSeq ? assistSeq.getShake() : { x: 0, y: 0 });
        if (bumpShakeTimer > 0 && !dunkSeq && !assistSeq) {
          var bMag = (bumpShakeTimer / Math.max(0.05, bumpShakeDur)) * 3.6;
          shake = { x: (Math.random() - 0.5) * bMag * 2, y: (Math.random() - 0.5) * bMag * 2 };
        }
        ctx.save();
        ctx.translate(shake.x, shake.y);

        R.drawHalfCourt(ctx, env.courtTheme);
        if (PH) PH.drawBounceRings(ctx, bounceRings);

        // Crossover, shoulder-bump, & charge impact pulse rings
        crossRings.forEach(function (r) {
          var prog = 1 - r.life;
          ctx.strokeStyle = r.color === '#EF4444'
            ? ('rgba(239, 68, 68, ' + (r.life * 0.90).toFixed(2) + ')')
            : (r.color === '#FACC15'
              ? ('rgba(250, 204, 21, ' + (r.life * 0.85).toFixed(2) + ')')
              : ('rgba(56, 189, 248, ' + (r.life * 0.75).toFixed(2) + ')'));
          ctx.lineWidth = r.color === '#38BDF8' ? 2 : 3.2;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 12 + prog * (r.color === '#38BDF8' ? 18 : 30), 0, Math.PI * 2);
          ctx.stroke();
        });

        var adv = getDriveAdvantage();
        var dunkOppDraw = getDunkOpp();
        var dunkReady = Boolean(dunkOppDraw);

        // Top-left HUD: Mode Pill (defer clock to keyMomentAdapter when an external shot clock is active)
        var urgentHudClock = state === 'iso' && (hasExternalShotClock
          ? Boolean(env.isShotClockExpired && env.isShotClockExpired())
          : shotClock <= 2.2);
        ctx.fillStyle = 'rgba(15,23,34,0.88)';
        ctx.fillRect(12, 8, 124, 20);
        ctx.strokeStyle = urgentHudClock ? '#EF4444' : '#38506B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(12, 8, 124, 20);
        ctx.fillStyle = urgentHudClock ? '#FCA5A5' : '#FFFFFF';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        var isoOnlyShootPass = !allowAct('drive') && !allowAct('crossover');
        ctx.fillText(
          state === 'driving' || state === 'dunking'
            ? '⚡ PENETRAÇÃO!'
            : (isoOnlyShootPass
              ? (hasExternalShotClock ? '🏀 LÊ O ATAQUE' : ('⏱️ ATAQUE · ' + shotClock.toFixed(1) + 's'))
              : (hasExternalShotClock
                ? ('🏀 ISO · DRB ' + dribSkill)
                : ('⏱️ ISO · ' + shotClock.toFixed(1) + 's · DRB ' + dribSkill))),
          17, 18
        );

        // Top-right HUD: Real-time Advantage Read (strictly honoring allowed actions!)
        var statusBg = 'rgba(15,23,34,0.88)';
        var statusBorder = '#38506B';
        var statusColor = '#E2E8F0';
        var statusTxt = '🔴 DEFESA FECHADO';
        if (dunkOppDraw && dunkOppDraw.mode === 'poster') {
          statusBg = 'rgba(185, 28, 28, 0.95)';
          statusBorder = '#FACC15';
          statusColor = '#FFFFFF';
          statusTxt = '💥 TOCA: POSTERIZAR!!';
        } else if (dunkReady) {
          statusBg = 'rgba(242, 84, 27, 0.94)';
          statusBorder = '#FACC15';
          statusColor = '#FFFFFF';
          statusTxt = '🔥 TOCA: AFUNDAR!';
        } else if (state === 'driving' && helpDef && (helpDef.phase === 'committed' || helpDef.phase === 'contesting')) {
          statusBg = 'rgba(242, 84, 27, 0.92)';
          statusBorder = '#FACC15';
          statusColor = '#FACC15';
          statusTxt = allowAct('pass')
            ? (helpDef.planted ? '🚨 AJUDA PLANTADA · PASSA 3PT!' : '🤝 AJUDA A FECHAR · PASSA 3PT!')
            : '🚨 AJUDA A FECHAR!';
        } else if (state === 'driving' && helpDef && helpDef.phase === 'staying') {
          statusBg = 'rgba(22, 101, 52, 0.92)';
          statusBorder = '#2EAD4B';
          statusColor = '#86EFAC';
          statusTxt = '🎯 ARO LIVRE · FINALIZA!';
        } else if (state === 'driving') {
          statusBg = 'rgba(22, 101, 52, 0.92)';
          statusBorder = '#2EAD4B';
          statusColor = '#FFFFFF';
          statusTxt = (helpDef && allowAct('pass')) ? '🧠 LÊ A AJUDA (AJD)!' : '🎯 ARRASTA P/ FINALIZAR';
        } else if (state === 'bump_recoil' || bumpStepbackTimer > 0) {
          statusBg = 'rgba(242, 84, 27, 0.92)';
          statusBorder = '#FACC15';
          statusColor = '#FACC15';
          statusTxt = '🔥 STEP-BACK ABERTO!';
        } else if (guard.stumbleTimer > 0) {
          statusBg = 'rgba(242, 84, 27, 0.92)';
          statusBorder = '#FACC15';
          statusColor = '#FACC15';
          statusTxt = allowAct('drive') ? '🔥 TORNOZELOS! ATACA!' : '🔥 ESPAÇO ABERTO!';
        } else if (adv.status === 'wide_open') {
          statusBg = 'rgba(22, 101, 52, 0.92)';
          statusBorder = '#2EAD4B';
          statusColor = '#86EFAC';
          statusTxt = allowAct('drive')
            ? '🟢 CORREDOR ABERTO!'
            : (allowAct('shoot') && allowAct('pass')
              ? '🟢 ABERTO · LANÇA/PASSA!'
              : (allowAct('shoot') ? '🟢 LANÇAMENTO ABERTO!' : '🟢 PASSE ABERTO!'));
        } else if (spacePocketTimer > 0) {
          statusBg = 'rgba(14, 116, 144, 0.90)';
          statusBorder = '#38BDF8';
          statusColor = '#BAE6FD';
          statusTxt = allowAct('shoot') ? '🎯 JANELA DE LANÇAMENTO!' : '🎯 JANELA DE PASSE!';
        } else if (adv.status === 'edge') {
          statusBorder = '#F59E0B';
          statusColor = '#FCD34D';
          statusTxt = allowAct('drive') ? '🟡 MEIO PASSO!' : '🟡 ESPAÇO PARCIAL';
        }
        ctx.fillStyle = statusBg;
        ctx.fillRect(R.W - 144, 8, 132, 20);
        ctx.strokeStyle = statusBorder;
        ctx.strokeRect(R.W - 144, 8, 132, 20);
        ctx.fillStyle = statusColor;
        ctx.textAlign = 'right';
        ctx.fillText(statusTxt, R.W - 16, 18);

        // Open lane attack chevron when defender is unbalanced / out of position (only when drive is allowed!)
        if (allowAct('drive') && state === 'iso' && adv.status !== 'walled' && !env.isFinished()) {
          var lanePt = getOpenLaneMarker();
          var isWide = adv.status === 'wide_open';
          ctx.fillStyle = isWide ? 'rgba(46, 173, 75, 0.28)' : 'rgba(245, 158, 11, 0.20)';
          ctx.strokeStyle = isWide ? '#2EAD4B' : '#F59E0B';
          ctx.lineWidth = isWide ? 2.4 : 1.8;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(lanePt.x, lanePt.y, isWide ? 20 : 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isWide ? '⬆ ATACAR' : '⬆', lanePt.x, lanePt.y);
        }

        // Subtle diegetic visual cues (NO exposed health bar!):
        // 1. Stumble ring when ankles break, OR subtle amber lean arc when visibly off-balance!
        if (guard.stumbleTimer > 0 && !env.isFinished()) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(guard.x, guard.y, 17, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (state === 'iso' && guard.balance < 45 && !env.isFinished()) {
          var leanAng = Math.atan2(guard.vy || 0, guard.vx || (guard.x >= runner.x ? 1 : -1));
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(guard.x, guard.y, 15.5, leanAng - 0.85, leanAng + 0.85);
          ctx.stroke();
        }

        // 2. Subtle cyan/gold rhythm arc around TU while Separation Shot Pocket or Bump Step-Back is active!
        if ((state === 'iso' || state === 'bump_recoil') && (spacePocketTimer > 0 || bumpStepbackTimer > 0) && !env.isFinished()) {
          var pFrac = R.clamp(spacePocketTimer / Math.max(0.2, spacePocketMax), 0, 1);
          ctx.strokeStyle = bumpStepbackTimer > 0
            ? ('rgba(250, 204, 21, ' + (0.55 + pFrac * 0.45).toFixed(2) + ')')
            : ('rgba(56, 189, 248, ' + (0.45 + pFrac * 0.45).toFixed(2) + ')');
          ctx.lineWidth = bumpStepbackTimer > 0 ? 2.8 : 2.4;
          ctx.beginPath();
          ctx.arc(runner.x, runner.y, 16.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.15, pFrac));
          ctx.stroke();
        }

        if (dunkOppDraw && DH) {
          DH.drawDunkCue(ctx, runner, clockMs, dunkOppDraw.mode);
        }

        // Draw active teammates (corner 3PT, rolling ★ screener, extras), trails & cues
        var drawTeammates = refreshAllTeammates();
        if (ball.flying && ball.intent === 'pass' && passTrail.length > 1) {
          var ptCol = ball.styleId === 'lob' ? '246,174,45' : (ball.styleId === 'bounce' ? '56,189,248' : '46,173,75');
          for (var ti = 0; ti < passTrail.length; ti++) {
            var tf = (ti + 1) / passTrail.length;
            ctx.fillStyle = 'rgba(' + ptCol + ',' + (tf * 0.45).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(passTrail[ti].x, passTrail[ti].y, 2.2 + tf * 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (shotTrail.length > 1 && R.drawBallTrail) {
          R.drawBallTrail(ctx, shotTrail, { hotHand: env.hotHand });
        }
        if (screener && !screener.rolling) {
          if (allowAct('pass') && !assistSeq && PH) PH.drawTeammateCue(ctx, screener, clockMs, false);
          R.drawPlayerSprite(ctx, screener.x, screener.y, '#2EAD4B', 'SCR', 11.5, '#86EFAC', Math.atan2(R.HOOP_Y - screener.y, R.HOOP_X - screener.x), screener.jumpZ);
        }
        for (var tdi = 0; tdi < drawTeammates.length; tdi++) {
          var dtm = drawTeammates[tdi];
          if (allowAct('pass') && !assistSeq && PH) PH.drawTeammateCue(ctx, dtm, clockMs, false);
          var tmHighlight = (helpDef && (helpDef.phase === 'committed' || helpDef.phase === 'contesting') && dtm === cornerTm)
            ? '#FACC15'
            : (dtm.alley ? '#F6AE2D' : '#86EFAC');
          R.drawPlayerSprite(ctx, dtm.x, dtm.y, '#2EAD4B', dtm.label, 11.5, tmHighlight, Math.atan2(R.HOOP_Y - dtm.y, R.HOOP_X - dtm.x), dtm.jumpZ);
        }

        if (screenDef) {
          R.drawPlayerSprite(
            ctx, screenDef.x, screenDef.y,
            '#B91C1C', screenDef.label || 'BIG', 11,
            screenDef.coverage === 'hedge' ? '#FACC15' : null,
            Math.atan2(runner.y - screenDef.y, runner.x - screenDef.x),
            screenDef.jumpZ
          );
        }
        for (var edd = 0; edd < extraDefenders.length; edd++) {
          var edf = extraDefenders[edd];
          R.drawPlayerSprite(
            ctx, edf.x, edf.y, '#DF2935', edf.label || 'DEF', 10.5,
            null, Math.atan2(runner.y - edf.y, runner.x - edf.x), edf.jumpZ
          );
        }

        if (helpDef) {
          // Oriented red Charge shield arc facing the driver when Help Defender commits & plants!
          if (helpDef.phase === 'committed' && !env.isFinished()) {
            var faceAng = Math.atan2(runner.y - helpDef.y, runner.x - helpDef.x);
            ctx.strokeStyle = helpDef.planted ? '#EF4444' : 'rgba(245, 158, 11, 0.85)';
            ctx.lineWidth = helpDef.planted ? 3.4 : 2.2;
            ctx.beginPath();
            ctx.arc(helpDef.x, helpDef.y, 17, faceAng - 0.85, faceAng + 0.85);
            ctx.stroke();
          }
          R.drawPlayerSprite(
            ctx, helpDef.x, helpDef.y,
            (state === 'charge_impact' && chargeSeq && chargeSeq.def === helpDef) ? '#991B1B' : '#DF2935',
            'AJD', 11,
            helpDef.planted ? '#EF4444' : (helpDef.phase === 'committed' ? '#FACC15' : null),
            Math.atan2(runner.y - helpDef.y, runner.x - helpDef.x),
            helpDef.jumpZ
          );
        }

        R.drawPlayerSprite(
          ctx, guard.x, guard.y,
          (guard.beaten || guard.stumbleTimer > 0) ? '#991B1B' : (guard.balance < 45 ? '#B91C1C' : '#DF2935'),
          guard.label || 'DEF', 11.5,
          guard.stumbleTimer > 0 ? '#FACC15' : null,
          Math.atan2(runner.y - guard.y, runner.x - guard.x),
          guard.jumpZ
        );
        R.drawPlayerSprite(
          ctx, runner.x, runner.y, '#F26419', 'TU', 12,
          state === 'dunking' ? '#FACC15' : (state === 'driving' ? '#2EAD4B' : '#F6AE2D'),
          Math.atan2(R.HOOP_Y - runner.y, R.HOOP_X - runner.x),
          runner.jumpZ
        );

        // 2.5D Shot / Layup / Drive-and-Kick Pass Preview Trajectory
        var dCancelling = drag.active && drag.mode === 'shoot' && state !== 'ball_flight' && state !== 'dunking' && !assistSeq && PH && PH.isCancelZone(drag.cx - drag.sx, drag.cy - drag.sy, drag.movedDist);
        if (dCancelling) {
          PH.drawCancelCue(ctx, runner.x, runner.y);
          if (env.setPadCue) env.setPadCue('stumble', '✕ SOLTA PARA CANCELAR');
        } else if (drag.active && drag.mode === 'shoot' && drag.movedDist >= 10 && state !== 'ball_flight' && state !== 'dunking' && !assistSeq) {
          var launch = computeShotLaunch(drag.cx - drag.sx, drag.cy - drag.sy);
          if (launch) {
            var spin = env.getSpin();
            if (PH) PH.drawIntentReticle(ctx, launch.intent, launch.targetTm, launch.passLaunch && launch.passLaunch.style, clockMs);
            if (launch.intent === 'pass' && PH) {
              PH.drawPassPreview(ctx, runner.x, runner.y, launch.passLaunch, spin.x, 11);
            } else {
              var steps = 11;
              var stepDt = (launch.flightT * 0.78) / steps;
              var sx = runner.x, sy = runner.y, sz = 17;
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
        } else if (state !== 'ball_flight' && state !== 'dunking' && !assistSeq && !scramble && !env.isFinished()) {
          ctx.fillStyle = 'rgba(15,23,34,0.84)';
          ctx.fillRect(R.W / 2 - 134, R.H - 24, 268, 18);
          ctx.fillStyle = '#F6AE2D';
          ctx.font = 'bold 8.2px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            dunkOppDraw && dunkOppDraw.mode === 'poster'
              ? '💥 TOCA (TAP / ESPAÇO) PARA POSTERIZAR!!' + (allowAct('pass') && allowAct('shoot') ? ' · ↓ PASSAR/LANÇAR' : (allowAct('shoot') ? ' · ↓ LANÇAR' : (allowAct('pass') ? ' · ↓ PASSAR' : '')))
              : (dunkReady
                ? '🔥 TOCA (TAP / ESPAÇO) PARA AFUNDAR!' + (allowAct('shoot') ? ' · ↓ BANDEJA' : '')
                : (state === 'driving'
                  ? (allowAct('pass') && allowAct('shoot') && drawTeammates.length
                    ? '↓ ARRASTA: FINALIZAR OU PASSAR (★ / 3PT)!'
                    : (allowAct('pass') && !allowAct('shoot')
                      ? '↓ ARRASTA PARA PASSAR AO COLEGA!'
                      : '↓ ARRASTA PARA FINALIZAR (BANDEJA / TABELA)!'))
                  : buildIsoHint(false))),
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

        ctx.restore();
      },

      destroy: function () {
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', releaseGesture);
        canvas.removeEventListener('pointercancel', releaseGesture);
        if (dunkSeq && dunkSeq.destroy) dunkSeq.destroy();
      }
    };
  };
})(window.NSB);
