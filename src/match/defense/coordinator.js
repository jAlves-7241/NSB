(function (NSB) {
  'use strict';

  NSB.match = NSB.match || {};
  NSB.match.defenseAI = NSB.match.defenseAI || {};

  /**
   * =========================================================================
   * TEAM DEFENSE COORDINATOR & SCHEME MANAGER (coordinator.js)
   * =========================================================================
   * Single unified brain orchestrating all AI defenders in any match mode or
   * Play Studio simulation:
   *   - Manages live 1-to-1 matchups (man-to-man) & zone slot assignments
   *   - Handles seamless Script-to-AI handoff (preserving velocity & acquiring
   *     the cleanest open matchup without snapping or collisions)
   *   - Coordinates On-Ball & Off-Ball Screen Coverages + Atomic Switches
   *   - Coordinates Help-Side Rim Reactions & Weak-Side X-Out ("Help the Helper")
   *   - Steps all non-scripted defenders through proactive prioritized steering
   */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function isZoneScheme(scheme) {
    return scheme === 'zone_2_3' || scheme === 'zone_3_2' || scheme === 'zone_1_3_1';
  }

  /**
   * Creates a stateful TeamDefense instance for a single play / possession.
   */
  function createTeamDefense(config) {
    config = config || {};
    var R = config.R || NSB.match.renderer;
    var G = NSB.match.defenseAI.geometry;
    var S = NSB.match.defenseAI.steering;
    var B = NSB.match.defenseAI.behaviors;

    var oppRating = typeof config.oppRating === 'number' ? config.oppRating : 65;
    var defQ = clamp((oppRating - 50) / 38, 0, 1);
    var eliteDef = Math.pow(defQ, 1.55);

    var cfg = {
      scheme: config.scheme || 'man_to_man', // 'man_to_man' | 'switch_all' | 'zone_2_3' | 'zone_3_2' | 'zone_1_3_1' | 'box_and_1' | 'trap_blitz'
      screenCoverage: config.screenCoverage || 'auto', // 'auto' | 'drop' | 'over' | 'under' | 'hedge' | 'blitz' | 'switch' | 'ice'
      helpPolicy: config.helpPolicy || 'auto', // 'auto' | 'commit_charge' | 'commit_contest' | 'stunt_fake' | 'stay_shooter'
      oppRating: oppRating,
      defQ: defQ,
      eliteDef: eliteDef,
      defSpeedMult: config.defSpeedMult || 1.0,
      helpSpeedMult: config.helpSpeedMult || config.defSpeedMult || 1.0,
      chaseMult: config.chaseMult || 1.0,
      guardGap: typeof config.guardGap === 'number' ? config.guardGap : null,
      skillDiff: typeof config.skillDiff === 'number' ? config.skillDiff : 0,
      playerSkills: config.playerSkills || null,
      hotHand: Boolean(config.hotHand),
      mode: config.mode || 'generic',
      isoMinX: config.isoMinX,
      isoMaxX: config.isoMaxX,
      guardMinY: config.guardMinY,
      guardMaxY: config.guardMaxY,
      onPlant: config.onPlant || null,
      onSwitch: config.onSwitch || null
    };

    var defenders = [];
    var offense = [];
    var switchCooldown = 0;
    var lastSwitchPair = null;

    function wrapDefender(raw, idx) {
      if (!raw) return null;
      var ref = raw.ref || raw;
      return {
        id: raw.id || ('def_' + idx),
        index: idx,
        ref: ref,
        label: raw.label || ref.label || ('D' + (idx + 1)),
        role: raw.role || ref.role || 'roam', // 'onball' | 'help' | 'drop' | 'hedge' | 'chaser' | 'roam'
        useCurXY: Boolean(raw.useCurXY),
        r: typeof raw.r === 'number' ? raw.r : 11,
        assignedOffId: raw.assignedOffId || null,
        zoneSlotIndex: typeof raw.zoneSlotIndex === 'number' ? raw.zoneSlotIndex : -1,
        shadeSide: 0,
        shellState: 'init',
        _handoffTimer: 0,
        _scriptActive: false
      };
    }

    function wrapOffense(raw, idx) {
      if (!raw) return null;
      var ref = raw.ref || raw;
      return {
        id: raw.id || ('off_' + idx),
        index: idx,
        ref: ref,
        label: raw.label || ref.label || ('O' + (idx + 1)),
        role: raw.role || ref.role || (idx === 0 ? 'ballhandler' : 'cutter'),
        isBallHandler: Boolean(raw.isBallHandler || idx === 0),
        rolling: Boolean(raw.rolling || ref.rolling),
        r: typeof raw.r === 'number' ? raw.r : 11.5,
        get x() { return ref.x; },
        get y() { return ref.y; },
        get vx() { return ref.vx || 0; },
        get vy() { return ref.vy || 0; }
      };
    }

    function syncRosters(rawDefs, rawOff) {
      // Preserve existing wrapper state (matchups, handoff timers, roles) by matching on underlying ref!
      var prevByRef = [];
      for (var p = 0; p < defenders.length; p++) {
        prevByRef.push(defenders[p]);
      }

      var nextDefs = [];
      var listD = Array.isArray(rawDefs) ? rawDefs : [];
      for (var i = 0; i < listD.length; i++) {
        var rd = listD[i];
        if (!rd) continue;
        var rdRef = rd.ref || rd;
        var existing = null;
        for (var e = 0; e < prevByRef.length; e++) {
          if (prevByRef[e].ref === rdRef) {
            existing = prevByRef[e];
            break;
          }
        }
        if (existing) {
          existing.index = nextDefs.length;
          if (rd.role) existing.role = rd.role;
          if (typeof rd.useCurXY === 'boolean') existing.useCurXY = rd.useCurXY;
          nextDefs.push(existing);
        } else {
          var wd = wrapDefender(rd, nextDefs.length);
          if (wd) nextDefs.push(wd);
        }
      }
      defenders = nextDefs;

      var nextOff = [];
      var listO = Array.isArray(rawOff) ? rawOff : [];
      for (var j = 0; j < listO.length; j++) {
        var ro = listO[j];
        if (!ro) continue;
        var wo = wrapOffense(ro, nextOff.length);
        if (wo) nextOff.push(wo);
      }
      offense = nextOff;
    }

    function getOffById(id) {
      for (var i = 0; i < offense.length; i++) {
        if (offense[i].id === id) return offense[i];
      }
      return null;
    }

    function getBallHandlerWrapper() {
      for (var i = 0; i < offense.length; i++) {
        if (offense[i].isBallHandler) return offense[i];
      }
      return offense[0] || null;
    }

    /**
     * Assigns clean 1-to-1 matchups (and zone slots for zone/hybrid schemes).
     * Respects explicit onball/screener/anchorTm hints and minimizes crossing paths!
     */
    function assignInitialMatchups() {
      var usedOff = {};
      var bh = getBallHandlerWrapper();

      // Zone slot allocation for zone & box-and-1 schemes
      if (isZoneScheme(cfg.scheme) || cfg.scheme === 'box_and_1') {
        var slots = B.getZoneSlots(cfg.scheme);
        var zoneDefs = defenders.slice();

        if (cfg.scheme === 'box_and_1' && zoneDefs.length > 0 && bh) {
          // Pick closest / designated onball defender as the Box-and-1 chaser on TU
          var chaser = null;
          for (var c = 0; c < zoneDefs.length; c++) {
            if (zoneDefs[c].role === 'onball' || zoneDefs[c].role === 'chaser') {
              chaser = zoneDefs[c];
              break;
            }
          }
          if (!chaser) chaser = zoneDefs[0];
          chaser.role = 'chaser';
          chaser.assignedOffId = bh.id;
          chaser.zoneSlotIndex = -1;
          zoneDefs = zoneDefs.filter(function (d) { return d !== chaser; });
        }

        // Greedy nearest assignment of defenders to zone slots (zero crossing!)
        var usedSlot = {};
        for (var zd = 0; zd < zoneDefs.length; zd++) {
          var zDef = zoneDefs[zd];
          var zPos = S.getActorXY(zDef);
          var bestSi = -1;
          var bestD = 99999;
          for (var si = 0; si < slots.length; si++) {
            if (usedSlot[si]) continue;
            var sd = dist(zPos.x, zPos.y, slots[si].x, slots[si].y);
            if (sd < bestD) { bestD = sd; bestSi = si; }
          }
          if (bestSi === -1) bestSi = zd % slots.length;
          usedSlot[bestSi] = true;
          zDef.zoneSlotIndex = bestSi;
        }
        return;
      }

      // Man-to-man / Switch-all / Trap-blitz 1-to-1 Matchup Assignment
      // Pass 1: Explicit on-ball defender -> ball handler
      if (bh) {
        var explicitOn = null;
        for (var i = 0; i < defenders.length; i++) {
          if (defenders[i].role === 'onball') { explicitOn = defenders[i]; break; }
        }
        if (!explicitOn && defenders.length) {
          var bestOnD = 99999;
          for (var i2 = 0; i2 < defenders.length; i2++) {
            var p2 = S.getActorXY(defenders[i2]);
            var d2 = dist(p2.x, p2.y, bh.x, bh.y);
            if (d2 < bestOnD) { bestOnD = d2; explicitOn = defenders[i2]; }
          }
        }
        if (explicitOn) {
          explicitOn.assignedOffId = bh.id;
          explicitOn.role = 'onball';
          usedOff[bh.id] = true;
        }
      }

      // Pass 2: Explicit anchorTm hints or screener defenders ('drop' / 'hedge')
      for (var k = 0; k < defenders.length; k++) {
        var d = defenders[k];
        if (d.assignedOffId && getOffById(d.assignedOffId)) {
          usedOff[d.assignedOffId] = true;
          continue;
        }
        if (d.ref && d.ref.anchorTm) {
          for (var oi = 0; oi < offense.length; oi++) {
            if (offense[oi].ref === d.ref.anchorTm && !usedOff[offense[oi].id]) {
              d.assignedOffId = offense[oi].id;
              usedOff[offense[oi].id] = true;
              break;
            }
          }
        }
        if (!d.assignedOffId && (d.role === 'drop' || d.role === 'hedge')) {
          for (var os = 0; os < offense.length; os++) {
            if (offense[os].role === 'screener' && !usedOff[offense[os].id]) {
              d.assignedOffId = offense[os].id;
              usedOff[offense[os].id] = true;
              break;
            }
          }
        }
      }

      // Pass 3: Help defender -> weak-side corner/spacer if available
      for (var h = 0; h < defenders.length; h++) {
        var hd = defenders[h];
        if (hd.assignedOffId) continue;
        if (hd.role === 'help') {
          var hp = S.getActorXY(hd);
          var bestOff = null;
          var bestHD = 99999;
          for (var oh = 0; oh < offense.length; oh++) {
            if (usedOff[offense[oh].id]) continue;
            var dH = dist(hp.x, hp.y, offense[oh].x, offense[oh].y);
            if (offense[oh].label === '3PT' || offense[oh].role === 'spacer') dH *= 0.72;
            if (dH < bestHD) { bestHD = dH; bestOff = offense[oh]; }
          }
          if (bestOff) {
            hd.assignedOffId = bestOff.id;
            usedOff[bestOff.id] = true;
          }
        }
      }

      // Pass 4: Remaining defenders -> nearest unassigned offensive player
      for (var r = 0; r < defenders.length; r++) {
        var rd = defenders[r];
        if (rd.assignedOffId) continue;
        var rp = S.getActorXY(rd);
        var bestO = null;
        var bestDist = 99999;
        for (var o = 0; o < offense.length; o++) {
          if (usedOff[offense[o].id]) continue;
          var dd = dist(rp.x, rp.y, offense[o].x, offense[o].y);
          if (dd < bestDist) { bestDist = dd; bestO = offense[o]; }
        }
        if (bestO) {
          rd.assignedOffId = bestO.id;
          usedOff[bestO.id] = true;
        } else if (offense.length) {
          // More defenders than offensive players -> help / double-team nearest threat
          var nearestO = offense[0];
          var nearD = 99999;
          for (var o2 = 0; o2 < offense.length; o2++) {
            var dN = dist(rp.x, rp.y, offense[o2].x, offense[o2].y);
            if (dN < nearD) { nearD = dN; nearestO = offense[o2]; }
          }
          rd.assignedOffId = nearestO.id;
        }
      }
    }

    /**
     * Smoothly re-binds a defender that just finished its Play Studio script!
     * Prefers an unassigned offensive player near its final position so two
     * defenders don't suddenly pile onto the same offensive player and collide.
     */
    function acquirePostScriptMatchup(def) {
      def._handoffTimer = 0.28;
      if (isZoneScheme(cfg.scheme) || (cfg.scheme === 'box_and_1' && def.role !== 'chaser')) {
        if (def.zoneSlotIndex < 0) assignInitialMatchups();
        return;
      }

      var taken = {};
      for (var i = 0; i < defenders.length; i++) {
        if (defenders[i] !== def && defenders[i].assignedOffId) {
          taken[defenders[i].assignedOffId] = true;
        }
      }

      // Keep existing assignment if it's still valid and uncontested
      if (def.assignedOffId && getOffById(def.assignedOffId) && !taken[def.assignedOffId]) {
        return;
      }

      var dp = S.getActorXY(def);
      var bestFree = null;
      var bestFreeD = 99999;
      for (var o = 0; o < offense.length; o++) {
        if (taken[offense[o].id]) continue;
        var dF = dist(dp.x, dp.y, offense[o].x, offense[o].y);
        if (dF < bestFreeD) { bestFreeD = dF; bestFree = offense[o]; }
      }

      if (bestFree) {
        def.assignedOffId = bestFree.id;
        if (bestFree.isBallHandler) def.role = 'onball';
        return;
      }

      // If all offensive players already have defenders, pick nearest one cleanly
      var bestAny = null;
      var bestAnyD = 99999;
      for (var o2 = 0; o2 < offense.length; o2++) {
        var dA = dist(dp.x, dp.y, offense[o2].x, offense[o2].y);
        if (dA < bestAnyD) { bestAnyD = dA; bestAny = offense[o2]; }
      }
      if (bestAny) def.assignedOffId = bestAny.id;
    }

    /**
     * Atomically swaps matchups between two defenders on a Screen Switch!
     * Eliminates path crossing and collisions completely.
     */
    function executeSwitch(defA, defB) {
      if (!defA || !defB || defA === defB || switchCooldown > 0) return false;
      var tmpOff = defA.assignedOffId;
      defA.assignedOffId = defB.assignedOffId;
      defB.assignedOffId = tmpOff;

      // Update roles cleanly if on-ball handler was involved
      var bh = getBallHandlerWrapper();
      if (bh) {
        if (defA.assignedOffId === bh.id) {
          defA.role = 'onball';
          if (defB.role === 'onball') defB.role = 'roam';
        } else if (defB.assignedOffId === bh.id) {
          defB.role = 'onball';
          if (defA.role === 'onball') defA.role = 'roam';
        }
      }

      // Brief acceleration smoothing so the switch feels natural and athletic
      defA._handoffTimer = Math.max(defA._handoffTimer || 0, 0.16);
      defB._handoffTimer = Math.max(defB._handoffTimer || 0, 0.16);
      defA.shellState = 'switched';
      defB.shellState = 'switched';
      switchCooldown = 0.85;
      lastSwitchPair = [defA.id, defB.id];

      if (typeof cfg.onSwitch === 'function') {
        cfg.onSwitch(defA.ref, defB.ref, defA, defB);
      }
      return true;
    }

    if (config.defenders || config.offense) {
      syncRosters(config.defenders || [], config.offense || []);
      assignInitialMatchups();
    }

    /**
     * Advances the entire defensive team by one tick.
     */
    function update(dt, world) {
      world = world || {};
      if (world.defenders || world.offense) {
        syncRosters(world.defenders || defenders, world.offense || offense);
      }
      if (typeof world.runnerCrossing === 'boolean') cfg.runnerCrossing = world.runnerCrossing;
      if (typeof world.stumbleSlideDt === 'number') cfg.stumbleSlideDt = world.stumbleSlideDt;
      if (typeof world.scheme === 'string') cfg.scheme = world.scheme;
      if (typeof world.screenCoverage === 'string') cfg.screenCoverage = world.screenCoverage;
      if (switchCooldown > 0) switchCooldown = Math.max(0, switchCooldown - dt);

      // Ensure every defender has a valid assignment
      var needsInit = false;
      for (var c0 = 0; c0 < defenders.length; c0++) {
        if (!isZoneScheme(cfg.scheme) && !defenders[c0].assignedOffId) { needsInit = true; break; }
        if (isZoneScheme(cfg.scheme) && defenders[c0].zoneSlotIndex < 0) { needsInit = true; break; }
      }
      if (needsInit && offense.length > 0) assignInitialMatchups();

      var bh = getBallHandlerWrapper();
      var ctx = G.analyzeCourt(R, {
        offense: offense,
        defenders: defenders,
        ballHandler: bh,
        ball: world.ball || null,
        isDriving: Boolean(world.isDriving),
        onBallBeaten: Boolean(world.onBallBeaten),
        stallingAtRim: Boolean(world.stallingAtRim),
        rimStallTimer: world.rimStallTimer || 0,
        screenUseWindow: world.screenUseWindow || 0,
        isAiming: Boolean(world.isAiming),
        mode: cfg.mode
      });

      var scriptEvents = world.scriptEvents || {
        aiming: Boolean(world.isAiming),
        released: Boolean(world.ball && world.ball.flying),
        dribbled: Boolean(world.dribbled),
        driving: Boolean(world.isDriving),
        player: bh ? bh.ref : null,
        ballTarget: (world.ball && world.ball.targetTm) || null
      };

      var minY = typeof world.minY === 'number' ? world.minY : (R.HOOP_Y + 18);
      var maxY = typeof world.maxY === 'number' ? world.maxY : (R.HALFCOURT_Y - 14);

      // STEP 1: Step scripted defenders & detect seamless Script-to-AI handoffs
      for (var si = 0; si < defenders.length; si++) {
        var sd = defenders[si];
        var sRef = sd.ref;
        sd._scriptActive = false;
        if (sRef && sRef._script && (!sRef.stumbleTimer || sRef.stumbleTimer <= 0) && R.stepScriptedActor) {
          var owned = R.stepScriptedActor(sRef, dt, {
            useCurXY: sd.useCurXY,
            minY: minY,
            maxY: maxY,
            events: scriptEvents
          });
          if (owned) {
            sd._scriptActive = true;
            sd.shellState = 'scripted';
          } else if (sRef._justHandedOff) {
            sRef._justHandedOff = false;
            acquirePostScriptMatchup(sd);
          }
        }
      }

      // STEP 2: Process active Screens & Atomic Switches (for non-zone schemes)
      var intentsById = {};
      var switchedThisFrame = false;

      if (!isZoneScheme(cfg.scheme) && ctx.screens.length > 0) {
        for (var scrI = 0; scrI < ctx.screens.length; scrI++) {
          var scr = ctx.screens[scrI];
          var onD = scr.onDef;
          var bigD = scr.screenerDef;
          if (!onD || onD._scriptActive) continue;

          var covOut = B.computeScreenCoverageIntents(scr, onD, (bigD && !bigD._scriptActive) ? bigD : null, ctx, cfg, dt);
          if (covOut.shouldSwitch && bigD && !bigD._scriptActive) {
            if (executeSwitch(onD, bigD)) {
              switchedThisFrame = true;
              continue; // Re-evaluate fresh post-switch matchups in Step 4!
            }
          }
          if (covOut.onIntent) intentsById[onD.id] = covOut.onIntent;
          if (covOut.bigIntent && bigD && !bigD._scriptActive) intentsById[bigD.id] = covOut.bigIntent;
        }
      }

      // STEP 3: Identify Primary Help Rim Defender & Optional Weak-Side X-Out Rotator
      var primaryHelpDef = null;
      var primaryHelpTarget = null;
      var xOutDef = null;

      if (!isZoneScheme(cfg.scheme)) {
        // Explicit 'help' defender takes priority; otherwise deepest help-side defender on drive!
        for (var hi = 0; hi < defenders.length; hi++) {
          if (defenders[hi].role === 'help' && !defenders[hi]._scriptActive) {
            primaryHelpDef = defenders[hi];
            break;
          }
        }
        if (!primaryHelpDef && ctx.drive.penetrating) {
          var bestHelpD = 99999;
          for (var hi2 = 0; hi2 < defenders.length; hi2++) {
            var candH = defenders[hi2];
            if (candH._scriptActive || candH.role === 'onball' || intentsById[candH.id]) continue;
            var hOff = candH.assignedOffId ? ctx.offenseInfo[candH.assignedOffId] : null;
            if (hOff && hOff.passLineRole === 'two_passes_away') {
              var cp = S.getActorXY(candH);
              var dRim = dist(cp.x, cp.y, R.HOOP_X, R.HOOP_Y + 34);
              if (dRim < bestHelpD) { bestHelpD = dRim; primaryHelpDef = candH; }
            }
          }
        }

        if (primaryHelpDef) {
          primaryHelpTarget = primaryHelpDef.assignedOffId ? ctx.offenseInfo[primaryHelpDef.assignedOffId] : null;
          var hRef = primaryHelpDef.ref;
          var helpCommitted = Boolean(hRef && (hRef.phase === 'committed' || hRef.phase === 'contesting'));
          // In 4v4 / 5v5, designate a secondary weak-side X-out rotator when primary help commits!
          if (helpCommitted && primaryHelpTarget) {
            var bestXD = 99999;
            for (var xi = 0; xi < defenders.length; xi++) {
              var candX = defenders[xi];
              if (candX === primaryHelpDef || candX._scriptActive || candX.role === 'onball' || intentsById[candX.id]) continue;
              var xOff = candX.assignedOffId ? ctx.offenseInfo[candX.assignedOffId] : null;
              if (xOff && !xOff.isBallHandler) {
                var xp = S.getActorXY(candX);
                var dToOpen = dist(xp.x, xp.y, primaryHelpTarget.x, primaryHelpTarget.y);
                if (dToOpen < bestXD && dToOpen < 190) {
                  bestXD = dToOpen;
                  xOutDef = candX;
                }
              }
            }
          }
        }
      }

      // STEP 4: Compute Individual Tactical Intents for every AI-controlled defender
      var zoneSlots = (isZoneScheme(cfg.scheme) || cfg.scheme === 'box_and_1') ? B.getZoneSlots(cfg.scheme) : null;
      var claimedZoneThreats = {};

      // In Box-and-1, let the chaser claim their target (TU) first so box zone defenders never double-stack!
      if (cfg.scheme === 'box_and_1') {
        for (var chI = 0; chI < defenders.length; chI++) {
          var chD = defenders[chI];
          if (chD.role === 'chaser' && chD.assignedOffId) {
            claimedZoneThreats[chD.assignedOffId] = chD.id;
          }
        }
      }

      // Order zone defenders by proximity to ball so the closest zone defender claims the ball-handler first
      var defOrder = defenders.slice();
      if (zoneSlots) {
        defOrder.sort(function (a, b) {
          var pa = S.getActorXY(a);
          var pb = S.getActorXY(b);
          return dist(pa.x, pa.y, ctx.ballX, ctx.ballY) - dist(pb.x, pb.y, ctx.ballX, ctx.ballY);
        });
      }

      for (var di = 0; di < defOrder.length; di++) {
        var def = defOrder[di];
        if (def._scriptActive) continue;
        if (intentsById[def.id]) continue; // already planned by screenCoverage

        if (isZoneScheme(cfg.scheme)) {
          var zSlot = zoneSlots[Math.max(0, def.zoneSlotIndex) % zoneSlots.length];
          intentsById[def.id] = B.computeZoneIntent(def, zSlot, ctx, cfg, claimedZoneThreats);
          continue;
        }

        if (cfg.scheme === 'box_and_1' && def.role !== 'chaser') {
          var bSlot = zoneSlots[Math.max(0, def.zoneSlotIndex) % zoneSlots.length];
          intentsById[def.id] = B.computeZoneIntent(def, bSlot, ctx, cfg, claimedZoneThreats);
          continue;
        }

        var assignedInfo = def.assignedOffId ? ctx.offenseInfo[def.assignedOffId] : null;

        if ((assignedInfo && assignedInfo.isBallHandler) || def.role === 'onball' || def.role === 'chaser') {
          intentsById[def.id] = B.computeOnBallIntent(def, ctx, cfg, dt);
        } else if (def === primaryHelpDef && (def.role === 'help' || ctx.drive.penetrating)) {
          intentsById[def.id] = B.computeHelpRimIntent(def, assignedInfo, ctx, cfg, dt);
        } else if (def === xOutDef) {
          intentsById[def.id] = B.computeXOutIntent(def, assignedInfo, primaryHelpTarget, ctx, cfg);
        } else {
          intentsById[def.id] = B.computeManOffBallIntent(def, assignedInfo, ctx, cfg);
        }
      }

      // STEP 5: Build Shared Obstacle List with Right-of-Way Priorities
      var obstacles = [];
      for (var oi2 = 0; oi2 < offense.length; oi2++) {
        var offA = offense[oi2];
        obstacles.push({
          ref: offA.ref,
          r: offA.r,
          pinned: Boolean(offA.role === 'screener' && !offA.rolling),
          priority: offA.isBallHandler ? S.PRIORITY.ONBALL : (offA.role === 'screener' ? S.PRIORITY.PINNED : S.PRIORITY.OFFBALL)
        });
      }
      for (var di2 = 0; di2 < defenders.length; di2++) {
        var defA = defenders[di2];
        var dInt = intentsById[defA.id];
        obstacles.push({
          ref: defA.ref,
          useCurXY: defA.useCurXY,
          r: defA.r,
          pinned: Boolean(defA.ref && defA.ref.planted) || Boolean(defA._scriptActive),
          priority: dInt ? dInt.priority : (defA.role === 'onball' ? S.PRIORITY.ONBALL : S.PRIORITY.OFFBALL)
        });
      }

      // STEP 6: Step Proactive Steering & Locomotion for every AI-controlled defender
      var boundMinX = typeof world.minX === 'number' ? world.minX : (R.COURT_LEFT + 12);
      var boundMaxX = typeof world.maxX === 'number' ? world.maxX : (R.COURT_RIGHT - 12);
      for (var di3 = 0; di3 < defenders.length; di3++) {
        var defS = defenders[di3];
        if (defS._scriptActive) continue;
        var intent = intentsById[defS.id];
        if (!intent) continue;
        S.stepDefender(defS, intent, obstacles, dt, {
          R: R,
          minX: boundMinX,
          maxX: boundMaxX,
          minY: minY,
          maxY: maxY
        });
      }

      // STEP 7: Gentle Defender-to-Defender Safety Separation Guard (prevents sprite overlap on tight switches!)
      if (R.resolvePlayerSpacing && defenders.length >= 2) {
        var defSpaceList = [];
        for (var ds = 0; ds < defenders.length; ds++) {
          var dObj = defenders[ds];
          defSpaceList.push({
            ref: dObj.ref,
            useCurXY: dObj.useCurXY,
            r: dObj.r,
            pinned: Boolean((dObj.ref && dObj.ref.planted) || dObj._scriptActive)
          });
        }
        R.resolvePlayerSpacing(defSpaceList, {
          passes: 2,
          pad: 2.0,
          minDist: 24.0,
          minX: boundMinX,
          maxX: boundMaxX,
          minY: minY,
          maxY: maxY
        });
      }

      // Find current live onBallDef for callers
      var liveOnBall = null;
      for (var ob = 0; ob < defenders.length; ob++) {
        if (defenders[ob].role === 'onball' || (bh && defenders[ob].assignedOffId === bh.id)) {
          liveOnBall = defenders[ob];
          break;
        }
      }

      return {
        ctx: ctx,
        defenders: defenders,
        onBallDef: liveOnBall,
        primaryHelpDef: primaryHelpDef,
        xOutDef: xOutDef,
        activeScreens: ctx.screens,
        switchedThisFrame: switchedThisFrame,
        lastSwitchPair: lastSwitchPair
      };
    }

    return {
      update: update,
      syncRosters: syncRosters,
      assignInitialMatchups: assignInitialMatchups,
      executeSwitch: executeSwitch,
      getDefenders: function () { return defenders; },
      getConfig: function () { return cfg; }
    };
  }

  NSB.match.defenseAI.createTeamDefense = createTeamDefense;
  NSB.match.defenseAI.SCHEMES = [
    'man_to_man',
    'switch_all',
    'zone_2_3',
    'zone_3_2',
    'zone_1_3_1',
    'box_and_1',
    'trap_blitz'
  ];
  NSB.match.defenseAI.SCREEN_COVERAGES = [
    'auto',
    'drop',
    'over',
    'under',
    'hedge',
    'blitz',
    'switch',
    'ice'
  ];
})(window.NSB);
