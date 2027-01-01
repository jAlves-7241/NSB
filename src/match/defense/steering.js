(function (NSB) {
  'use strict';

  NSB.match = NSB.match || {};
  NSB.match.defenseAI = NSB.match.defenseAI || {};

  /**
   * =========================================================================
   * PROACTIVE DEFENDER STEERING, LOCOMOTION & AVOIDANCE (steering.js)
   * =========================================================================
   * Replaces blind straight-line movement + violent post-hoc spacing push-out:
   *   1. Smooth arrival damping (zero target jitter / oscillation)
   *   2. Predictive agent-to-agent lateral avoidance with Right-of-Way priority
   *   3. Screen-hip waypoint routing (defenders intentionally glide over/under
   *      screens instead of slamming head-on into screeners)
   *   4. Physically bounded footwork acceleration & velocity-preserving
   *      Script-to-AI handoff blending!
   */

  var PRIORITY = {
    PINNED: 100,
    ONBALL: 80,
    HELP: 65,
    OFFBALL: 45,
    PASSIVE: 30
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function getActorXY(actor) {
    var useCur = Boolean(actor && actor.useCurXY);
    var ref = actor && actor.ref ? actor.ref : actor;
    if (!ref) return { x: 170, y: 180 };
    var x = useCur ? ref.curX : ref.x;
    var y = useCur ? ref.curY : ref.y;
    return {
      x: typeof x === 'number' ? x : 170,
      y: typeof y === 'number' ? y : 180
    };
  }

  function setActorXY(actor, x, y) {
    var useCur = Boolean(actor && actor.useCurXY);
    var ref = actor && actor.ref ? actor.ref : actor;
    if (!ref) return;
    if (useCur) {
      ref.curX = x;
      ref.curY = y;
    } else {
      ref.x = x;
      ref.y = y;
    }
  }

  /**
   * Checks whether an obstacle sits directly on the path between (ax, ay) and (tx, ty).
   */
  function obstacleBlocksPath(ax, ay, tx, ty, ox, oy, blockRadius) {
    var abx = tx - ax;
    var aby = ty - ay;
    var lenSq = abx * abx + aby * aby;
    if (lenSq < 16) return false;
    var t = ((ox - ax) * abx + (oy - ay) * aby) / lenSq;
    if (t <= 0.06 || t >= 0.96) return false;
    var cx = ax + abx * t;
    var cy = ay + aby * t;
    return Math.hypot(ox - cx, oy - cy) < blockRadius;
  }

  /**
   * Steps a single defender forward using smooth target-seek, screen-hip routing,
   * prioritized predictive collision avoidance, and footwork inertia.
   */
  function stepDefender(def, intent, obstacles, dt, opts) {
    if (!def || !intent) return;
    opts = opts || {};
    var R = opts.R || NSB.match.renderer;
    var ref = def.ref || def;
    var pos = getActorXY(def);
    var x = pos.x;
    var y = pos.y;

    var minX = typeof opts.minX === 'number' ? opts.minX : (R ? R.COURT_LEFT + 12 : 24);
    var maxX = typeof opts.maxX === 'number' ? opts.maxX : (R ? R.COURT_RIGHT - 12 : 316);
    var minY = typeof opts.minY === 'number' ? opts.minY : (R ? R.HOOP_Y + 18 : 88);
    var maxY = typeof opts.maxY === 'number' ? opts.maxY : (R ? R.HALFCOURT_Y - 14 : 290);

    var vx = typeof ref.vx === 'number' && isFinite(ref.vx) ? ref.vx : 0;
    var vy = typeof ref.vy === 'number' && isFinite(ref.vy) ? ref.vy : 0;

    // 1. Locked / Planted position (e.g. firmly planted legal charge stance)
    if (intent.lockPosition) {
      var brakeK = Math.max(0, 1 - dt * 16);
      ref.vx = vx * brakeK;
      ref.vy = vy * brakeK;
      return;
    }

    // 2. Physical momentum slide when stumbling (ankle-breaker!)
    if (intent.isStumbling) {
      var slideDt = typeof intent.stumbleSlideDt === 'number' ? intent.stumbleSlideDt : dt;
      x = clamp(x + vx * slideDt, minX, maxX);
      y = clamp(y + vy * slideDt, minY, maxY);
      var friction = Math.max(0, 1 - slideDt * 4.2);
      ref.vx = vx * friction;
      ref.vy = vy * friction;
      setActorXY(def, x, y);
      if (typeof ref.targetX === 'number') {
        ref.targetX = x;
        ref.targetY = y;
      }
      return;
    }

    // 3. Determine effective navigation target (using screen hip clearance if blocked by screener)
    var tx = typeof intent.tx === 'number' ? clamp(intent.tx, minX, maxX) : x;
    var ty = typeof intent.ty === 'number' ? clamp(intent.ty, minY, maxY) : y;

    if (intent.screenHipPt && intent.screenActor) {
      var scrPos = getActorXY(intent.screenActor);
      var dToHip = Math.hypot(intent.screenHipPt.x - x, intent.screenHipPt.y - y);
      if (dToHip > 8 && obstacleBlocksPath(x, y, tx, ty, scrPos.x, scrPos.y, 24.5)) {
        tx = clamp(intent.screenHipPt.x, minX, maxX);
        ty = clamp(intent.screenHipPt.y, minY, maxY);
      }
    }

    var dx = tx - x;
    var dy = ty - y;
    var distToTarget = Math.hypot(dx, dy);

    var maxSpeed = typeof intent.maxSpeed === 'number' ? intent.maxSpeed : 115;
    var accel = typeof intent.accel === 'number' ? intent.accel : 380;
    var arriveR = typeof intent.arriveRadius === 'number' ? intent.arriveRadius : 14;
    var myPriority = typeof intent.priority === 'number' ? intent.priority : PRIORITY.OFFBALL;

    // Desired seek velocity with smooth arrival ramp
    var desVx = 0;
    var desVy = 0;
    var goalUx = 0;
    var goalUy = 0;
    if (distToTarget > 1.2) {
      goalUx = dx / distToTarget;
      goalUy = dy / distToTarget;
      var arriveScale = distToTarget < arriveR ? (distToTarget / arriveR) : 1.0;
      desVx = goalUx * maxSpeed * arriveScale;
      desVy = goalUy * maxSpeed * arriveScale;
    }

    // 4. Proactive Predictive Collision Avoidance (teammates, non-assigned players, non-clipped obstacles)
    var avoidX = 0;
    var avoidY = 0;
    var myR = typeof def.r === 'number' ? def.r : 11;
    var lookaheadT = 0.36;

    if (Array.isArray(obstacles) && obstacles.length > 0 && !intent.disableAvoidance) {
      for (var i = 0; i < obstacles.length; i++) {
        var obs = obstacles[i];
        if (!obs) continue;
        var obsRef = obs.ref || obs;
        if (obsRef === ref) continue;
        if (intent.ignoreRef && obsRef === intent.ignoreRef) continue;
        if (intent.allowContactWithRef && obsRef === intent.allowContactWithRef) continue;

        var op = getActorXY(obs);
        var obsVx = typeof obsRef.vx === 'number' && isFinite(obsRef.vx) ? obsRef.vx : 0;
        var obsVy = typeof obsRef.vy === 'number' && isFinite(obsRef.vy) ? obsRef.vy : 0;
        var obsR = typeof obs.r === 'number' ? obs.r : 11.5;
        var obsPriority = typeof obs.priority === 'number' ? obs.priority : PRIORITY.OFFBALL;

        // Right-of-way yield weight
        var yieldW;
        if (obs.pinned || obsPriority > myPriority) {
          yieldW = 1.05;
        } else if (obsPriority === myPriority) {
          yieldW = 0.62;
        } else {
          // Higher-priority defender only makes a small adjustment; lower-priority yields!
          yieldW = 0.24;
        }

        // Physical clearance buffer
        var personalR = myR + obsR + 5.5;
        var softWarnR = personalR + 9.0;

        var rx = x - op.x;
        var ry = y - op.y;
        var dNow = Math.hypot(rx, ry);

        // (A) Immediate proximity soft cushion + strong close-range body separation
        if (dNow < softWarnR) {
          var nx, ny;
          if (dNow < 0.01) {
            var aSeed = ((i * 7 + (def.index || 0) * 13) % 12) * (Math.PI / 6);
            nx = Math.cos(aSeed);
            ny = Math.sin(aSeed);
          } else {
            nx = rx / dNow;
            ny = ry / dNow;
          }
          var closePen = dNow < personalR ? clamp((personalR - dNow) / personalR, 0, 1) : 0;
          var proxStrength = clamp((softWarnR - dNow) / (softWarnR - personalR * 0.65), 0, 1.5);
          // Even a higher-priority defender respects solid physical clearance once inside personalR!
          var effYield = dNow < personalR ? Math.max(yieldW, 0.72 + closePen * 0.65) : yieldW;
          var pushMag = maxSpeed * (0.90 * proxStrength + 1.45 * closePen) * effYield;

          // Blend outward separation with tangential slip around the obstacle toward our goal!
          var tangX = -ny;
          var tangY = nx;
          var slipSign = 1;
          if (distToTarget > 2) {
            var dotT = tangX * goalUx + tangY * goalUy;
            if (Math.abs(dotT) > 0.08) {
              slipSign = dotT >= 0 ? 1 : -1;
            } else {
              // Deterministic tie-break: keep defenders from oscillating left/right
              slipSign = ((def.index || 0) % 2 === 0) ? 1 : -1;
            }
          }
          var outW = 0.72 + closePen * 0.25;
          var tangW = Math.max(0.28, 0.72 - closePen * 0.35);
          avoidX += (nx * outW + tangX * slipSign * tangW) * pushMag;
          avoidY += (ny * outW + tangY * slipSign * tangW) * pushMag;
        }

        // (B) Predictive Time-to-Closest-Approach (glide smoothly around moving teammates/cutters!)
        if (dNow < 76 && dNow >= personalR * 0.85) {
          var relVx = desVx - obsVx;
          var relVy = desVy - obsVy;
          var relSpdSq = relVx * relVx + relVy * relVy;
          if (relSpdSq > 36) {
            // tca minimizes |(p_me + v_me*t) - (p_obs + v_obs*t)|^2
            var tca = clamp(-((rx * relVx) + (ry * relVy)) / relSpdSq, 0, lookaheadT);
            if (tca > 0.02) {
              var futRx = rx + relVx * tca;
              var futRy = ry + relVy * tca;
              var futD = Math.hypot(futRx, futRy);
              if (futD < personalR) {
                var urgency = (1 - tca / lookaheadT) * (1 - futD / personalR);
                var fnx, fny;
                if (futD < 0.01) {
                  // Direct head-on course: pick smooth perpendicular dodge toward goal or right-hand rule
                  var rLen = Math.sqrt(relSpdSq);
                  fnx = -relVy / rLen;
                  fny = relVx / rLen;
                  if (distToTarget > 2 && (fnx * goalUx + fny * goalUy) < -0.1) {
                    fnx = -fnx;
                    fny = -fny;
                  }
                } else {
                  fnx = futRx / futD;
                  fny = futRy / futD;
                }
                var predMag = maxSpeed * 0.95 * urgency * yieldW;
                avoidX += fnx * predMag;
                avoidY += fny * predMag;
              }
            }
          }
        }
      }
    }

    desVx += avoidX;
    desVy += avoidY;

    // Cap combined desired velocity cleanly to maxSpeed (allow slight 1.12x burst for emergency sidestep)
    var desMag = Math.hypot(desVx, desVy);
    var speedCap = maxSpeed * (Math.hypot(avoidX, avoidY) > 10 ? 1.10 : 1.0);
    if (desMag > speedCap && desMag > 0.001) {
      desVx = (desVx / desMag) * speedCap;
      desVy = (desVy / desMag) * speedCap;
    }

    // 5. Smooth Script-to-AI Handoff Blending (prevents abrupt velocity snaps when scripting finishes)
    var effAccel = accel;
    if (def._handoffTimer && def._handoffTimer > 0) {
      def._handoffTimer = Math.max(0, def._handoffTimer - dt);
      var handoffFrac = 1 - (def._handoffTimer / 0.28); // ramps 0 -> 1 over 0.28s
      effAccel = accel * (0.42 + 0.58 * handoffFrac);
    }

    // Integrate velocity with bounded footwork acceleration
    var dvx = desVx - vx;
    var dvy = desVy - vy;
    var dv = Math.hypot(dvx, dvy);
    var maxDv = effAccel * dt;
    if (dv > maxDv && dv > 0.001) {
      vx += (dvx / dv) * maxDv;
      vy += (dvy / dv) * maxDv;
    } else {
      vx = desVx;
      vy = desVy;
    }

    // Micro-deadzone to eliminate 0.1px idle jitter
    if (distToTarget < 1.8 && Math.hypot(avoidX, avoidY) < 4 && Math.hypot(vx, vy) < 8) {
      vx = 0;
      vy = 0;
    }

    x = clamp(x + vx * dt, minX, maxX);
    y = clamp(y + vy * dt, minY, maxY);

    ref.vx = vx;
    ref.vy = vy;
    setActorXY(def, x, y);
  }

  NSB.match.defenseAI.steering = {
    PRIORITY: PRIORITY,
    getActorXY: getActorXY,
    setActorXY: setActorXY,
    obstacleBlocksPath: obstacleBlocksPath,
    stepDefender: stepDefender
  };
})(window.NSB);
