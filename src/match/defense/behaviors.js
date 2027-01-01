(function (NSB) {
  'use strict';

  NSB.match = NSB.match || {};
  NSB.match.defenseAI = NSB.match.defenseAI || {};

  /**
   * =========================================================================
   * MODULAR DEFENDER BEHAVIOR LIBRARY (behaviors.js)
   * =========================================================================
   * Pure, composable tactical behavior generators that return steering intents:
   *   1. onBallContain     - 1v1 isolation, balance, chase/cut-off, shading, closeout
   *   2. manOffBallShell   - First Line of Pass (tight/deny) vs Help Side (midline sag)
   *   3. helpRimReaction   - Charge / Contest / Stunt-Fake / Stay-Shooter + X-Out Rotation
   *   4. screenCoverage    - Over / Under / Drop / Hedge / Blitz / Switch / Ice / Auto
   *   5. zonePositioning   - 2-3, 3-2, 1-3-1, Box-and-1 with cohesive ball-tracking shifts
   */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function getSteering() {
    return NSB.match.defenseAI.steering;
  }

  function getGeometry() {
    return NSB.match.defenseAI.geometry;
  }

  // =========================================================================
  // 1. ON-BALL CONTAINMENT (Preserves drivingMode 1v1 feel + extends with shading)
  // =========================================================================
  function computeOnBallIntent(def, ctx, cfg, dt) {
    var R = ctx.R;
    var S = getSteering();
    var G = getGeometry();
    var ref = def.ref || def;
    var dPos = S.getActorXY(def);
    var bhPos = ctx.ballHandlerPos;
    var bh = ctx.ballHandler;
    var bhVx = (bh && typeof bh.vx === 'number') ? bh.vx : 0;
    var bhVy = (bh && typeof bh.vy === 'number') ? bh.vy : 0;

    var defQ = cfg.defQ;
    var eliteDef = cfg.eliteDef;
    var defSpdMult = cfg.defSpeedMult || 1.0;
    var chaseMult = cfg.chaseMult || 1.0;
    var skillDiff = typeof cfg.skillDiff === 'number' ? cfg.skillDiff : 0;
    var shadeSide = typeof def.shadeSide === 'number' ? def.shadeSide : 0; // -1 left, +1 right, 0 square

    // Stumble momentum slide (ankle breaker!)
    if (ref.stumbleTimer && ref.stumbleTimer > 0) {
      return {
        isStumbling: true,
        stumbleSlideDt: cfg.stumbleSlideDt || dt,
        priority: S.PRIORITY.ONBALL
      };
    }

    var ax = ctx.hoopAxes;

    // DRIVING / BLOW-BY CHASE & CUT-OFF PHASE
    if (ctx.drive.active && cfg.mode === 'driving') {
      var relGx = dPos.x - bhPos.x;
      var relGy = dPos.y - bhPos.y;
      var gAlong = relGx * ax.ux + relGy * ax.uy;
      var gPerp = relGx * ax.px + relGy * ax.py;

      var chaseSpd = (48 + defQ * 54 + eliteDef * 32) * (ref.beaten ? 0.72 : 0.99) * chaseMult;
      if (ctx.drive.stallingAtRim && ctx.drive.rimStallTimer > 0.22) {
        // Runner hesitated under basket -> sprint straight in for Chasedown Block!
        return {
          tx: bhPos.x,
          ty: bhPos.y,
          maxSpeed: (108 + defQ * 64) * chaseMult,
          accel: 520,
          arriveRadius: 6,
          priority: S.PRIORITY.ONBALL,
          allowContactWithRef: bh && bh.ref ? bh.ref : bh,
          disableAvoidance: false
        };
      }

      if (ref.avoidFoulTimer && ref.avoidFoulTimer > 0) chaseSpd *= 0.35;

      var cTgtX, cTgtY;
      if (ref.beaten) {
        var trailSide = gPerp >= 0 ? 1 : -1;
        cTgtX = clamp(bhPos.x - ax.ux * 26 + ax.px * trailSide * 16, 24, R.W - 24);
        cTgtY = clamp(bhPos.y - ax.uy * 26 + ax.py * trailSide * 16, R.HOOP_Y + 18, R.HALFCOURT_Y - 18);
      } else {
        var cutAlong = clamp(Math.min(gAlong, 28), 24, 30);
        cTgtX = clamp(bhPos.x + ax.ux * cutAlong + ax.px * shadeSide * 8, 24, R.W - 24);
        cTgtY = clamp(bhPos.y + ax.uy * cutAlong + ax.py * shadeSide * 8, R.HOOP_Y + 20, R.HALFCOURT_Y - 18);
      }

      return {
        tx: cTgtX,
        ty: cTgtY,
        maxSpeed: chaseSpd,
        accel: 420 + defQ * 180,
        arriveRadius: 8,
        priority: S.PRIORITY.ONBALL,
        allowContactWithRef: bh && bh.ref ? bh.ref : bh
      };
    }

    // PERIMETER / ISO CONTAINMENT PHASE
    if (typeof ref.balance === 'number') {
      if (ref.balRegenDelay && ref.balRegenDelay > 0) {
        ref.balRegenDelay = Math.max(0, ref.balRegenDelay - dt);
      } else if (!cfg.runnerCrossing && ref.balance < 100) {
        var regenSpd = (8 + defQ * 13 + eliteDef * 14) * defSpdMult;
        ref.balance = Math.min(100, ref.balance + regenSpd * dt);
      }
    }

    var targetX = typeof ref.targetX === 'number' ? ref.targetX : dPos.x;
    var targetY = typeof ref.targetY === 'number' ? ref.targetY : dPos.y;

    if (ref.reactTimer && ref.reactTimer > 0) {
      ref.reactTimer = Math.max(0, ref.reactTimer - dt);
    } else {
      var bumpGapExtra = (ref.postBumpTimer && ref.postBumpTimer > 0) ? (ref.postBumpTimer / 0.85) * 16 : 0;
      var baseGap = typeof cfg.guardGap === 'number' ? cfg.guardGap : (39 - defQ * 4.0 - eliteDef * 2.2);
      var idealGap = clamp(baseGap + bumpGapExtra, 24, 58);
      var overshoot = Math.max(0, (1 - defQ) * 0.13 - eliteDef * 0.045);

      // Subtle living footwork sway in static-offense modes (shooting / mixedAttack)
      var sway = 0;
      if (cfg.mode !== 'driving' && Math.hypot(bhVx, bhVy) < 10) {
        ref.phase = (ref.phase || 0) + dt * (1.7 + defQ * 1.1) * defSpdMult;
        var swayAmp = typeof ref.amp === 'number' ? Math.min(ref.amp, 12) : 6;
        sway = Math.sin(ref.phase) * swayAmp;
      }

      var latShift = shadeSide * 11 + sway;
      var minIsoX = typeof cfg.isoMinX === 'number' ? cfg.isoMinX : 24;
      var maxIsoX = typeof cfg.isoMaxX === 'number' ? cfg.isoMaxX : (R.W - 24);
      var minGuardY = typeof cfg.guardMinY === 'number' ? cfg.guardMinY : (R.HOOP_Y + 20);
      var maxGuardY = typeof cfg.guardMaxY === 'number' ? cfg.guardMaxY : (R.HALFCOURT_Y - 16);

      targetX = clamp(bhPos.x + ax.ux * idealGap + ax.px * latShift + bhVx * overshoot, minIsoX, maxIsoX);
      targetY = clamp(bhPos.y + ax.uy * idealGap + ax.py * latShift, minGuardY, maxGuardY);
      ref.targetX = targetX;
      ref.targetY = targetY;
    }

    var balVal = typeof ref.balance === 'number' ? ref.balance : 100;
    var balFloor = 0.62 + eliteDef * 0.12;
    var balFactor = balFloor + (balVal / 100) * (1 - balFloor);
    var closeoutDrag = (ref.postBumpTimer && ref.postBumpTimer > 0) ? 0.72 : 1.0;
    var relDefScale = clamp(1.0 - skillDiff * 0.0052, 0.80, 1.18);
    var maxDefSpd = (72 + defQ * 66 + eliteDef * 48) * defSpdMult * balFactor * relDefScale * closeoutDrag;
    var defAccel = (165 + defQ * 260 + eliteDef * 275) * defSpdMult * balFactor * relDefScale * closeoutDrag;

    return {
      tx: targetX,
      ty: targetY,
      maxSpeed: maxDefSpd,
      accel: defAccel,
      arriveRadius: 14,
      priority: S.PRIORITY.ONBALL,
      ignoreRef: bh && bh.ref ? bh.ref : bh
    };
  }

  // =========================================================================
  // 2. MAN-TO-MAN SHELL OFF-BALL MARKING
  //    - First Line of Pass ('one_pass_away'): tighter cushion + passing-lane shade + gap dig
  //    - Help Side ('two_passes_away'): Ball-You-Man pistol triangle + midline/paint sag
  //    - Live Closeout when ball is passed toward man!
  // =========================================================================
  function computeManOffBallIntent(def, offInfo, ctx, cfg) {
    var R = ctx.R;
    var S = getSteering();
    var G = getGeometry();
    var ref = def.ref || def;
    var dPos = S.getActorXY(def);
    var defQ = cfg.defQ;
    var eliteDef = cfg.eliteDef;
    var helpMult = cfg.helpSpeedMult || cfg.defSpeedMult || 1.0;

    if (!offInfo) {
      return {
        tx: dPos.x,
        ty: dPos.y,
        maxSpeed: 80,
        accel: 260,
        arriveRadius: 10,
        priority: S.PRIORITY.OFFBALL
      };
    }

    var toHoopX = R.HOOP_X - offInfo.x;
    var toHoopY = (R.HOOP_Y + 6) - offInfo.y;
    var toHoopD = Math.max(1, Math.hypot(toHoopX, toHoopY));
    var hUx = toHoopX / toHoopD;
    var hUy = toHoopY / toHoopD;

    var toBallX = ctx.ballX - offInfo.x;
    var toBallY = ctx.ballY - offInfo.y;
    var toBallD = Math.max(1, Math.hypot(toBallX, toBallY));
    var bUx = toBallX / toBallD;
    var bUy = toBallY / toBallD;

    // (A) LIVE CLOSEOUT: Ball is flying directly toward our matchup!
    if (offInfo.isBallIncoming) {
      var closeGap = 25;
      var cTx = clamp(offInfo.x + hUx * closeGap, 22, R.W - 22);
      var cTy = clamp(offInfo.y + hUy * closeGap, R.HOOP_Y + 18, R.HALFCOURT_Y - 14);
      def.shellState = 'closeout';
      return {
        tx: cTx,
        ty: cTy,
        maxSpeed: (116 + defQ * 56 + eliteDef * 28) * helpMult,
        accel: 460 + defQ * 200,
        arriveRadius: 16,
        priority: S.PRIORITY.HELP,
        ignoreRef: offInfo.actor && offInfo.actor.ref ? offInfo.actor.ref : offInfo.actor
      };
    }

    // (B) LOW-POST MARKING (3/4 front toward ball side or solid behind-post anchor)
    if (offInfo.isLowPost) {
      var postGap = 24;
      var frontWeight = (offInfo.passLineRole === 'one_pass_away') ? (0.42 + defQ * 0.14) : 0.18;
      var pDirX = hUx * (1 - frontWeight) + bUx * frontWeight;
      var pDirY = hUy * (1 - frontWeight) + bUy * frontWeight;
      var pLen = Math.max(0.001, Math.hypot(pDirX, pDirY));
      def.shellState = offInfo.passLineRole === 'one_pass_away' ? 'post_deny' : 'post_help';
      return {
        tx: clamp(offInfo.x + (pDirX / pLen) * postGap, 26, R.W - 26),
        ty: clamp(offInfo.y + (pDirY / pLen) * postGap, R.HOOP_Y + 18, R.HALFCOURT_Y - 16),
        maxSpeed: (88 + defQ * 42) * helpMult,
        accel: 340 + defQ * 140,
        arriveRadius: 10,
        priority: S.PRIORITY.OFFBALL
      };
    }

    // (C) FIRST LINE OF PASS (Strong-Side / 1-Pass Away): Tighter marking + passing-lane shade!
    if (offInfo.passLineRole === 'one_pass_away') {
      var baseCushion = offInfo.isThreePtThreat ? (27 - defQ * 4.5) : (32 - defQ * 4.0);
      // Slight cushion tighten if defender is elite; slight loosen if offense is rolling/cutting deep
      var cushion = clamp(baseCushion, 21, 34);

      // Shade 34%-46% into the ball-to-man passing lane ("hand in passing lane" deny stance)
      var denyBlend = clamp(0.32 + defQ * 0.14, 0.28, 0.48);
      var sDirX = hUx * (1 - denyBlend) + bUx * denyBlend;
      var sDirY = hUy * (1 - denyBlend) + bUy * denyBlend;
      var sLen = Math.max(0.001, Math.hypot(sDirX, sDirY));

      var tx1 = offInfo.x + (sDirX / sLen) * cushion;
      var ty1 = offInfo.y + (sDirY / sLen) * cushion;

      // Subtle Gap Dig / Stunt if ball-handler drives closely past this defender's gap!
      if (ctx.drive.active && ctx.drive.distToHoop < 155) {
        var dToDrive = dist(dPos.x, dPos.y, ctx.ballHandlerPos.x, ctx.ballHandlerPos.y);
        if (dToDrive < 76 && dToDrive > 28) {
          var digPull = clamp((76 - dToDrive) / 48, 0, 1) * (8 + defQ * 6);
          var digAng = Math.atan2(ctx.ballHandlerPos.y - ty1, ctx.ballHandlerPos.x - tx1);
          tx1 += Math.cos(digAng) * digPull;
          ty1 += Math.sin(digAng) * digPull;
        }
      }

      def.shellState = 'first_pass_line';
      return {
        tx: clamp(tx1, 22, R.W - 22),
        ty: clamp(ty1, R.HOOP_Y + 18, R.HALFCOURT_Y - 14),
        maxSpeed: (96 + defQ * 48 + eliteDef * 22) * helpMult,
        accel: 360 + defQ * 170,
        arriveRadius: 11,
        priority: S.PRIORITY.OFFBALL
      };
    }

    // (D) HELP SIDE / WEAK SIDE (2-Passes Away): Ball-You-Man Pistol Triangle + Midline Sag!
    // Leaves calculated space toward the split-line & paint to deter drives and tag rollers,
    // modulated by shooter 3PT threat and defender closing speed!
    var sagFrac = offInfo.isThreePtThreat
      ? clamp(0.34 + defQ * 0.10, 0.30, 0.46)  // respect 3PT spacer -> still sag, stay in closeout range
      : clamp(0.46 + defQ * 0.12, 0.42, 0.60); // non-shooter -> deeper paint/midline sag

    // Base point along man -> rim line (leaves ~42-72px space)
    var sagDist = clamp(toHoopD * sagFrac, 40, offInfo.isThreePtThreat ? 66 : 78);
    var pistolX = offInfo.x + hUx * sagDist;
    var pistolY = offInfo.y + hUy * sagDist;

    // Pull smoothly toward the basket-to-ball midline (one foot near paint edge!)
    var midlineX = clamp(R.HOOP_X + (offInfo.side >= 0 ? 1 : -1) * (offInfo.isThreePtThreat ? 42 : 28), 96, R.W - 96);
    var midPull = offInfo.isCorner ? 0.38 : 0.46;
    var tx2 = pistolX * (1 - midPull) + midlineX * midPull;
    var ty2 = pistolY * 0.82 + clamp(ctx.ballY * 0.35 + R.HOOP_Y * 0.65, R.HOOP_Y + 26, 152) * 0.18;

    // Automatic Roller Tag: if a screener is actively rolling into the paint on weak side, step in to bump/tag!
    var activeRoller = null;
    for (var ri = 0; ri < ctx.offenseList.length; ri++) {
      var candR = ctx.offenseList[ri];
      if (candR.isRolling && candR.distToHoop < 105) {
        activeRoller = candR;
        break;
      }
    }
    if (activeRoller && dist(dPos.x, dPos.y, activeRoller.x, activeRoller.y) < 110) {
      tx2 = tx2 * 0.45 + clamp(activeRoller.x + (R.HOOP_X - activeRoller.x) * 0.25, 108, R.W - 108) * 0.55;
      ty2 = ty2 * 0.45 + clamp(activeRoller.y + (R.HOOP_Y - activeRoller.y) * 0.25, R.HOOP_Y + 22, 134) * 0.55;
      def.shellState = 'help_tag_roller';
    } else {
      def.shellState = 'help_side';
    }

    return {
      tx: clamp(tx2, 24, R.W - 24),
      ty: clamp(ty2, R.HOOP_Y + 20, R.HALFCOURT_Y - 16),
      maxSpeed: (90 + defQ * 46 + eliteDef * 20) * helpMult,
      accel: 330 + defQ * 150,
      arriveRadius: 12,
      priority: S.PRIORITY.OFFBALL
    };
  }

  // =========================================================================
  // 3. REORGANIZED HELP-SIDE RIM REACTION (Charge / Contest / Stunt / Stay + X-Out)
  //    Directly preserves & generalizes drivingMode's finely tuned help AI!
  // =========================================================================
  function chooseHelpPlan(def, cfg) {
    if (cfg.helpPolicy && cfg.helpPolicy !== 'auto') return cfg.helpPolicy;
    var ref = def.ref || def;
    if (ref.plan) return ref.plan;

    var defQ = cfg.defQ;
    var roll = Math.random();
    // Stunt fake scales with defender quality (weak help rarely stunts ~14%; elite help ~36%)
    var stuntProb = clamp(0.14 + defQ * 0.22, 0.12, 0.38);
    // Rim-protecting bigs lean toward verticality contest or charge; wing help leans charge / stunt / stay
    if (def.role === 'drop' || def.label === 'BIG') {
      if (roll < 0.36) return 'commit_charge';
      if (roll < 0.68) return 'commit_contest';
      if (roll < 0.68 + stuntProb * 0.6) return 'stunt_fake';
      return 'stay_shooter';
    }
    var commitProb = 0.46;
    if (roll < commitProb) return 'commit_charge';
    if (roll < commitProb + stuntProb) return 'stunt_fake';
    return 'stay_shooter';
  }

  function computeHelpRimIntent(def, offInfo, ctx, cfg, dt) {
    var R = ctx.R;
    var S = getSteering();
    var ref = def.ref || def;
    var dPos = S.getActorXY(def);
    var defQ = cfg.defQ;
    var eliteDef = cfg.eliteDef;
    var defSpdMult = cfg.defSpeedMult || 1.0;
    var helpMult = cfg.helpSpeedMult || 1.0;
    var helpSpd = (72 + defQ * 46 + eliteDef * 30) * defSpdMult * helpMult;

    if (!ref.plan) ref.plan = chooseHelpPlan(def, cfg);
    if (!ref.phase) ref.phase = 'idle';
    if (typeof ref.phaseTimer !== 'number') ref.phaseTimer = 0;
    if (typeof ref.stuntDur !== 'number') {
      ref.stuntDur = clamp((0.46 - defQ * 0.14 - eliteDef * 0.08) / Math.sqrt(defSpdMult), 0.24, 0.48);
    }
    if (typeof ref.homeX !== 'number') {
      ref.homeX = dPos.x;
      ref.homeY = dPos.y;
    }

    // Before drive threat reaches the help trigger distance -> hold Shell Help-Side positioning!
    var driveTrigger = ctx.drive.active && (ctx.drive.penetrating || ctx.drive.onBallBeaten);
    if (ref.phase === 'idle') {
      if (!driveTrigger) {
        return computeManOffBallIntent(def, offInfo, ctx, cfg);
      }
      ref.phaseTimer = 0;
      if (ref.plan === 'commit_charge') {
        ref.phase = 'committed';
        ref.plantX = ctx.drive.chargeSpot.x;
        ref.plantY = ctx.drive.chargeSpot.y;
      } else if (ref.plan === 'commit_contest') {
        ref.phase = 'contesting';
        ref.plantX = ctx.drive.rimContestSpot.x;
        ref.plantY = ctx.drive.rimContestSpot.y;
      } else if (ref.plan === 'stay_shooter') {
        ref.phase = 'staying';
      } else {
        ref.phase = 'stunting';
      }
    }

    ref.phaseTimer += dt;
    var hTgtX = ref.homeX;
    var hTgtY = ref.homeY;
    var lockPos = false;
    var allowContact = null;

    if (ref.phase === 'committed') {
      // Track driver's line until planted just outside restricted arc, then LOCK feet cleanly!
      if (!ref.planted) {
        ref.plantX = ctx.drive.chargeSpot.x;
        ref.plantY = ctx.drive.chargeSpot.y;
        hTgtX = ref.plantX;
        hTgtY = ref.plantY;
        if (dist(dPos.x, dPos.y, hTgtX, hTgtY) < 7.5) {
          ref.planted = true;
          if (cfg.onPlant) cfg.onPlant(ref);
        }
      } else {
        hTgtX = dPos.x;
        hTgtY = dPos.y;
        lockPos = true;
      }
      def.shellState = ref.planted ? 'help_charge_planted' : 'help_charge_rotate';
      allowContact = ctx.ballHandler && ctx.ballHandler.ref ? ctx.ballHandler.ref : ctx.ballHandler;
    } else if (ref.phase === 'contesting') {
      // Verticality rim contest (tracks rim-contest spot without planting for a charge)
      ref.planted = false;
      hTgtX = ctx.drive.rimContestSpot.x;
      hTgtY = ctx.drive.rimContestSpot.y;
      helpSpd *= 1.08;
      def.shellState = 'help_rim_contest';
      allowContact = ctx.ballHandler && ctx.ballHandler.ref ? ctx.ballHandler.ref : ctx.ballHandler;
    } else if (ref.phase === 'stunting') {
      // Crisp feint step toward the driving lane, then snap back out to shooter!
      var stuntDepth = 0.56 + defQ * 0.14;
      hTgtX = ref.homeX + (R.HOOP_X - ref.homeX) * stuntDepth;
      hTgtY = R.HOOP_Y + 38;
      def.shellState = 'help_stunt_fake';
      if (ref.phaseTimer >= ref.stuntDur) {
        ref.phase = 'staying';
        ref.phaseTimer = 0;
        ref.planted = false;
      }
    } else if (ref.phase === 'staying') {
      ref.planted = false;
      if (offInfo) {
        hTgtX = ref.homeX * 0.42 + offInfo.x * 0.58;
        hTgtY = ref.homeY * 0.48 + offInfo.y * 0.52;
      } else {
        hTgtX = ref.homeX;
        hTgtY = ref.homeY;
      }
      def.shellState = 'help_stay_shooter';
      // If driver stalls right under the rim anyway, rotate back to swat!
      if (ctx.drive.stallingAtRim && ctx.drive.rimStallTimer > 0.35) {
        hTgtX = ctx.ballHandlerPos.x;
        hTgtY = ctx.ballHandlerPos.y;
        helpSpd *= 1.45;
        allowContact = ctx.ballHandler && ctx.ballHandler.ref ? ctx.ballHandler.ref : ctx.ballHandler;
      }
    }

    return {
      tx: clamp(hTgtX, 24, R.W - 24),
      ty: clamp(hTgtY, R.HOOP_Y + 18, R.HALFCOURT_Y - 16),
      maxSpeed: helpSpd,
      accel: 440 + defQ * 180,
      arriveRadius: 7,
      priority: ref.planted ? S.PRIORITY.PINNED : S.PRIORITY.HELP,
      lockPosition: lockPos,
      allowContactWithRef: allowContact
    };
  }

  /**
   * "Help the Helper" (Sink & Fill / X-Out Rotation) for 4v4 / 5v5:
   * When the primary help defender commits to the rim, the secondary weak-side
   * defender splits the difference between their own matchup and the newly open shooter!
   */
  function computeXOutIntent(def, ownOffInfo, openShooterInfo, ctx, cfg) {
    var R = ctx.R;
    var S = getSteering();
    var defQ = cfg.defQ;
    var helpMult = cfg.helpSpeedMult || cfg.defSpeedMult || 1.0;

    if (!openShooterInfo) return computeManOffBallIntent(def, ownOffInfo, ctx, cfg);

    // If ball is kicked out to the open shooter, sprint full closeout!
    if (openShooterInfo.isBallIncoming) {
      return computeManOffBallIntent(def, openShooterInfo, ctx, cfg);
    }

    var splitX, splitY;
    if (ownOffInfo) {
      // Weight slightly toward the corner 3PT / closer-to-rim open shooter
      var openW = openShooterInfo.isCorner ? 0.56 : 0.48;
      splitX = ownOffInfo.x * (1 - openW) + openShooterInfo.x * openW;
      splitY = ownOffInfo.y * (1 - openW) + openShooterInfo.y * openW;
      // Nudge slightly inside toward hoop for clean closeout angle
      var toHX = R.HOOP_X - splitX;
      var toHY = R.HOOP_Y - splitY;
      var toHL = Math.max(1, Math.hypot(toHX, toHY));
      splitX += (toHX / toHL) * 14;
      splitY += (toHY / toHL) * 14;
    } else {
      splitX = openShooterInfo.x;
      splitY = openShooterInfo.y + 24;
    }

    def.shellState = 'x_out_split';
    return {
      tx: clamp(splitX, 24, R.W - 24),
      ty: clamp(splitY, R.HOOP_Y + 20, R.HALFCOURT_Y - 16),
      maxSpeed: (98 + defQ * 48) * helpMult,
      accel: 380 + defQ * 150,
      arriveRadius: 12,
      priority: S.PRIORITY.HELP
    };
  }

  // =========================================================================
  // 4. SCREEN COVERAGE SUITE (Over / Under / Drop / Hedge / Blitz / Switch / Ice / Auto)
  // =========================================================================
  function resolveScreenCoverage(requested, screen, ctx, cfg) {
    if (requested && requested !== 'auto') return requested;
    if (cfg.scheme === 'switch_all') return 'switch';
    if (cfg.scheme === 'trap_blitz') return 'blitz';

    // Smart skill-aware 'auto' read:
    var skills = cfg.playerSkills || {};
    var shoot3 = typeof skills.shooting3 === 'number' ? skills.shooting3 : 55;
    var drib = typeof skills.dribbling === 'number' ? skills.dribbling : 55;
    var spd = typeof skills.speed === 'number' ? skills.speed : 55;

    if (screen.kind === 'off_ball') {
      return cfg.defQ >= 0.65 && screen.beneficiary && screen.beneficiary.isThreePtThreat ? 'over' : 'under';
    }

    if (cfg.hotHand && shoot3 >= 72) return 'hedge';
    if (screen.isWing && cfg.defQ >= 0.55 && shoot3 < 70) return 'ice';
    if (shoot3 >= 76) return cfg.defQ >= 0.62 ? 'switch' : 'hedge';
    if (shoot3 <= 54 && (drib >= 62 || spd >= 62)) return 'under';
    return 'drop';
  }

  /**
   * Computes coordinated intents for the screen's on-ball/cutter defender AND screener's defender.
   * Returns { coverage, onIntent, bigIntent, shouldSwitch }.
   */
  function computeScreenCoverageIntents(screen, onDef, bigDef, ctx, cfg, dt) {
    var R = ctx.R;
    var S = getSteering();
    var defQ = cfg.defQ;
    var eliteDef = cfg.eliteDef;
    var defSpdMult = cfg.defSpeedMult || 1.0;

    var cov = resolveScreenCoverage(cfg.screenCoverage, screen, ctx, cfg);
    var scr = screen.screener;
    var ben = screen.beneficiary;
    var onIntent = null;
    var bigIntent = null;
    var shouldSwitch = false;

    // 1. SWITCH: Atomic matchup swap when screen is engaged (zero path crossing!)
    if (cov === 'switch' && bigDef && screen.engaged) {
      shouldSwitch = true;
      return { coverage: 'switch', onIntent: null, bigIntent: null, shouldSwitch: true };
    }

    // 2. OFF-BALL SCREEN NAVIGATION (Pindown / Flare / Back-Screen)
    if (screen.kind === 'off_ball') {
      var baseMan = computeManOffBallIntent(onDef, ben, ctx, cfg);
      if (cov === 'under' || cov === 'drop') {
        baseMan.screenHipPt = screen.underHipPt;
        baseMan.screenActor = scr.actor;
        onDef.shellState = 'screen_under';
      } else {
        baseMan.screenHipPt = screen.overHipPt;
        baseMan.screenActor = scr.actor;
        onDef.shellState = 'screen_over';
      }
      baseMan.priority = S.PRIORITY.HELP;
      return { coverage: cov, onIntent: baseMan, bigIntent: null, shouldSwitch: false };
    }

    // 3. ON-BALL PICK & ROLL COVERAGES
    var bhPos = ctx.ballHandlerPos;
    var ax = ctx.hoopAxes;
    var sSide = screen.screenSide;

    // Base on-ball intent modified per coverage
    onIntent = computeOnBallIntent(onDef, ctx, cfg, dt);
    onIntent.screenActor = scr.actor;

    if (cov === 'under') {
      // On-ball slips cleanly UNDER screen (between screener & rim), conceding 3PT space
      onIntent.screenHipPt = screen.underHipPt;
      onIntent.tx = clamp(bhPos.x + ax.ux * 48, 24, R.W - 24);
      onIntent.ty = clamp(bhPos.y + ax.uy * 48, R.HOOP_Y + 24, R.HALFCOURT_Y - 18);
      onDef.shellState = 'pnr_under';
    } else if (cov === 'ice') {
      // Jump top side of screen to force ball-handler AWAY from screen toward sideline/baseline!
      onIntent.tx = clamp(bhPos.x + ax.ux * 22 + ax.px * sSide * 22, 24, R.W - 24);
      onIntent.ty = clamp(bhPos.y + ax.uy * 22 + ax.py * sSide * 22, R.HOOP_Y + 24, R.HALFCOURT_Y - 16);
      onIntent.screenHipPt = screen.overHipPt;
      onDef.shellState = 'pnr_ice';
    } else if (cov === 'blitz') {
      // V-Wedge Trap: on-ball seals OUTSIDE hip (opposite screenSide), big seals INSIDE hip!
      onIntent.tx = clamp(bhPos.x + ax.ux * 28 - ax.px * sSide * 15, 24, R.W - 24);
      onIntent.ty = clamp(bhPos.y + ax.uy * 28 - ax.py * sSide * 15, R.HOOP_Y + 22, R.HALFCOURT_Y - 16);
      onIntent.maxSpeed = (112 + defQ * 54) * defSpdMult;
      onDef.shellState = 'pnr_blitz';
    } else {
      // 'over', 'drop', 'hedge', or pre-engagement 'switch': fight tightly OVER top hip
      onIntent.screenHipPt = screen.overHipPt;
      onDef.shellState = 'pnr_' + cov;
    }

    // Screener's Defender (BIG) Coverage
    if (bigDef) {
      var bigRef = bigDef.ref || bigDef;
      var bigSpd = (96 + defQ * 48 + eliteDef * 24) * defSpdMult;

      if (cov === 'hedge') {
        // Hard Show & Recover: step sharply to screen level, hold briefly, then recover to roller!
        bigRef._hedgeTimer = (bigRef._hedgeTimer || 0) + (screen.engaged ? dt : 0);
        var hedgeDur = clamp(0.68 - defQ * 0.16, 0.42, 0.72);
        if (scr.isRolling && bigRef._hedgeTimer >= hedgeDur) {
          // Recover back to rolling screener
          bigIntent = computeManOffBallIntent(bigDef, scr, ctx, cfg);
          bigIntent.priority = S.PRIORITY.HELP;
          bigDef.shellState = 'pnr_hedge_recover';
        } else {
          bigIntent = {
            tx: screen.hedgeSpot.x,
            ty: screen.hedgeSpot.y,
            maxSpeed: (126 + defQ * 50) * defSpdMult,
            accel: 460 + defQ * 180,
            arriveRadius: 10,
            priority: S.PRIORITY.HELP
          };
          bigDef.shellState = 'pnr_hedge_show';
        }
      } else if (cov === 'blitz') {
        // Inside hip of V-Wedge trap (clean separation from on-ball defender!)
        bigIntent = {
          tx: clamp(bhPos.x + ax.ux * 28 + ax.px * sSide * 16, 24, R.W - 24),
          ty: clamp(bhPos.y + ax.uy * 28 + ax.py * sSide * 16, R.HOOP_Y + 22, R.HALFCOURT_Y - 16),
          maxSpeed: (124 + defQ * 52) * defSpdMult,
          accel: 480 + defQ * 180,
          arriveRadius: 8,
          priority: S.PRIORITY.HELP
        };
        bigDef.shellState = 'pnr_blitz_trap';
      } else if (cov === 'ice') {
        // Drop low on the sideline/baseline side to wall off the forced drive
        var iceDropX = clamp(R.HOOP_X - sSide * 44, 62, R.W - 62);
        var iceDropY = clamp(R.HOOP_Y + 46, R.HOOP_Y + 34, 136);
        bigIntent = {
          tx: iceDropX,
          ty: iceDropY,
          maxSpeed: bigSpd,
          accel: 380,
          arriveRadius: 12,
          priority: S.PRIORITY.HELP
        };
        bigDef.shellState = 'pnr_ice_drop';
      } else if (cov === 'over') {
        // Soft show at level, then shadow screener/roller
        var showX = scr.isRolling ? (scr.x + (R.HOOP_X - scr.x) * 0.35) : (scr.x + ax.ux * 24);
        var showY = scr.isRolling ? (scr.y + (R.HOOP_Y - scr.y) * 0.35) : (scr.y + ax.uy * 24);
        bigIntent = {
          tx: clamp(showX, 30, R.W - 30),
          ty: clamp(showY, R.HOOP_Y + 22, R.HALFCOURT_Y - 18),
          maxSpeed: bigSpd,
          accel: 380,
          arriveRadius: 11,
          priority: S.PRIORITY.HELP
        };
        bigDef.shellState = 'pnr_over_show';
      } else {
        // 'drop' or 'under' (or pre-engaged 'switch'): protect paint & contain drive + roll!
        var dropX = screen.dropSpot.x;
        var dropY = screen.dropSpot.y;
        if (scr.isRolling) {
          // Split midpoint between driving ball-handler and rolling big
          dropX = clamp(dropX * 0.52 + scr.x * 0.48, 72, R.W - 72);
          dropY = clamp(Math.min(dropY, scr.y - 16), R.HOOP_Y + 24, 144);
        }
        bigIntent = {
          tx: dropX,
          ty: dropY,
          maxSpeed: bigSpd,
          accel: 360 + defQ * 120,
          arriveRadius: 11,
          priority: S.PRIORITY.HELP
        };
        bigDef.shellState = 'pnr_drop';
      }
    }

    return {
      coverage: cov,
      onIntent: onIntent,
      bigIntent: bigIntent,
      shouldSwitch: shouldSwitch
    };
  }

  // =========================================================================
  // 5. ZONE & HYBRID SCHEMES (2-3, 3-2, 1-3-1, Box-and-1)
  // =========================================================================
  // Base anchors on 340 x 304 half-court (HOOP at 170, 70)
  var ZONE_TEMPLATES = {
    zone_2_3: [
      { id: 'top_l',  x: 122, y: 176, rx: 74, ry: 68, shiftX: 0.34, shiftY: 0.22 },
      { id: 'top_r',  x: 218, y: 176, rx: 74, ry: 68, shiftX: 0.34, shiftY: 0.22 },
      { id: 'low_l',  x: 92,  y: 108, rx: 68, ry: 58, shiftX: 0.26, shiftY: 0.14 },
      { id: 'mid_c',  x: 170, y: 104, rx: 62, ry: 54, shiftX: 0.22, shiftY: 0.12 },
      { id: 'low_r',  x: 248, y: 108, rx: 68, ry: 58, shiftX: 0.26, shiftY: 0.14 }
    ],
    zone_3_2: [
      { id: 'top_c',  x: 170, y: 196, rx: 72, ry: 64, shiftX: 0.36, shiftY: 0.24 },
      { id: 'wing_l', x: 96,  y: 158, rx: 72, ry: 66, shiftX: 0.28, shiftY: 0.18 },
      { id: 'wing_r', x: 244, y: 158, rx: 72, ry: 66, shiftX: 0.28, shiftY: 0.18 },
      { id: 'low_l',  x: 126, y: 104, rx: 72, ry: 56, shiftX: 0.24, shiftY: 0.14 },
      { id: 'low_r',  x: 214, y: 104, rx: 72, ry: 56, shiftX: 0.24, shiftY: 0.14 }
    ],
    zone_1_3_1: [
      { id: 'point',  x: 170, y: 204, rx: 78, ry: 62, shiftX: 0.38, shiftY: 0.22 },
      { id: 'wing_l', x: 88,  y: 152, rx: 70, ry: 64, shiftX: 0.26, shiftY: 0.18 },
      { id: 'high_c', x: 170, y: 140, rx: 62, ry: 54, shiftX: 0.22, shiftY: 0.14 },
      { id: 'wing_r', x: 252, y: 152, rx: 70, ry: 64, shiftX: 0.26, shiftY: 0.18 },
      { id: 'base_c', x: 170, y: 92,  rx: 88, ry: 46, shiftX: 0.42, shiftY: 0.10 }
    ],
    box_and_1: [
      // Slot 0 is the chaser (runs Man-to-Man on TU); slots 1..4 form the 2-2 Box Zone
      { id: 'box_tl', x: 122, y: 168, rx: 76, ry: 66, shiftX: 0.30, shiftY: 0.18 },
      { id: 'box_tr', x: 218, y: 168, rx: 76, ry: 66, shiftX: 0.30, shiftY: 0.18 },
      { id: 'box_bl', x: 118, y: 104, rx: 76, ry: 58, shiftX: 0.24, shiftY: 0.14 },
      { id: 'box_br', x: 222, y: 104, rx: 76, ry: 58, shiftX: 0.24, shiftY: 0.14 }
    ]
  };

  function getZoneSlots(scheme) {
    return ZONE_TEMPLATES[scheme] || ZONE_TEMPLATES.zone_2_3;
  }

  function computeZoneIntent(def, slot, ctx, cfg, claimedThreats) {
    var R = ctx.R;
    var S = getSteering();
    var defQ = cfg.defQ;
    var eliteDef = cfg.eliteDef;
    var helpMult = cfg.helpSpeedMult || cfg.defSpeedMult || 1.0;

    // Cohesive ball-tracking shift of the entire zone shell
    var ballOffX = clamp(ctx.ballX - R.HOOP_X, -120, 120);
    var ballOffY = clamp(ctx.ballY - 155, -70, 95);
    var anchorX = clamp(slot.x + ballOffX * slot.shiftX, 34, R.W - 34);
    var anchorY = clamp(slot.y + ballOffY * slot.shiftY, R.HOOP_Y + 22, R.HALFCOURT_Y - 22);

    // Find highest-priority UNCLAIMED offensive threat inside this zone's responsibility box
    // (Prevents two adjacent zone defenders from chasing the same attacker across a seam!)
    var bestThreat = null;
    var bestScore = -1;
    for (var i = 0; i < ctx.offenseList.length; i++) {
      var oi = ctx.offenseList[i];
      if (claimedThreats && claimedThreats[oi.id]) continue;
      var dxZ = Math.abs(oi.x - anchorX);
      var dyZ = Math.abs(oi.y - anchorY);
      if (dxZ <= slot.rx && dyZ <= slot.ry) {
        var normD = Math.hypot(dxZ / slot.rx, dyZ / slot.ry);
        if (normD <= 1.05) {
          var score = (1.2 - normD) * 50 + (oi.isBallHandler ? 55 : 0) + (oi.isBallIncoming ? 45 : 0) + (oi.passLineRole === 'one_pass_away' ? 18 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestThreat = oi;
          }
        }
      }
    }

    var tx = anchorX;
    var ty = anchorY;
    var prio = S.PRIORITY.OFFBALL;

    if (bestThreat) {
      if (claimedThreats) claimedThreats[bestThreat.id] = def.id;
      // Close out / guard the threat strictly within the zone seam (clean handoff when they leave!)
      var toHX = R.HOOP_X - bestThreat.x;
      var toHY = (R.HOOP_Y + 6) - bestThreat.y;
      var toHL = Math.max(1, Math.hypot(toHX, toHY));
      var zGap = bestThreat.isBallHandler ? (30 - defQ * 3) : 28;
      var guardX = bestThreat.x + (toHX / toHL) * zGap;
      var guardY = bestThreat.y + (toHY / toHL) * zGap;

      // Keep defender tethered near zone boundary so two zone defenders never collide chasing the same cutter
      var blend = bestThreat.isBallHandler ? 0.85 : 0.68;
      tx = anchorX * (1 - blend) + guardX * blend;
      ty = anchorY * (1 - blend) + guardY * blend;
      prio = bestThreat.isBallHandler ? S.PRIORITY.ONBALL : S.PRIORITY.HELP;
      def.shellState = bestThreat.isBallHandler ? 'zone_onball' : 'zone_match';
    } else {
      def.shellState = 'zone_shift';
    }

    return {
      tx: clamp(tx, 24, R.W - 24),
      ty: clamp(ty, R.HOOP_Y + 20, R.HALFCOURT_Y - 16),
      maxSpeed: (94 + defQ * 48 + eliteDef * 22) * helpMult,
      accel: 360 + defQ * 150,
      arriveRadius: 12,
      priority: prio
    };
  }

  NSB.match.defenseAI.behaviors = {
    computeOnBallIntent: computeOnBallIntent,
    computeManOffBallIntent: computeManOffBallIntent,
    chooseHelpPlan: chooseHelpPlan,
    computeHelpRimIntent: computeHelpRimIntent,
    computeXOutIntent: computeXOutIntent,
    resolveScreenCoverage: resolveScreenCoverage,
    computeScreenCoverageIntents: computeScreenCoverageIntents,
    getZoneSlots: getZoneSlots,
    computeZoneIntent: computeZoneIntent
  };
})(window.NSB);
