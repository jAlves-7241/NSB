(function (NSB) {
  'use strict';

  // Exact FIBA-proportioned Half-Court (340 x 312 logical px)
  // Top 44px gives headroom for the 2.5D elevated glass backboard & high-arc shots
  var W = 340;
  var H = 312;
  var COURT_LEFT = 12;
  var COURT_RIGHT = 328;
  var BASELINE_Y = 44;
  var HALFCOURT_Y = 304;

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

  function projectY(y, z) {
    return y - (z || 0) * Z_SCALE;
  }

  NSB.match.renderer = {
    W: W,
    H: H,
    COURT_LEFT: COURT_LEFT,
    COURT_RIGHT: COURT_RIGHT,
    BASELINE_Y: BASELINE_Y,
    HALFCOURT_Y: HALFCOURT_Y,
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
    projectY: projectY,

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
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H
      };
    },

    drawHalfCourt: function (ctx) {
      // Arena dark apron behind baseline
      ctx.fillStyle = '#182433';
      ctx.fillRect(0, 0, W, H);

      // Court apron border around hardwood
      ctx.fillStyle = '#1E334A';
      ctx.fillRect(4, BASELINE_Y - 8, W - 8, H - BASELINE_Y + 4);

      // Hardwood floor inside boundary
      ctx.fillStyle = '#D99B58';
      ctx.fillRect(COURT_LEFT, BASELINE_Y, COURT_RIGHT - COURT_LEFT, HALFCOURT_Y - BASELINE_Y);

      // Crisp horizontal wooden planks
      ctx.fillStyle = 'rgba(168, 102, 38, 0.2)';
      for (var y = BASELINE_Y; y < HALFCOURT_Y; y += 14) {
        ctx.fillRect(COURT_LEFT, y, COURT_RIGHT - COURT_LEFT, 6);
      }
      ctx.strokeStyle = 'rgba(116, 68, 22, 0.16)';
      ctx.lineWidth = 1;
      for (var y2 = BASELINE_Y; y2 < HALFCOURT_Y; y2 += 14) {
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

      ctx.fillStyle = 'rgba(30, 50, 74, 0.88)';
      ctx.fillRect(keyLeft, BASELINE_Y, keyW, keyH);

      // Court markings
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = 2.2;

      // Outer court lines
      ctx.strokeRect(COURT_LEFT, BASELINE_Y, COURT_RIGHT - COURT_LEFT, HALFCOURT_Y - BASELINE_Y);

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

      // Half-court center circle (top half)
      ctx.beginPath();
      ctx.arc(HOOP_X, HALFCOURT_Y, 36, Math.PI, Math.PI * 2, false);
      ctx.stroke();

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
        var nx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2.2, -1, 1);
        var ny = clamp(((e.clientY - r.top) / r.height - 0.5) * 2.2, -1, 1);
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
