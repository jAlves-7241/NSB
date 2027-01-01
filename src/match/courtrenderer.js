(function (NSB) {
  'use strict';

  // Exact FIBA-proportioned Half-Court extended to portrait mobile (340 x 436 logical px)
  // Top 44px gives headroom for the 2.5D elevated glass backboard & high-arc shots
  var W = 340;
  var H = 436;
  var COURT_LEFT = 12;
  var COURT_RIGHT = 328;
  var BASELINE_Y = 44;
  var HALFCOURT_Y = 304;
  var COURT_BOTTOM = 426;

  // 2.5D Projection: screenY = floorY - z * Z_SCALE
  var Z_SCALE = 0.52;

  // 3D Backboard & Hoop geometry (fully aligned visually and physically!)
  var HOOP_X = 170;
  var HOOP_Y = 70;
  var RIM_Z = 42;
  var RIM_RADIUS = 10.5;
  var BACKBOARD_Y = 58;
  var BACKBOARD_HALF_W = 28;
  var BACKBOARD_Z_MIN = 36;
  var BACKBOARD_Z_MAX = 78;
  var GRAVITY = 250;
  var PX_PER_METER = 21.0; // FIBA scale: 3PT arc 143px = 6.75m, court width 316px = 15m

  // Exact 3PT arc constants (corner x=32/308, radius 143 around HOOP)
  var THREE_R = 143;
  var THREE_CORNER_X = 32;
  var THREE_JOIN_ANGLE = Math.acos((HOOP_X - THREE_CORNER_X) / THREE_R); // ~0.2652 rad
  var THREE_JOIN_Y = HOOP_Y + THREE_R * Math.sin(THREE_JOIN_ANGLE);       // ~107.5

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function isBehindThreePointLine(x, y) {
    if (y <= THREE_JOIN_Y) {
      return Math.abs(x - HOOP_X) >= (HOOP_X - THREE_CORNER_X) - 2;
    }
    return dist(x, y, HOOP_X, HOOP_Y) >= THREE_R - 2;
  }

  function projectY(y, z) {
    return y - (z || 0) * Z_SCALE;
  }

  function parseHexColor(hex) {
    if (typeof hex !== 'string') return null;
    var raw = hex.replace(/^\s+|\s+$/g, '').replace(/^#/, '');
    if (raw.length === 3) {
      raw = raw.charAt(0) + raw.charAt(0) + raw.charAt(1) + raw.charAt(1) + raw.charAt(2) + raw.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null;
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16)
    };
  }

  function rgbToHex(rgb) {
    function toHex(v) {
      var h = clamp(Math.round(v), 0, 255).toString(16);
      return h.length < 2 ? '0' + h : h;
    }
    return '#' + toHex(rgb.r) + toHex(rgb.g) + toHex(rgb.b);
  }

  function rgbaString(rgb, alpha) {
    return 'rgba(' + Math.round(rgb.r) + ', ' + Math.round(rgb.g) + ', ' + Math.round(rgb.b) + ', ' + alpha + ')';
  }

  function rgbLuminance(rgb) {
    return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
  }

  function scaleRgb(rgb, factor) {
    return {
      r: clamp(rgb.r * factor, 0, 255),
      g: clamp(rgb.g * factor, 0, 255),
      b: clamp(rgb.b * factor, 0, 255)
    };
  }

  function clampLuminance(rgb, minLum, maxLum) {
    var lum = rgbLuminance(rgb);
    if (lum > maxLum && lum > 0) {
      return scaleRgb(rgb, maxLum / lum);
    }
    if (lum < minLum) {
      var k = (minLum - lum) / Math.max(1, 255 - lum);
      return {
        r: rgb.r + (255 - rgb.r) * k,
        g: rgb.g + (255 - rgb.g) * k,
        b: rgb.b + (255 - rgb.b) * k
      };
    }
    return { r: rgb.r, g: rgb.g, b: rgb.b };
  }

  function normalizeCompetition(competition) {
    if (typeof competition !== 'string') return '';
    return competition.replace(/^\s+|\s+$/g, '').toLowerCase().replace(/[\s-]+/g, '_');
  }

  function buildCourtTheme(context) {
    var info = context || {};
    var comp = normalizeCompetition(info.competition);
    var theme;

    if (comp === 'euroleague') {
      theme = {
        apronOuter: '#12141B',
        apronInner: '#262B36',
        paintFill: 'rgba(76, 42, 26, 0.92)',
        centerFill: 'rgba(232, 93, 4, 0.26)',
        centerRing: '#FAF7F0',
        watermark: 'EUROLEAGUE'
      };
    } else if (comp === 'eurocup') {
      theme = {
        apronOuter: '#101B24',
        apronInner: '#183646',
        paintFill: 'rgba(19, 60, 77, 0.92)',
        centerFill: 'rgba(14, 165, 233, 0.24)',
        centerRing: '#FAF7F0',
        watermark: 'EUROCUP'
      };
    } else if (comp === 'fiba_bcl' || comp === 'fiba_europe_cup') {
      theme = {
        apronOuter: '#10192E',
        apronInner: '#1E335E',
        paintFill: 'rgba(26, 46, 90, 0.94)',
        centerFill: 'rgba(245, 158, 11, 0.24)',
        centerRing: '#FAF7F0',
        watermark: comp === 'fiba_bcl' ? 'FIBA BCL' : 'EUROPE CUP'
      };
    } else if (comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics' || comp === 'fiba_windows' || comp === 'intl') {
      var intlWatermark = 'FIBA';
      if (comp === 'fiba_eurobasket') intlWatermark = 'EUROBASKET';
      else if (comp === 'fiba_world_cup') intlWatermark = 'WORLD CUP';
      else if (comp === 'fiba_olympics') intlWatermark = 'OLYMPICS';
      theme = {
        apronOuter: '#0D1B38',
        apronInner: '#142B52',
        paintFill: 'rgba(22, 56, 107, 0.94)',
        centerFill: 'rgba(250, 204, 21, 0.24)',
        centerRing: '#FAF7F0',
        watermark: intlWatermark
      };
    } else {
      // Domestic clubs: darkened home primary for the lane, deeper shade for the apron border
      var primary = parseHexColor(info.homeColor) || { r: 30, g: 50, b: 74 };
      var safePrimary = clampLuminance(primary, 24, 88);
      var paintRgb = scaleRgb(safePrimary, 0.82);
      var apronRgb = scaleRgb(safePrimary, 0.42);
      var secondary = parseHexColor(info.homeSecondary);
      var centerRgb = secondary
        ? clampLuminance(secondary, 20, 110)
        : scaleRgb(safePrimary, 1.25);
      var shortName = info.homeShort != null
        ? String(info.homeShort).replace(/[^0-9A-Za-zÀ-ÿ ._-]/g, '').replace(/^\s+|\s+$/g, '').slice(0, 12).toUpperCase()
        : '';
      theme = {
        apronOuter: '#182433',
        apronInner: rgbToHex(apronRgb),
        paintFill: rgbaString(paintRgb, 0.86),
        centerFill: rgbaString(centerRgb, secondary ? 0.32 : 0.26),
        centerRing: '#FAF7F0',
        watermark: shortName
      };
    }

    return theme;
  }

  NSB.match.renderer = {
    W: W,
    H: H,
    COURT_LEFT: COURT_LEFT,
    COURT_RIGHT: COURT_RIGHT,
    BASELINE_Y: BASELINE_Y,
    HALFCOURT_Y: HALFCOURT_Y,
    COURT_BOTTOM: COURT_BOTTOM,
    Z_SCALE: Z_SCALE,
    HOOP_X: HOOP_X,
    HOOP_Y: HOOP_Y,
    RIM_Z: RIM_Z,
    RIM_RADIUS: RIM_RADIUS,
    BACKBOARD_Y: BACKBOARD_Y,
    BACKBOARD_HALF_W: BACKBOARD_HALF_W,
    BACKBOARD_Z_MIN: BACKBOARD_Z_MIN,
    BACKBOARD_Z_MAX: BACKBOARD_Z_MAX,
    GRAVITY: GRAVITY,
    PX_PER_METER: PX_PER_METER,
    clamp: clamp,
    dist: dist,
    isBehindThreePointLine: isBehindThreePointLine,
    projectY: projectY,
    buildCourtTheme: buildCourtTheme,

    /**
     * Checks whether a basketball is out of bounds according to FIBA court lines:
     *  - On the floor (z <= 0.5): touching or crossing COURT_LEFT (12), COURT_RIGHT (328),
     *    BASELINE_Y (44), or COURT_BOTTOM (426).
     *  - Airborne (z > 0.5): clearly past the playable arena perimeter where no inbounds
     *    player can catch/save it.
     */
    getOutOfBounds: function (ball, opts) {
      if (!ball) return null;
      opts = opts || {};
      var z = typeof ball.z === 'number' ? ball.z : 0;
      var left = COURT_LEFT;
      var right = COURT_RIGHT;
      var top = BASELINE_Y;
      var bottom = (typeof opts.bottomY === 'number') ? opts.bottomY : COURT_BOTTOM;

      if (z <= 0.5) {
        if (ball.x <= left || ball.x >= right) {
          return { side: 'sideline', label: 'linha lateral' };
        }
        if (ball.y <= top) {
          return { side: 'baseline', label: 'linha final' };
        }
        if (ball.y >= bottom) {
          return { side: 'backcourt', label: 'linha de fundo' };
        }
        return null;
      }

      var airSidePad = typeof opts.airSidePad === 'number' ? opts.airSidePad : 10;
      var airTopPad = typeof opts.airTopPad === 'number' ? opts.airTopPad : 16;
      var airBotPad = typeof opts.airBotPad === 'number' ? opts.airBotPad : 8;
      if (ball.x < left - airSidePad || ball.x > right + airSidePad) {
        return { side: 'sideline', label: 'linha lateral' };
      }
      if (ball.y < top - airTopPad) {
        return { side: 'baseline', label: 'linha final' };
      }
      if (ball.y > bottom + airBotPad) {
        return { side: 'backcourt', label: 'linha de fundo' };
      }
      return null;
    },

    /**
     * Finds a court position near (x, y) clear of all points in `taken` (at least `minDist` apart)
     * and satisfying an optional `isValid(cx, cy)` predicate.
     */
    findClearSpot: function (x, y, taken, opts) {
      opts = opts || {};
      var minX = typeof opts.minX === 'number' ? opts.minX : (COURT_LEFT + 14);
      var maxX = typeof opts.maxX === 'number' ? opts.maxX : (COURT_RIGHT - 14);
      var minY = typeof opts.minY === 'number' ? opts.minY : (BASELINE_Y + 20);
      var maxY = typeof opts.maxY === 'number' ? opts.maxY : (HALFCOURT_Y - 18);
      var minDist = typeof opts.minDist === 'number' ? opts.minDist : 30;
      var isValid = typeof opts.isValid === 'function' ? opts.isValid : null;
      var list = taken || [];

      function minClearance(cx, cy) {
        var best = 9999;
        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (!t) continue;
          var tx = typeof t.curX === 'number' && typeof t.x !== 'number' ? t.curX : t.x;
          var ty = typeof t.curY === 'number' && typeof t.y !== 'number' ? t.curY : t.y;
          if (typeof tx !== 'number' || typeof ty !== 'number') continue;
          var d = Math.hypot(cx - tx, cy - ty);
          if (d < best) best = d;
        }
        return best;
      }

      var sx = clamp(x, minX, maxX);
      var sy = clamp(y, minY, maxY);
      if (minClearance(sx, sy) >= minDist && (!isValid || isValid(sx, sy))) {
        return { x: sx, y: sy };
      }

      var bestSpot = { x: sx, y: sy };
      var bestScore = -1;
      var radii = [16, 28, 42, 58, 76, 98, 124];
      var angles = 16;

      for (var ri = 0; ri < radii.length; ri++) {
        var rad = radii[ri];
        for (var ai = 0; ai < angles; ai++) {
          var ang = (Math.PI * 2 * ai) / angles;
          var cx = clamp(sx + Math.cos(ang) * rad, minX, maxX);
          var cy = clamp(sy + Math.sin(ang) * rad, minY, maxY);
          var clear = minClearance(cx, cy);
          var okPred = !isValid || isValid(cx, cy);
          if (clear >= minDist && okPred) {
            return { x: cx, y: cy };
          }
          var score = clear + (okPred ? 40 : 0) - rad * 0.08;
          if (score > bestScore) {
            bestScore = score;
            bestSpot = { x: cx, y: cy };
          }
        }
      }
      return bestSpot;
    },

    /**
     * Iterative soft-body player spacing solver so court sprites never overlap
     * or pass through each other visually. Respects `pinned` actors and per-actor bounds.
     */
    resolvePlayerSpacing: function (actors, opts) {
      if (!actors || actors.length < 2) return;
      opts = opts || {};
      var passes = typeof opts.passes === 'number' ? opts.passes : 3;
      var pad = typeof opts.pad === 'number' ? opts.pad : 3.0;
      var defaultMinDist = typeof opts.minDist === 'number' ? opts.minDist : 25.5;
      var defMinX = typeof opts.minX === 'number' ? opts.minX : (COURT_LEFT + 12);
      var defMaxX = typeof opts.maxX === 'number' ? opts.maxX : (COURT_RIGHT - 12);
      var defMinY = typeof opts.minY === 'number' ? opts.minY : (BASELINE_Y + 14);
      var defMaxY = typeof opts.maxY === 'number' ? opts.maxY : (COURT_BOTTOM - 16);

      var items = [];
      for (var i = 0; i < actors.length; i++) {
        var a = actors[i];
        if (!a) continue;
        var ref = a.ref || a;
        if (!ref) continue;
        var useCur = Boolean(a.useCurXY);
        var x = useCur ? ref.curX : ref.x;
        var y = useCur ? ref.curY : ref.y;
        if (typeof x !== 'number' || typeof y !== 'number') continue;
        items.push({
          ref: ref,
          useCur: useCur,
          x: x,
          y: y,
          r: typeof a.r === 'number' ? a.r : (typeof ref.r === 'number' ? ref.r : 11),
          pinned: Boolean(a.pinned),
          minX: typeof a.minX === 'number' ? a.minX : defMinX,
          maxX: typeof a.maxX === 'number' ? a.maxX : defMaxX,
          minY: typeof a.minY === 'number' ? a.minY : defMinY,
          maxY: typeof a.maxY === 'number' ? a.maxY : defMaxY
        });
      }

      if (items.length < 2) return;

      for (var p = 0; p < passes; p++) {
        for (i = 0; i < items.length; i++) {
          for (var j = i + 1; j < items.length; j++) {
            var u = items[i];
            var v = items[j];
            if (u.pinned && v.pinned) continue;
            var dx = v.x - u.x;
            var dy = v.y - u.y;
            var d = Math.hypot(dx, dy);
            var req = Math.max(defaultMinDist, u.r + v.r + pad);
            if (d < req) {
              var nx, ny;
              if (d < 0.001) {
                var seedAng = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
                nx = Math.cos(seedAng);
                ny = Math.sin(seedAng);
              } else {
                nx = dx / d;
                ny = dy / d;
              }
              var overlap = req - d;
              if (u.pinned) {
                v.x += nx * overlap;
                v.y += ny * overlap;
              } else if (v.pinned) {
                u.x -= nx * overlap;
                u.y -= ny * overlap;
              } else {
                u.x -= nx * overlap * 0.5;
                u.y -= ny * overlap * 0.5;
                v.x += nx * overlap * 0.5;
                v.y += ny * overlap * 0.5;
              }
            }
          }
        }
        for (i = 0; i < items.length; i++) {
          var it = items[i];
          if (!it.pinned) {
            it.x = clamp(it.x, it.minX, it.maxX);
            it.y = clamp(it.y, it.minY, it.maxY);
          }
        }
      }

      for (i = 0; i < items.length; i++) {
        var out = items[i];
        if (out.pinned) continue;
        if (out.useCur) {
          out.ref.curX = out.x;
          out.ref.curY = out.y;
        } else {
          out.ref.x = out.x;
          out.ref.y = out.y;
        }
      }
    },

    /**
     * Compiles anchor waypoints into a sampled path supporting:
     *  - Per-segment Quadratic Bézier bend (`wp.bend` perpendicular apex offset in px)
     *  - Auto-Smooth Catmull-Rom spline (`curveMode === 'smooth'`)
     *  - Linear straight legs (default, zero overhead)
     */
    buildScriptPath: function (startX, startY, rawWps, curveMode, loopMode) {
      var anchors = [{ x: startX, y: startY, speed: null, pause: 0, bend: 0 }];
      var list = Array.isArray(rawWps) ? rawWps : [];
      for (var i = 0; i < list.length; i++) {
        var w = list[i];
        if (w && typeof w.x === 'number' && typeof w.y === 'number') {
          anchors.push({
            x: w.x,
            y: w.y,
            speed: (typeof w.speed === 'number' && w.speed > 0) ? w.speed : null,
            pause: (typeof w.pause === 'number' && w.pause > 0) ? w.pause : 0,
            bend: (typeof w.bend === 'number' && isFinite(w.bend)) ? clamp(w.bend, -95, 95) : 0
          });
        }
      }
      if (anchors.length < 2) return anchors;

      var isSmooth = curveMode === 'smooth';
      var isLoop = loopMode === 'loop' && anchors.length >= 3;
      var out = [{ x: anchors[0].x, y: anchors[0].y, speed: null, pause: 0, isSub: false }];

      function appendSegment(aIdx, bIdx, isClosing) {
        var A = anchors[aIdx];
        var B = anchors[bIdx];
        var segLen = Math.hypot(B.x - A.x, B.y - A.y);
        var bend = isClosing ? 0 : (B.bend || 0);
        var useBezier = Math.abs(bend) >= 1 && segLen >= 6;
        var useSpline = !useBezier && isSmooth && anchors.length >= 3 && segLen >= 6;

        if (!useBezier && !useSpline) {
          if (!isClosing) {
            out.push({ x: B.x, y: B.y, speed: B.speed, pause: B.pause, isSub: false });
          }
          return;
        }

        var steps = clamp(Math.ceil(segLen / 16), 4, 14);
        var maxS = isClosing ? (steps - 1) : steps;

        if (useBezier) {
          var mx = (A.x + B.x) * 0.5;
          var my = (A.y + B.y) * 0.5;
          var nx = -(B.y - A.y) / segLen;
          var ny = (B.x - A.x) / segLen;
          // Control point at 2 * bend so curve apex at u=0.5 passes EXACTLY through (mx + nx*bend, my + ny*bend)!
          var cx = mx + nx * (bend * 2);
          var cy = my + ny * (bend * 2);
          for (var s = 1; s <= maxS; s++) {
            var u = s / steps;
            var inv = 1 - u;
            var px = clamp(inv * inv * A.x + 2 * inv * u * cx + u * u * B.x, COURT_LEFT + 6, COURT_RIGHT - 6);
            var py = clamp(inv * inv * A.y + 2 * inv * u * cy + u * u * B.y, BASELINE_Y + 8, COURT_BOTTOM - 10);
            out.push({
              x: px,
              y: py,
              speed: B.speed,
              pause: (!isClosing && s === steps) ? B.pause : 0,
              isSub: s < steps
            });
          }
        } else {
          // Catmull-Rom spline through P0, P1(A), P2(B), P3
          var n = anchors.length;
          var p0 = isLoop ? anchors[(aIdx - 1 + n) % n] : anchors[Math.max(0, aIdx - 1)];
          var p1 = A;
          var p2 = B;
          var p3 = isLoop ? anchors[(bIdx + 1) % n] : anchors[Math.min(n - 1, bIdx + 1)];
          for (var cs = 1; cs <= maxS; cs++) {
            var t = cs / steps;
            var t2 = t * t;
            var t3 = t2 * t;
            var sx = 0.5 * (
              (2 * p1.x) +
              (-p0.x + p2.x) * t +
              (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
              (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
            );
            var sy = 0.5 * (
              (2 * p1.y) +
              (-p0.y + p2.y) * t +
              (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
              (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
            );
            out.push({
              x: clamp(sx, COURT_LEFT + 6, COURT_RIGHT - 6),
              y: clamp(sy, BASELINE_Y + 8, COURT_BOTTOM - 10),
              speed: B.speed,
              pause: (!isClosing && cs === steps) ? B.pause : 0,
              isSub: cs < steps
            });
          }
        }
      }

      for (var seg = 0; seg < anchors.length - 1; seg++) {
        appendSegment(seg, seg + 1, false);
      }
      if (isLoop && isSmooth) {
        appendSegment(anchors.length - 1, 0, true);
      }
      return out;
    },

    /**
     * Attaches declarative scripted movement (waypoints / closeout / track / static)
     * plus activation triggers (immediate / delay / on_aim / on_release / on_dribble / on_drive / on_proximity)
     * to any court actor.
     */
    attachScript: function (actor, cfg) {
      if (!actor || !cfg) return actor;
      var motion = cfg.motion || 'static';
      var trigger = cfg.trigger || 'immediate';
      var triggerDelay = typeof cfg.triggerDelay === 'number' && cfg.triggerDelay >= 0 ? cfg.triggerDelay : 0;
      var triggerDist = typeof cfg.triggerDist === 'number' && cfg.triggerDist > 0 ? cfg.triggerDist : 95;
      var curveMode = cfg.curve === 'smooth' ? 'smooth' : 'linear';
      var loopMode = cfg.loop || (motion === 'closeout' ? 'once' : 'pingpong');
      var rawWps = Array.isArray(cfg.waypoints) ? cfg.waypoints : [];
      var wps = [];
      for (var i = 0; i < rawWps.length; i++) {
        var w = rawWps[i];
        if (w && typeof w.x === 'number' && typeof w.y === 'number') {
          wps.push({
            x: w.x,
            y: w.y,
            speed: (typeof w.speed === 'number' && w.speed > 0) ? w.speed : null,
            pause: (typeof w.pause === 'number' && w.pause > 0) ? w.pause : 0,
            bend: (typeof w.bend === 'number' && isFinite(w.bend)) ? clamp(w.bend, -95, 95) : 0
          });
        }
      }
      var startX = typeof actor.curX === 'number' && typeof actor.x !== 'number' ? actor.curX : actor.x;
      var startY = typeof actor.curY === 'number' && typeof actor.y !== 'number' ? actor.curY : actor.y;
      var startsReady = (trigger === 'immediate' && triggerDelay <= 0);
      var baseSpeed = typeof cfg.speed === 'number' && cfg.speed > 0 ? cfg.speed : (motion === 'closeout' ? 115 : 56);
      actor.maxSpeed = baseSpeed;
      if (typeof cfg.pursuitRadius === 'number' && cfg.pursuitRadius >= 0) {
        actor.pursuitRadius = cfg.pursuitRadius;
      }
      if (typeof cfg.onReceive === 'string' && cfg.onReceive) {
        actor.onReceive = cfg.onReceive;
        if (cfg.onReceive === 'alley_oop') actor.alley = true;
      }
      var postScript = (cfg.postScript === 'ai' || cfg.postScript === 'hold')
        ? cfg.postScript
        : 'hold';
      var interruptible = Boolean(cfg.interruptible);
      var compiledPath = this.buildScriptPath(startX, startY, wps, curveMode, loopMode);
      actor._script = {
        motion: motion,
        trigger: trigger,
        triggerDelay: triggerDelay,
        triggerDist: triggerDist,
        postScript: postScript,
        interruptible: interruptible,
        conditionMet: (trigger === 'immediate' || trigger === 'delay'),
        armedElapsed: 0,
        triggered: startsReady,
        speed: baseSpeed,
        curve: curveMode,
        loop: loopMode,
        startX: startX,
        startY: startY,
        waypoints: wps,
        path: compiledPath,
        idx: compiledPath.length > 1 ? 1 : 0,
        dir: 1,
        pauseTimer: 0,
        done: false,
        handedOff: false,
        expectedX: startX,
        expectedY: startY,
        blockedTime: 0,
        slipSide: 1
      };
      actor._justHandedOff = false;
      return actor;
    },

    /**
     * Advances a scripted actor along its waypoints or closeout target once its trigger fires.
     * Returns true if scripted motion (or waiting on trigger) owns the actor this frame;
     * returns false when:
     *   - motion is 'track'/'ai' and the trigger has fired, OR
     *   - the script finished (sc.done) and postScript === 'ai' (smooth velocity-preserving handoff!), OR
     *   - sc.interruptible is enabled and a live gameplay event interrupted the script.
     */
    stepScriptedActor: function (actor, dt, opts) {
      if (!actor || !actor._script) return false;
      var sc = actor._script;
      opts = opts || {};
      var useCur = Boolean(opts.useCurXY);
      var x = useCur ? actor.curX : actor.x;
      var y = useCur ? actor.curY : actor.y;
      var ev = opts.events || {};

      // Already handed off to live AI on an earlier frame
      if (sc.handedOff) {
        actor._justHandedOff = false;
        return false;
      }

      // Optional early interrupt into live AI (only when explicitly enabled via toggle!)
      if (sc.interruptible && sc.postScript === 'ai' && sc.motion !== 'static') {
        var shouldInterrupt = Boolean(ev.forceInterrupt);
        if (!shouldInterrupt && ev.driving && ev.player && typeof ev.player.x === 'number') {
          if (Math.hypot(ev.player.x - x, ev.player.y - y) <= 78) {
            shouldInterrupt = true;
          }
        }
        if (!shouldInterrupt && ev.released && ev.ballTarget && Math.hypot(ev.ballTarget.x - x, ev.ballTarget.y - y) <= 72) {
          shouldInterrupt = true;
        }
        if (shouldInterrupt) {
          sc.done = true;
          sc.handedOff = true;
          actor._justHandedOff = true;
          return false;
        }
      }

      // Evaluate activation trigger latch
      if (!sc.conditionMet) {
        if (sc.trigger === 'immediate' || sc.trigger === 'delay') {
          sc.conditionMet = true;
        } else if (sc.trigger === 'on_aim' && ev.aiming) {
          sc.conditionMet = true;
        } else if (sc.trigger === 'on_release' && ev.released) {
          sc.conditionMet = true;
        } else if (sc.trigger === 'on_dribble' && ev.dribbled) {
          sc.conditionMet = true;
        } else if (sc.trigger === 'on_drive' && ev.driving) {
          sc.conditionMet = true;
        } else if (sc.trigger === 'on_proximity' && ev.player && typeof ev.player.x === 'number') {
          if (Math.hypot(ev.player.x - x, ev.player.y - y) <= sc.triggerDist) {
            sc.conditionMet = true;
          }
        }
      }

      if (sc.conditionMet && !sc.triggered) {
        sc.armedElapsed += dt;
        if (sc.armedElapsed >= sc.triggerDelay) {
          sc.triggered = true;
        }
      }

      // Hold position cleanly until trigger + delay have fired
      if (!sc.triggered) {
        actor.vx = 0;
        actor.vy = 0;
        return true;
      }

      if (sc.motion === 'track' || sc.motion === 'ai') {
        sc.handedOff = true;
        actor._justHandedOff = true;
        return false;
      }

      var minX = typeof opts.minX === 'number' ? opts.minX : (COURT_LEFT + 12);
      var maxX = typeof opts.maxX === 'number' ? opts.maxX : (COURT_RIGHT - 12);
      var minY = typeof opts.minY === 'number' ? opts.minY : (BASELINE_Y + 14);
      var maxY = typeof opts.maxY === 'number' ? opts.maxY : (COURT_BOTTOM - 16);

      // Closeout mode: sprint directly to contest spot ~28px between player (TU) and hoop!
      if (sc.motion === 'closeout') {
        var pl = ev.player;
        if (!pl || typeof pl.x !== 'number') {
          actor.vx = 0;
          actor.vy = 0;
          return true;
        }
        var toHx = HOOP_X - pl.x;
        var toHy = HOOP_Y - pl.y;
        var toHLen = Math.max(1, Math.hypot(toHx, toHy));
        var closeGap = Math.min(28, toHLen * 0.45);
        var tx = clamp(pl.x + (toHx / toHLen) * closeGap, minX, maxX);
        var ty = clamp(pl.y + (toHy / toHLen) * closeGap, minY, maxY);
        var cdx = tx - x;
        var cdy = ty - y;
        var cdist = Math.hypot(cdx, cdy);
        var cspd = sc.speed || 115;
        if (cdist <= 3.0) {
          sc.done = true;
          if (sc.postScript === 'ai') {
            sc.handedOff = true;
            actor._justHandedOff = true;
            return false;
          }
          actor.vx = 0;
          actor.vy = 0;
        } else {
          var cstep = Math.min(cdist, cspd * dt);
          x = clamp(x + (cdx / cdist) * cstep, minX, maxX);
          y = clamp(y + (cdy / cdist) * cstep, minY, maxY);
          actor.vx = (cdx / cdist) * cspd;
          actor.vy = (cdy / cdist) * cspd;
        }
        if (useCur) {
          actor.curX = x;
          actor.curY = y;
        } else {
          actor.x = x;
          actor.y = y;
        }
        return true;
      }

      if (sc.motion === 'static' || sc.path.length < 2) {
        actor.vx = 0;
        actor.vy = 0;
        return true;
      }

      if (sc.done) {
        if (sc.postScript === 'ai') {
          sc.handedOff = true;
          actor._justHandedOff = true;
          return false;
        }
        actor.vx = 0;
        actor.vy = 0;
        return true;
      }

      // Hold cleanly during a waypoint pause
      if (sc.pauseTimer > 0) {
        sc.pauseTimer = Math.max(0, sc.pauseTimer - dt);
        actor.vx = 0;
        actor.vy = 0;
        return true;
      }

      var tgt = sc.path[sc.idx];
      if (!tgt) {
        actor.vx = 0;
        actor.vy = 0;
        return true;
      }

      // Segment speed: use target waypoint's custom speed (or previous leg's speed when returning in pingpong)
      var legOwner = (sc.dir < 0 && sc.idx + 1 < sc.path.length) ? sc.path[sc.idx + 1] : tgt;
      var spd = (legOwner && typeof legOwner.speed === 'number' && legOwner.speed > 0)
        ? legOwner.speed
        : (sc.speed || 56);

      var dx = tgt.x - x;
      var dy = tgt.y - y;
      var distLeft = Math.hypot(dx, dy);
      var step = spd * dt;

      // Detect external body push / off-ball screen from resolvePlayerSpacing since last frame
      var pushDx = (typeof sc.expectedX === 'number') ? (x - sc.expectedX) : 0;
      var pushDy = (typeof sc.expectedY === 'number') ? (y - sc.expectedY) : 0;
      var pushMag = Math.hypot(pushDx, pushDy);
      var ux0 = distLeft > 0.001 ? (dx / distLeft) : 0;
      var uy0 = distLeft > 0.001 ? (dy / distLeft) : 0;
      var pushAlong = pushDx * ux0 + pushDy * uy0;

      if (pushMag > 0.35 && pushAlong < -0.15) {
        sc.blockedTime = (sc.blockedTime || 0) + dt;
        var pushPerp = pushDx * (-uy0) + pushDy * ux0;
        if (Math.abs(pushPerp) > 0.25) {
          sc.slipSide = pushPerp >= 0 ? 1 : -1;
        } else {
          // Head-on screen: pick slip side toward the NEXT waypoint if available!
          var peekIdx = sc.idx + sc.dir;
          if (sc.loop === 'loop') peekIdx = (sc.idx + 1) % sc.path.length;
          var peekWp = (peekIdx >= 0 && peekIdx < sc.path.length) ? sc.path[peekIdx] : null;
          if (peekWp) {
            var toNextPerp = (peekWp.x - tgt.x) * (-uy0) + (peekWp.y - tgt.y) * ux0;
            if (Math.abs(toNextPerp) > 1) sc.slipSide = toNextPerp >= 0 ? 1 : -1;
          }
        }
      } else {
        sc.blockedTime = Math.max(0, (sc.blockedTime || 0) - dt * 2.5);
      }

      function advanceWaypoint(snapToTarget) {
        if (snapToTarget) {
          x = tgt.x;
          y = tgt.y;
        }
        sc.blockedTime = 0;
        var pauseHere = (typeof tgt.pause === 'number' && tgt.pause > 0) ? tgt.pause : 0;
        if (sc.loop === 'once') {
          if (sc.idx < sc.path.length - 1) {
            sc.idx += 1;
          } else {
            sc.done = true;
            if (sc.postScript !== 'ai') {
              actor.vx = 0;
              actor.vy = 0;
            }
          }
        } else if (sc.loop === 'loop') {
          sc.idx = (sc.idx + 1) % sc.path.length;
        } else {
          // pingpong
          if (sc.idx + sc.dir >= sc.path.length || sc.idx + sc.dir < 0) {
            sc.dir = -sc.dir;
          }
          sc.idx = clamp(sc.idx + sc.dir, 0, sc.path.length - 1);
        }
        if (pauseHere > 0 && !sc.done) {
          sc.pauseTimer = pauseHere;
          actor.vx = 0;
          actor.vy = 0;
        } else {
          var nextTgt = sc.path[sc.idx];
          if (!sc.done && nextTgt) {
            var nextOwner = (sc.dir < 0 && sc.idx + 1 < sc.path.length) ? sc.path[sc.idx + 1] : nextTgt;
            var nextSpd = (nextOwner && typeof nextOwner.speed === 'number' && nextOwner.speed > 0)
              ? nextOwner.speed
              : (sc.speed || 56);
            var ndx = nextTgt.x - x;
            var ndy = nextTgt.y - y;
            var nd = Math.max(1, Math.hypot(ndx, ndy));
            actor.vx = (ndx / nd) * nextSpd;
            actor.vy = (ndy / nd) * nextSpd;
          }
        }
      }

      // Check if player was pushed past an intermediate waypoint toward the next one (no backtracking!)
      var hasNextWp = (sc.loop !== 'once') || (sc.idx < sc.path.length - 1);
      var pushedPastWp = false;
      if (hasNextWp && distLeft <= 36 && pushMag > 0.35) {
        var nextPeekIdx = sc.loop === 'loop' ? ((sc.idx + 1) % sc.path.length) : (sc.idx + sc.dir);
        if (nextPeekIdx < 0 || nextPeekIdx >= sc.path.length) nextPeekIdx = sc.idx - sc.dir;
        var nextPeek = sc.path[nextPeekIdx];
        if (nextPeek && ((x - tgt.x) * (nextPeek.x - tgt.x) + (y - tgt.y) * (nextPeek.y - tgt.y)) > 0) {
          pushedPastWp = true;
        }
      }

      if (distLeft <= Math.max(1.5, step)) {
        // Normal clean arrival
        advanceWaypoint(true);
      } else if (hasNextWp && ((distLeft <= 32 && sc.blockedTime >= 0.12) || pushedPastWp)) {
        // Screened/pushed near an intermediate waypoint -> keep physical post-screen position and continue straight to next waypoint!
        advanceWaypoint(false);
      } else if (!hasNextWp && distLeft <= 28 && sc.blockedTime >= 0.28) {
        // Screened right on the final destination of a 'once' route -> settle cleanly instead of vibrating forever
        sc.done = true;
        sc.blockedTime = 0;
        if (sc.postScript !== 'ai') {
          actor.vx = 0;
          actor.vy = 0;
        }
      } else {
        var moveX = ux0;
        var moveY = uy0;
        // Mid-segment off-ball screen: smoothly slip around the screener's hip instead of stalling head-on!
        if (sc.blockedTime > 0.04) {
          var side = sc.slipSide || 1;
          var slipBlend = clamp(0.45 + sc.blockedTime * 1.4, 0.45, 0.80);
          var fwdBlend = 1 - slipBlend * 0.65;
          var bx = ux0 * fwdBlend + (-uy0) * side * slipBlend;
          var by = uy0 * fwdBlend + (ux0) * side * slipBlend;
          var bLen = Math.max(0.001, Math.hypot(bx, by));
          moveX = bx / bLen;
          moveY = by / bLen;
        }
        x += moveX * step;
        y += moveY * step;
        actor.vx = moveX * spd;
        actor.vy = moveY * spd;
      }

      x = clamp(x, minX, maxX);
      y = clamp(y, minY, maxY);
      sc.expectedX = x;
      sc.expectedY = y;

      if (useCur) {
        actor.curX = x;
        actor.curY = y;
      } else {
        actor.x = x;
        actor.y = y;
      }
      if (sc.done && sc.postScript === 'ai') {
        sc.handedOff = true;
        actor._justHandedOff = true;
        return false;
      }
      return true;
    },

    setupCanvas: function (canvas) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return ctx;
    },

    getCanvasPos: function (canvas, e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * W,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * H
      };
    },

    drawHalfCourt: function (ctx, courtTheme) {
      var classicTheme = {
        apronOuter: '#182433',
        apronInner: '#1E334A',
        paintFill: 'rgba(30, 50, 74, 0.88)',
        centerFill: 'rgba(30, 50, 74, 0.26)',
        centerRing: '#FAF7F0',
        watermark: ''
      };
      var t = courtTheme || {};
      var apronOuter = t.apronOuter || classicTheme.apronOuter;
      var apronInner = t.apronInner || classicTheme.apronInner;
      var paintFill = t.paintFill || classicTheme.paintFill;
      var centerFill = t.centerFill || classicTheme.centerFill;
      var centerRing = t.centerRing || classicTheme.centerRing;
      var watermark = t.watermark || '';

      // Arena dark apron behind baseline & extended portrait lower court
      ctx.fillStyle = apronOuter;
      ctx.fillRect(0, 0, W, H);

      // Court apron border around hardwood
      ctx.fillStyle = apronInner;
      ctx.fillRect(4, BASELINE_Y - 8, W - 8, COURT_BOTTOM - BASELINE_Y + 12);

      // Hardwood floor inside boundary (continuous to COURT_BOTTOM)
      ctx.fillStyle = '#D99B58';
      ctx.fillRect(COURT_LEFT, BASELINE_Y, COURT_RIGHT - COURT_LEFT, COURT_BOTTOM - BASELINE_Y);

      // Crisp horizontal wooden planks
      ctx.fillStyle = 'rgba(168, 102, 38, 0.2)';
      for (var y = BASELINE_Y; y < COURT_BOTTOM; y += 14) {
        ctx.fillRect(COURT_LEFT, y, COURT_RIGHT - COURT_LEFT, 6);
      }
      ctx.strokeStyle = 'rgba(116, 68, 22, 0.16)';
      ctx.lineWidth = 1;
      for (var y2 = BASELINE_Y; y2 < COURT_BOTTOM; y2 += 14) {
        ctx.beginPath();
        ctx.moveTo(COURT_LEFT, y2);
        ctx.lineTo(COURT_RIGHT, y2);
        ctx.stroke();
      }

      // Painted Key / Lane (FIBA 4.9m x 5.8m)
      var keyW = 100;
      var keyH = 118;
      var keyLeft = HOOP_X - keyW / 2;
      var ftY = BASELINE_Y + keyH; // 162

      ctx.fillStyle = paintFill;
      ctx.fillRect(keyLeft, BASELINE_Y, keyW, keyH);

      // Soft center-circle tint at the portrait half-court line
      ctx.fillStyle = centerFill;
      ctx.beginPath();
      ctx.arc(HOOP_X, HALFCOURT_Y, 36, 0, Math.PI * 2);
      ctx.fill();

      // Court markings
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = 2.2;

      // Outer court lines extend from baseline down to COURT_BOTTOM
      ctx.strokeRect(COURT_LEFT, BASELINE_Y, COURT_RIGHT - COURT_LEFT, COURT_BOTTOM - BASELINE_Y);

      // Half-court line cleanly across y = HALFCOURT_Y
      ctx.beginPath();
      ctx.moveTo(COURT_LEFT, HALFCOURT_Y);
      ctx.lineTo(COURT_RIGHT, HALFCOURT_Y);
      ctx.stroke();

      // Paint rectangle + lane rebound hash marks
      ctx.strokeRect(keyLeft, BASELINE_Y, keyW, keyH);
      var hashes = [BASELINE_Y + 34, BASELINE_Y + 52, BASELINE_Y + 72, BASELINE_Y + 92];
      hashes.forEach(function (hy) {
        ctx.beginPath();
        ctx.moveTo(keyLeft - 5, hy);
        ctx.lineTo(keyLeft, hy);
        ctx.moveTo(keyLeft + keyW, hy);
        ctx.lineTo(keyLeft + keyW + 5, hy);
        ctx.stroke();
      });

      // Free-throw circle (solid bottom, dashed inside paint)
      ctx.beginPath();
      ctx.arc(HOOP_X, ftY, 36, 0, Math.PI, false);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(HOOP_X, ftY, 36, Math.PI, Math.PI * 2, false);
      ctx.stroke();
      ctx.restore();

      // Restricted area semicircle around hoop floor projection
      ctx.beginPath();
      ctx.arc(HOOP_X, HOOP_Y, 24, 0.08 * Math.PI, 0.92 * Math.PI, false);
      ctx.stroke();

      // 3-Point Line (exact tangent join between corner lines & circular arc!)
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(THREE_CORNER_X, BASELINE_Y);
      ctx.lineTo(THREE_CORNER_X, THREE_JOIN_Y);
      ctx.arc(HOOP_X, HOOP_Y, THREE_R, Math.PI - THREE_JOIN_ANGLE, THREE_JOIN_ANGLE, true);
      ctx.lineTo(W - THREE_CORNER_X, BASELINE_Y);
      ctx.stroke();

      // Full center circle ring at half-court
      ctx.strokeStyle = centerRing;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(HOOP_X, HALFCOURT_Y, 36, 0, Math.PI * 2, false);
      ctx.stroke();

      // Subtle centered watermark inside the center circle
      if (watermark) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(HOOP_X, HALFCOURT_Y, 32, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var fontFamily = '"Barlow Condensed", "Impact", sans-serif';
        var fontSize = 12;
        ctx.font = '900 ' + fontSize + 'px ' + fontFamily;
        if (ctx.measureText) {
          var tw = ctx.measureText(String(watermark)).width;
          if (tw > 56) {
            fontSize = Math.max(6.5, fontSize * (56 / tw));
            ctx.font = '900 ' + fontSize.toFixed(1) + 'px ' + fontFamily;
          }
        }
        ctx.fillText(String(watermark), HOOP_X, HALFCOURT_Y + 0.5);
        ctx.restore();
      }

      // Subtle floor shadow directly under the hoop & backboard
      ctx.fillStyle = 'rgba(10, 16, 26, 0.25)';
      ctx.beginPath();
      ctx.ellipse(HOOP_X, HOOP_Y + 2, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(HOOP_X - BACKBOARD_HALF_W, BACKBOARD_Y - 1, BACKBOARD_HALF_W * 2, 3);
    },

    drawBackboard: function (ctx, flashAmount) {
      var bbTopY = projectY(BACKBOARD_Y, BACKBOARD_Z_MAX);
      var bbBotY = projectY(BACKBOARD_Y, BACKBOARD_Z_MIN);
      var bbH = bbBotY - bbTopY;
      var bbLeft = HOOP_X - BACKBOARD_HALF_W;
      var bbW = BACKBOARD_HALF_W * 2;

      // Support stanchion anchored behind baseline rising to backboard
      var baseY = BASELINE_Y - 12;
      ctx.fillStyle = '#2B3A4D';
      ctx.strokeStyle = '#0F1722';
      ctx.lineWidth = 1.8;
      ctx.fillRect(HOOP_X - 7, baseY - 6, 14, 12);
      ctx.strokeRect(HOOP_X - 7, baseY - 6, 14, 12);

      // Angled boom arm from stanchion to back of glass
      ctx.strokeStyle = '#3B4D63';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(HOOP_X, baseY - 2);
      ctx.lineTo(HOOP_X, bbTopY + bbH * 0.45);
      ctx.stroke();

      // Frosted glass backboard panel
      var flash = clamp(flashAmount || 0, 0, 1);
      ctx.fillStyle = flash > 0.05
        ? 'rgba(255, 243, 180, ' + (0.45 + flash * 0.45).toFixed(2) + ')'
        : 'rgba(225, 240, 255, 0.42)';
      ctx.fillRect(bbLeft, bbTopY, bbW, bbH);

      // Diagonal glass specular sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(bbLeft + 6, bbTopY + bbH);
      ctx.lineTo(bbLeft + 18, bbTopY);
      ctx.lineTo(bbLeft + 26, bbTopY);
      ctx.lineTo(bbLeft + 14, bbTopY + bbH);
      ctx.closePath();
      ctx.fill();

      // Outer white/steel frame
      ctx.strokeStyle = '#0F1722';
      ctx.lineWidth = 4;
      ctx.strokeRect(bbLeft, bbTopY, bbW, bbH);
      ctx.strokeStyle = flash > 0.1 ? '#F6AE2D' : '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(bbLeft, bbTopY, bbW, bbH);

      // Iconic shooter's target square (for bank shots!)
      var sqW = 22;
      var sqH = 11;
      var sqX = HOOP_X - sqW / 2;
      var sqY = bbBotY - sqH - 2;
      ctx.strokeStyle = flash > 0.1 ? '#F6AE2D' : '#F26419';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(sqX, sqY, sqW, sqH);

      // Orange mounting bracket connecting backboard to rim
      var rimScreenY = projectY(HOOP_Y, RIM_Z);
      ctx.fillStyle = '#C84B0B';
      ctx.fillRect(HOOP_X - 3.5, bbBotY - 2, 7, Math.max(4, rimScreenY - RIM_RADIUS * 0.65 - bbBotY + 4));
    },

    drawHoopAndNet: function (ctx, netRipple, frontOnly) {
      var rimScreenY = projectY(HOOP_Y, RIM_Z);
      var rx = RIM_RADIUS;
      var ry = RIM_RADIUS * 0.66; // perspective foreshortened oval!
      var sway = Math.sin((netRipple || 0) * 18) * (netRipple || 0) * 6;

      if (!frontOnly) {
        // Back half of the orange rim (drawn behind ball when ball drops in)
        ctx.strokeStyle = '#0F1722';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.ellipse(HOOP_X, rimScreenY, rx, ry, 0, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#D9531E';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(HOOP_X, rimScreenY, rx, ry, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        return;
      }

      // White basketball net mesh hanging from projected rim
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.3;
      var netH = 15 + (netRipple || 0) * 4;
      for (var i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(HOOP_X + i * 4.2, rimScreenY + ry * 0.4);
        ctx.lineTo(HOOP_X + i * 2.4 + sway, rimScreenY + netH);
        ctx.stroke();
      }
      // Crisscross net rings
      ctx.beginPath();
      ctx.moveTo(HOOP_X - 8, rimScreenY + 6);
      ctx.lineTo(HOOP_X + 8 + sway * 0.5, rimScreenY + 6);
      ctx.moveTo(HOOP_X - 6.5 + sway * 0.4, rimScreenY + 11);
      ctx.lineTo(HOOP_X + 6.5 + sway * 0.8, rimScreenY + 11);
      ctx.stroke();

      // Front half of the orange rim (drawn in front of ball dropping through net)
      ctx.strokeStyle = '#0F1722';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.ellipse(HOOP_X, rimScreenY, rx, ry, 0, 0, Math.PI);
      ctx.stroke();

      ctx.strokeStyle = '#F26419';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(HOOP_X, rimScreenY, rx, ry, 0, 0, Math.PI);
      ctx.stroke();
    },

    drawPlayerSprite: function (ctx, x, y, color, label, radius, highlightRing, facingAngle, jumpZ) {
      var r = radius || 11;
      var elevY = projectY(y, jumpZ || 0);

      // Floor shadow stays on ground y
      ctx.fillStyle = 'rgba(10, 15, 25, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.6, r * 0.95, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      if (highlightRing) {
        ctx.strokeStyle = highlightRing;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, elevY, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = color;
      ctx.strokeStyle = '#0F1722';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, elevY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (typeof facingAngle === 'number') {
        ctx.fillStyle = '#F6AE2D';
        ctx.beginPath();
        ctx.arc(x + Math.cos(facingAngle) * (r - 2), elevY + Math.sin(facingAngle) * (r - 2), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (label) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, elevY + 0.5);
      }
    },

    drawBasketball: function (ctx, x, y, z, spinAngle) {
      var heightScale = 1 + clamp(z, 0, 130) / 105;
      var r = 6.2 * heightScale;

      var shadowAlpha = clamp(0.42 - z / 300, 0.1, 0.42);
      var shadowR = clamp(6.4 - z / 42, 3.0, 6.6);
      ctx.fillStyle = 'rgba(0,0,0,' + shadowAlpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(x, y + 3, shadowR * 1.15, shadowR * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      var sy = projectY(y, z);
      ctx.save();
      ctx.translate(x, sy);
      ctx.rotate(spinAngle || 0);

      ctx.fillStyle = '#F26419';
      ctx.strokeStyle = '#0F1722';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(15,23,34,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r + 1, 0);
      ctx.lineTo(r - 1, 0);
      ctx.moveTo(0, -r + 1);
      ctx.lineTo(0, r - 1);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.3, r * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    // Depth-sorted basket + ball rendering so bank shots & swishes look physically real!
    drawBasketAndBall: function (ctx, ball, netRipple, backboardFlash) {
      var ballBehindBoard = ball && ball.y < BACKBOARD_Y;
      if (ballBehindBoard) {
        this.drawBasketball(ctx, ball.x, ball.y, ball.z, ball.spin);
        this.drawBackboard(ctx, backboardFlash);
        this.drawHoopAndNet(ctx, netRipple, false);
        this.drawHoopAndNet(ctx, netRipple, true);
      } else {
        this.drawBackboard(ctx, backboardFlash);
        this.drawHoopAndNet(ctx, netRipple, false);
        if (ball) {
          var ballAboveOrFront = ball.z > RIM_Z + 4 || ball.y > HOOP_Y + 6;
          if (ballAboveOrFront) {
            this.drawHoopAndNet(ctx, netRipple, true);
            this.drawBasketball(ctx, ball.x, ball.y, ball.z, ball.spin);
          } else {
            // Ball dropping THROUGH the hoop cylinder -> draw net & front rim over ball!
            this.drawBasketball(ctx, ball.x, ball.y, ball.z, ball.spin);
            this.drawHoopAndNet(ctx, netRipple, true);
          }
        } else {
          this.drawHoopAndNet(ctx, netRipple, true);
        }
      }
    },

    drawBallTrail: function (ctx, trail, opts) {
      if (!ctx || !trail || trail.length < 2) return;
      var o = opts || {};
      var hot = !!o.hotHand;
      var maxRadius = o.maxRadius || (hot ? 9.5 : 6.2);
      var baseColor = o.color || (hot ? '#F97316' : '#F26419');
      ctx.save();
      ctx.globalCompositeOperation = hot ? 'lighter' : 'source-over';
      for (var i = 0; i < trail.length; i++) {
        var pt = trail[i];
        if (!pt) continue;
        var t = (i + 1) / trail.length;
        var py = typeof pt.z === 'number' ? projectY(pt.y, pt.z) : pt.y;
        var r = Math.max(0.5, maxRadius * Math.pow(t, 1.35));
        if (hot) {
          var glowR = r * 1.85;
          var grad = ctx.createRadialGradient(pt.x, py, 0, pt.x, py, glowR);
          grad.addColorStop(0, 'rgba(250, 204, 21, ' + (0.58 * t).toFixed(3) + ')');
          grad.addColorStop(0.45, 'rgba(249, 115, 22, ' + (0.42 * t).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, py, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = i % 2 === 0 ? '#F97316' : '#FACC15';
          ctx.globalAlpha = 0.22 + 0.58 * t;
          ctx.beginPath();
          ctx.arc(pt.x, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 0.1 + 0.38 * t;
          ctx.fillStyle = baseColor;
          ctx.beginPath();
          ctx.arc(pt.x, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },

    spawnFlameParticles: function (particles, x, y, count) {
      if (!particles) return;
      var room = 160 - particles.length;
      if (room <= 0) return;
      var n = Math.min(count || 8, room);
      for (var i = 0; i < n; i++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 36,
          vy: -(28 + Math.random() * 64),
          size: 1.8 + Math.random() * 2.6,
          life: 1,
          color: i % 2 === 0 ? '#F97316' : '#FACC15'
        });
      }
    },

    spawnBurst: function (particles, x, y, color, count) {
      for (var i = 0; i < (count || 18); i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = 30 + Math.random() * 110;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3 + Math.random() * 3,
          life: 1,
          color: i % 2 === 0 ? color : '#FFFFFF'
        });
      }
    },

    updateParticles: function (particles, dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * 1.45;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },

    drawParticles: function (ctx, particles) {
      particles.forEach(function (pt) {
        ctx.globalAlpha = clamp(pt.life, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      });
      ctx.globalAlpha = 1;
    },

    drawBanner: function (ctx, text, color) {
      if (!text) return;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 34, 0.88)';
      ctx.strokeStyle = color || '#F6AE2D';
      ctx.lineWidth = 2.5;
      var bw = Math.min(W - 24, Math.max(150, text.length * 10 + 28));
      var bx = (W - bw) / 2;
      var by = H * 0.48 - 20;
      ctx.fillRect(bx, by, bw, 38);
      ctx.strokeRect(bx, by, bw, 38);

      ctx.fillStyle = color || '#FACC15';
      ctx.font = '900 20px "Barlow Condensed", "Impact", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, by + 20);
      ctx.restore();
    },

    bindMiniBallWidget: function (container, spinX, spinY, onChange) {
      var el = container.querySelector('#nss-spin-ball');
      var dot = container.querySelector('#nss-spin-dot');
      var labelEl = container.querySelector('#nss-spin-label');
      if (!el || !dot) return;

      function updateVisual(sx, sy) {
        dot.style.left = (50 + sx * 36) + '%';
        dot.style.top = (50 + sy * 36) + '%';
        if (labelEl) {
          var arcTxt = sy > 0.25 ? 'Arco Alto' : (sy < -0.25 ? 'Tenso/Tabela' : 'Normal');
          var curveTxt = sx < -0.25 ? ' · Curva Dir.' : (sx > 0.25 ? ' · Curva Esq.' : '');
          labelEl.textContent = arcTxt + curveTxt;
        }
      }

      updateVisual(spinX, spinY);

      function handlePick(e) {
        var r = el.getBoundingClientRect();
        var nx = clamp(((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2.2, -1, 1);
        var ny = clamp(((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2.2, -1, 1);
        var mag = Math.hypot(nx, ny);
        if (mag > 1) { nx /= mag; ny /= mag; }
        updateVisual(nx, ny);
        onChange(nx, ny);
      }

      var dragging = false;
      el.addEventListener('pointerdown', function (e) {
        dragging = true;
        el.setPointerCapture && el.setPointerCapture(e.pointerId);
        handlePick(e);
      });
      el.addEventListener('pointermove', function (e) {
        if (dragging) handlePick(e);
      });
      el.addEventListener('pointerup', function () { dragging = false; });
      el.addEventListener('pointercancel', function () { dragging = false; });
    }
  };
})(window.NSB);
