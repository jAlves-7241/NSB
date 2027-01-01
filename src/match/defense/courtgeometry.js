(function (NSB) {
  'use strict';

  NSB.match = NSB.match || {};
  NSB.match.defenseAI = NSB.match.defenseAI || {};

  /**
   * =========================================================================
   * DEFENSIVE COURT GEOMETRY & TACTICAL PERCEPTION (courtgeometry.js)
   * =========================================================================
   * Computes a shared per-frame DefenseContext consumed by all behaviors:
   *   - Ball position, hoop axes, and Strong-Side vs. Help-Side Split-Line
   *   - Per-offender classification: ball_handler | one_pass_away | two_passes_away
   *   - Drive penetration threat, beaten status, and FIBA legal charge spot
   *   - Live On-Ball (PnR) and Off-Ball (Pindown/Flare/Back) Screen Detection
   */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function getPos(actor) {
    if (!actor) return { x: 170, y: 180 };
    var x = typeof actor.curX === 'number' && typeof actor.x !== 'number' ? actor.curX : actor.x;
    var y = typeof actor.curY === 'number' && typeof actor.y !== 'number' ? actor.curY : actor.y;
    return {
      x: typeof x === 'number' ? x : 170,
      y: typeof y === 'number' ? y : 180
    };
  }

  function pointToSegmentDist(px, py, ax, ay, bx, by) {
    var abx = bx - ax;
    var aby = by - ay;
    var lenSq = abx * abx + aby * aby;
    if (lenSq < 0.0001) return { dist: Math.hypot(px - ax, py - ay), t: 0 };
    var t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    var cx = ax + abx * t;
    var cy = ay + aby * t;
    return { dist: Math.hypot(px - cx, py - cy), t: t, cx: cx, cy: cy };
  }

  /**
   * Computes hoop-oriented unit axes from a court point (x, y) toward the rim.
   * ux, uy -> toward hoop
   * px, py -> perpendicular to hoop line (pointing roughly right: px >= 0)
   */
  function getHoopAxes(R, x, y) {
    var hx = R.HOOP_X - x;
    var hy = (R.HOOP_Y + 8) - y;
    var hLen = Math.max(1, Math.hypot(hx, hy));
    var ux = hx / hLen;
    var uy = hy / hLen;
    var px = -uy;
    var py = ux;
    if (px < 0) {
      px = -px;
      py = -py;
    }
    return { ux: ux, uy: uy, px: px, py: py, dist: hLen };
  }

  /**
   * Builds the per-frame DefenseContext for a defensive team.
   */
  function analyzeCourt(R, world) {
    world = world || {};
    var offense = Array.isArray(world.offense) ? world.offense : [];
    var defenders = Array.isArray(world.defenders) ? world.defenders : [];
    var ballHandler = world.ballHandler || (offense.length ? offense[0] : null);
    var bhPos = getPos(ballHandler);
    var ball = world.ball || null;
    var ballInFlight = Boolean(ball && ball.flying);
    var ballX = ballInFlight && typeof ball.x === 'number' ? ball.x : bhPos.x;
    var ballY = ballInFlight && typeof ball.y === 'number' ? ball.y : bhPos.y;
    var ballVx = ballInFlight && typeof ball.vx === 'number' ? ball.vx : (ballHandler && ballHandler.vx || 0);
    var ballVy = ballInFlight && typeof ball.vy === 'number' ? ball.vy : (ballHandler && ballHandler.vy || 0);

    var hoopAxes = getHoopAxes(R, bhPos.x, bhPos.y);
    var ballDistToHoop = dist(bhPos.x, bhPos.y, R.HOOP_X, R.HOOP_Y + 8);

    // Basket-to-ball split-line:
    //   ballSide = -1 (left), +1 (right), 0 (centered top of key)
    var ballOffsetX = ballX - R.HOOP_X;
    var ballCenterBand = Math.abs(ballOffsetX) < 26;
    var ballSide = ballCenterBand ? 0 : (ballOffsetX > 0 ? 1 : -1);

    // Classify every offensive player relative to ball, split-line, and rim
    var offenseInfo = {};
    var offList = [];

    for (var i = 0; i < offense.length; i++) {
      var o = offense[i];
      if (!o) continue;
      var oid = o.id || ('off_' + i);
      var op = getPos(o);
      var dBall = dist(op.x, op.y, ballX, ballY);
      var dHoop = dist(op.x, op.y, R.HOOP_X, R.HOOP_Y + 6);
      var isBH = (o === ballHandler);
      var is3 = typeof R.isBehindThreePointLine === 'function'
        ? R.isBehindThreePointLine(op.x, op.y)
        : (dHoop >= (R.THREE_PT_R || 143));
      var isCorner = op.y < 122 && Math.abs(op.x - R.HOOP_X) >= 102;
      var isLowPost = !isCorner && op.y < 146 && Math.abs(op.x - R.HOOP_X) < 92;
      var isSpacer = Boolean(is3 || o.label === '3PT' || o.role === 'spacer');
      var side = Math.abs(op.x - R.HOOP_X) < 18 ? 0 : (op.x > R.HOOP_X ? 1 : -1);

      // Detect if a pass in flight is specifically heading toward this player
      var isBallIncoming = false;
      if (ballInFlight && ball && ball.intent === 'pass') {
        if (ball.targetTm && ball.targetTm === o.ref) {
          isBallIncoming = true;
        } else {
          var bSpd = Math.hypot(ballVx, ballVy);
          if (bSpd > 25) {
            var toOx = op.x - ballX;
            var toOy = op.y - ballY;
            var toOD = Math.max(1, Math.hypot(toOx, toOy));
            var dot = (toOx / toOD) * (ballVx / bSpd) + (toOy / toOD) * (ballVy / bSpd);
            if (dot > 0.86 && toOD < 220) isBallIncoming = true;
          }
        }
      }

      var info = {
        id: oid,
        actor: o,
        x: op.x,
        y: op.y,
        vx: o.vx || 0,
        vy: o.vy || 0,
        isBallHandler: isBH,
        distToBall: dBall,
        distToHoop: dHoop,
        isThreePtThreat: isSpacer,
        isBehindArc: is3,
        isCorner: isCorner,
        isLowPost: isLowPost,
        isRolling: Boolean(o.rolling || (o.role === 'screener' && o.ref && o.ref.rolling)),
        isScreener: Boolean(o.role === 'screener' && !(o.ref && o.ref.rolling)),
        side: side,
        passLineRole: isBH ? 'ball_handler' : 'two_passes_away',
        isBallIncoming: isBallIncoming
      };
      offenseInfo[oid] = info;
      offList.push(info);
    }

    // Second pass: determine First Line of Pass ('one_pass_away') vs Help Side ('two_passes_away')
    for (var j = 0; j < offList.length; j++) {
      var oi = offList[j];
      if (oi.isBallHandler) continue;

      var sameSide = (ballSide !== 0 && oi.side === ballSide);
      var adjacentFromCenter = (ballSide === 0 && oi.distToBall <= 168);
      var closeDirectPass = (oi.distToBall <= 118);

      // Check if another teammate stands directly along the pass line (making this player 2 passes away)
      var blockedByTeammate = false;
      if (!closeDirectPass && oi.distToBall > 96) {
        for (var k = 0; k < offList.length; k++) {
          var other = offList[k];
          if (other === oi || other.isBallHandler) continue;
          var seg = pointToSegmentDist(other.x, other.y, bhPos.x, bhPos.y, oi.x, oi.y);
          if (seg.t > 0.18 && seg.t < 0.82 && seg.dist < 28) {
            blockedByTeammate = true;
            break;
          }
        }
      }

      if (!blockedByTeammate && (sameSide || adjacentFromCenter || closeDirectPass)) {
        // Opposite-side corner when ball is on a wing is ALWAYS help-side (two_passes_away)
        if (ballSide !== 0 && oi.side === -ballSide && (oi.isCorner || oi.distToBall > 124)) {
          oi.passLineRole = 'two_passes_away';
        } else {
          oi.passLineRole = 'one_pass_away';
        }
      } else {
        oi.passLineRole = 'two_passes_away';
      }
    }

    // Drive threat & FIBA legal charge spot calculation
    var bhVx = (ballHandler && typeof ballHandler.vx === 'number') ? ballHandler.vx : 0;
    var bhVy = (ballHandler && typeof ballHandler.vy === 'number') ? ballHandler.vy : 0;
    var speedTowardHoop = bhVx * hoopAxes.ux + bhVy * hoopAxes.uy;
    var isDriving = Boolean(world.isDriving) || (speedTowardHoop > 34 && ballDistToHoop < 160);

    var fhX = bhPos.x - R.HOOP_X;
    var fhY = bhPos.y - (R.HOOP_Y + 6);
    var fhL = Math.max(1, Math.hypot(fhX, fhY));
    var chargeSpot = {
      x: clamp(R.HOOP_X + (fhX / fhL) * 35, 118, 222),
      y: clamp((R.HOOP_Y + 6) + (fhY / fhL) * 35, R.HOOP_Y + 26, 134)
    };
    var rimContestSpot = {
      x: clamp(R.HOOP_X + (fhX / fhL) * 23, 128, 212),
      y: clamp((R.HOOP_Y + 6) + (fhY / fhL) * 23, R.HOOP_Y + 20, 122)
    };

    var drive = {
      active: isDriving,
      penetrating: Boolean(isDriving && ballDistToHoop <= 144),
      deepPaint: Boolean(isDriving && ballDistToHoop <= 96),
      speedTowardHoop: speedTowardHoop,
      distToHoop: ballDistToHoop,
      onBallBeaten: Boolean(world.onBallBeaten),
      stallingAtRim: Boolean(world.stallingAtRim),
      rimStallTimer: world.rimStallTimer || 0,
      chargeSpot: chargeSpot,
      rimContestSpot: rimContestSpot
    };

    // Detect active On-Ball and Off-Ball Screens
    var screens = detectScreens(R, offList, defenders, ballHandler, hoopAxes, world);

    return {
      R: R,
      ballHandler: ballHandler,
      ballHandlerPos: bhPos,
      ballX: ballX,
      ballY: ballY,
      ballVx: ballVx,
      ballVy: ballVy,
      ballInFlight: ballInFlight,
      ballSide: ballSide,
      ballCenterBand: ballCenterBand,
      hoopAxes: hoopAxes,
      ballDistToHoop: ballDistToHoop,
      offenseInfo: offenseInfo,
      offenseList: offList,
      drive: drive,
      screens: screens,
      isAiming: Boolean(world.isAiming),
      mode: world.mode || 'generic'
    };
  }

  /**
   * Detects active on-ball screens (PnR) and off-ball screens (pindown / flare / back-screen).
   */
  function detectScreens(R, offList, defenders, ballHandler, bhHoopAxes, world) {
    var screens = [];
    if (offList.length < 2 || defenders.length < 1) return screens;

    var bhPos = getPos(ballHandler);

    // Helper: find defender currently guarding an offensive player id
    function findDefenderFor(offId) {
      for (var i = 0; i < defenders.length; i++) {
        if (defenders[i].assignedOffId === offId) return defenders[i];
      }
      return null;
    }

    var onBallDef = ballHandler ? findDefenderFor(ballHandler.id) : null;
    if (!onBallDef && defenders.length) {
      for (var d0 = 0; d0 < defenders.length; d0++) {
        if (defenders[d0].role === 'onball') { onBallDef = defenders[d0]; break; }
      }
    }

    for (var sIdx = 0; sIdx < offList.length; sIdx++) {
      var cand = offList[sIdx];
      if (cand.isBallHandler) continue;
      var candSpd = Math.hypot(cand.vx, cand.vy);
      var explicitScreener = cand.isScreener && !cand.isRolling;
      var stationaryEnough = explicitScreener || (candSpd < 34);
      if (!stationaryEnough) continue;

      // 1. Check ON-BALL SCREEN (Pick & Roll)
      if (ballHandler && onBallDef && !cand.isRolling) {
        var dToBH = dist(cand.x, cand.y, bhPos.x, bhPos.y);
        var onDefPos = getPos(onBallDef);
        var dToOnDef = dist(cand.x, cand.y, onDefPos.x, onDefPos.y);
        var maxBhDist = explicitScreener ? 68 : 48;
        if (dToBH <= maxBhDist && dToBH >= 14 && dToOnDef <= 74) {
          var relX = cand.x - bhPos.x;
          var relY = cand.y - bhPos.y;
          var latProj = relX * bhHoopAxes.px + relY * bhHoopAxes.py;
          var screenSide = latProj >= 0 ? 1 : -1;

          // Compute clean hip clearance waypoints around the screener:
          //   overHipPt  -> high/perimeter side of screener (between screener & ball-handler)
          //   underHipPt -> hoop side of screener (between screener & basket)
          var scrClear = 26.5;
          var overHipPt = {
            x: clamp(cand.x - bhHoopAxes.ux * scrClear * 0.72 + bhHoopAxes.px * screenSide * 10, R.COURT_LEFT + 14, R.COURT_RIGHT - 14),
            y: clamp(cand.y - bhHoopAxes.uy * scrClear * 0.72 + bhHoopAxes.py * screenSide * 10, R.HOOP_Y + 20, R.HALFCOURT_Y - 14)
          };
          var underHipPt = {
            x: clamp(cand.x + bhHoopAxes.ux * scrClear * 0.92, R.COURT_LEFT + 14, R.COURT_RIGHT - 14),
            y: clamp(cand.y + bhHoopAxes.uy * scrClear * 0.92, R.HOOP_Y + 20, R.HALFCOURT_Y - 14)
          };
          // Hedge spot sits cleanly outside screen level so big & guard never collide
          var hedgeSpot = {
            x: clamp(bhPos.x + bhHoopAxes.ux * 32 + bhHoopAxes.px * screenSide * 28, R.COURT_LEFT + 18, R.COURT_RIGHT - 18),
            y: clamp(bhPos.y + bhHoopAxes.uy * 32 + bhHoopAxes.py * screenSide * 28, R.HOOP_Y + 24, R.HALFCOURT_Y - 16)
          };
          // Drop spot sits in mid-paint between screen/ball and rim
          var dropSpot = {
            x: clamp(R.HOOP_X + (bhPos.x - R.HOOP_X) * 0.32 + screenSide * 10, 82, R.W - 82),
            y: clamp(R.HOOP_Y + 54, R.HOOP_Y + 42, 146)
          };

          var screenerDef = findDefenderFor(cand.id);
          if (!screenerDef) {
            for (var bd = 0; bd < defenders.length; bd++) {
              if (defenders[bd] !== onBallDef && (defenders[bd].role === 'drop' || defenders[bd].role === 'hedge')) {
                screenerDef = defenders[bd];
                break;
              }
            }
          }

          var isWing = Math.abs(bhPos.x - R.HOOP_X) >= 52;
          var engaged = Boolean(
            dToOnDef <= 44 ||
            (world.screenUseWindow && world.screenUseWindow > 0) ||
            (world.isDriving && dToBH <= 54)
          );

          screens.push({
            kind: 'on_ball',
            screener: cand,
            beneficiary: offenseInfoLookup(offList, ballHandler.id),
            onDef: onBallDef,
            screenerDef: screenerDef,
            screenSide: screenSide,
            isWing: isWing,
            engaged: engaged,
            overHipPt: overHipPt,
            underHipPt: underHipPt,
            hedgeSpot: hedgeSpot,
            dropSpot: dropSpot
          });
          continue;
        }
      }

      // 2. Check OFF-BALL SCREEN (Pindown, Flare, Back-Screen, Stagger)
      for (var cIdx = 0; cIdx < offList.length; cIdx++) {
        var cutter = offList[cIdx];
        if (cutter === cand || cutter.isBallHandler) continue;
        var cutterSpd = Math.hypot(cutter.vx, cutter.vy);
        if (cutterSpd < 16 && !explicitScreener) continue;
        var dCutScr = dist(cand.x, cand.y, cutter.x, cutter.y);
        if (dCutScr > 52 || dCutScr < 12) continue;

        var cutDef = findDefenderFor(cutter.id);
        if (!cutDef) continue;
        var cdPos = getPos(cutDef);
        var segScr = pointToSegmentDist(cand.x, cand.y, cdPos.x, cdPos.y, cutter.x, cutter.y);
        if (segScr.t > 0.10 && segScr.t < 0.92 && segScr.dist <= 24) {
          var scrAxes = getHoopAxes(R, cand.x, cand.y);
          var offOver = {
            x: clamp(cand.x - scrAxes.ux * 25, R.COURT_LEFT + 14, R.COURT_RIGHT - 14),
            y: clamp(cand.y - scrAxes.uy * 25, R.HOOP_Y + 18, R.HALFCOURT_Y - 14)
          };
          var offUnder = {
            x: clamp(cand.x + scrAxes.ux * 26, R.COURT_LEFT + 14, R.COURT_RIGHT - 14),
            y: clamp(cand.y + scrAxes.uy * 26, R.HOOP_Y + 18, R.HALFCOURT_Y - 14)
          };
          screens.push({
            kind: 'off_ball',
            screener: cand,
            beneficiary: cutter,
            onDef: cutDef,
            screenerDef: findDefenderFor(cand.id),
            screenSide: (cutter.x >= cand.x) ? 1 : -1,
            isWing: Math.abs(cutter.x - R.HOOP_X) >= 52,
            engaged: dist(cdPos.x, cdPos.y, cand.x, cand.y) <= 38,
            overHipPt: offOver,
            underHipPt: offUnder
          });
        }
      }
    }

    return screens;
  }

  function offenseInfoLookup(offList, id) {
    for (var i = 0; i < offList.length; i++) {
      if (offList[i].id === id) return offList[i];
    }
    return offList[0] || null;
  }

  NSB.match.defenseAI.geometry = {
    clamp: clamp,
    dist: dist,
    getPos: getPos,
    pointToSegmentDist: pointToSegmentDist,
    getHoopAxes: getHoopAxes,
    analyzeCourt: analyzeCourt
  };
})(window.NSB);
