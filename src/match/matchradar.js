(function (NSB) {
  'use strict';

  var ballX = 0.5;
  var ballY = 0.5;

  // Authentic FIBA full-court proportion (28m x 15m = 1.867 : 1)
  var W = 336;
  var H = 180;
  var PAD_X = 14;
  var PAD_Y = 8;
  var C_LEFT = PAD_X;           // 14
  var C_RIGHT = W - PAD_X;      // 322 (court width 308px = 28m -> 11.0 px/m)
  var C_TOP = PAD_Y;            // 8
  var C_BOTTOM = H - PAD_Y;     // 172 (court height 164px = 15m -> 10.93 px/m)
  var C_W = C_RIGHT - C_LEFT;   // 308
  var C_H = C_BOTTOM - C_TOP;   // 164
  var MID_X = W / 2;            // 168
  var MID_Y = H / 2;            // 90

  // FIBA markings scaled to 11 px/m
  var KEY_W = 64;               // 5.8m
  var KEY_H = 54;               // 4.9m
  var KEY_TOP = MID_Y - KEY_H / 2; // 63
  var CIRCLE_R = 20;            // 1.8m
  var BB_OFFSET = 13;           // 1.2m from baseline
  var RIM_OFFSET = 17;          // 1.575m from baseline
  var THREE_R = 74;             // 6.75m
  var CORNER_OFFSET = 10;       // 0.90m from sideline
  var THREE_DY = MID_Y - (C_TOP + CORNER_OFFSET); // 72
  var THREE_JOIN_ANGLE = Math.asin(THREE_DY / THREE_R);
  var THREE_JOIN_DX = THREE_R * Math.cos(THREE_JOIN_ANGLE);

  /**
   * High-Contrast Broadcast Dark Arena 2D Full-Court Radar (FIBA 28:15 proportion).
   */
  NSB.match.radar = {
    W: W,
    H: H,

    reset: function () {
      ballX = 0.5;
      ballY = 0.5;
    },

    draw: function (canvas, session, ts) {
      if (!canvas || !session) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var targetW = Math.round(W * dpr);
      var targetH = Math.round(H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var tgtX = (typeof session.ballTargetX === 'number' && isFinite(session.ballTargetX)) ? session.ballTargetX : ballX;
      ballX += (tgtX - ballX) * 0.14;
      var targetY = 0.5 + Math.sin(ts * 0.0042) * 0.30;
      ballY += (targetY - ballY) * 0.14;

      // Broadcast High-Contrast Dark Arena Apron
      ctx.fillStyle = '#11141C';
      ctx.fillRect(0, 0, W, H);

      // Court surface inside boundary
      ctx.fillStyle = '#191E2A';
      ctx.fillRect(C_LEFT, C_TOP, C_W, C_H);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      for (var x = C_LEFT; x < C_RIGHT; x += 22) {
        ctx.fillRect(x, C_TOP, 11, C_H);
      }

      // Painted Keys (Home & Away subtle glow)
      var homeCol = session.homeTeam.primary || '#F2541B';
      var awayCol = session.awayTeam.primary || '#1E5EFF';
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = homeCol;
      ctx.fillRect(C_LEFT, KEY_TOP, KEY_W, KEY_H);
      ctx.fillStyle = awayCol;
      ctx.fillRect(C_RIGHT - KEY_W, KEY_TOP, KEY_W, KEY_H);
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = homeCol;
      ctx.beginPath();
      ctx.arc(MID_X, MID_Y, CIRCLE_R, Math.PI / 2, Math.PI * 1.5);
      ctx.fill();
      ctx.fillStyle = awayCol;
      ctx.beginPath();
      ctx.arc(MID_X, MID_Y, CIRCLE_R, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      var leftRimX = C_LEFT + RIM_OFFSET;
      var rightRimX = C_RIGHT - RIM_OFFSET;

      // Crisp Broadcast White Lines
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(C_LEFT, C_TOP, C_W, C_H);

      // Half-court line & center circle
      ctx.beginPath();
      ctx.moveTo(MID_X, C_TOP);
      ctx.lineTo(MID_X, C_BOTTOM);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(MID_X, MID_Y, CIRCLE_R, 0, Math.PI * 2);
      ctx.stroke();

      // Painted Keys + lane rebound ticks
      ctx.strokeRect(C_LEFT, KEY_TOP, KEY_W, KEY_H);
      ctx.strokeRect(C_RIGHT - KEY_W, KEY_TOP, KEY_W, KEY_H);

      ctx.lineWidth = 1.2;
      var tickOffsets = [19, 31, 42, 53];
      tickOffsets.forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(C_LEFT + off, KEY_TOP - 3.5);
        ctx.lineTo(C_LEFT + off, KEY_TOP);
        ctx.moveTo(C_LEFT + off, KEY_TOP + KEY_H);
        ctx.lineTo(C_LEFT + off, KEY_TOP + KEY_H + 3.5);
        ctx.moveTo(C_RIGHT - off, KEY_TOP - 3.5);
        ctx.lineTo(C_RIGHT - off, KEY_TOP);
        ctx.moveTo(C_RIGHT - off, KEY_TOP + KEY_H);
        ctx.lineTo(C_RIGHT - off, KEY_TOP + KEY_H + 3.5);
        ctx.stroke();
      });

      // Free-throw circles (solid outside key, dashed inside key)
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(C_LEFT + KEY_W, MID_Y, CIRCLE_R, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(C_RIGHT - KEY_W, MID_Y, CIRCLE_R, Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(C_LEFT + KEY_W, MID_Y, CIRCLE_R, Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(C_RIGHT - KEY_W, MID_Y, CIRCLE_R, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.restore();

      // Restricted area semicircles
      ctx.beginPath();
      ctx.arc(leftRimX, MID_Y, 14, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightRimX, MID_Y, 14, Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();

      // 3PT Arcs (exact tangent join with corner lines!)
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(C_LEFT, C_TOP + CORNER_OFFSET);
      ctx.lineTo(leftRimX + THREE_JOIN_DX, C_TOP + CORNER_OFFSET);
      ctx.arc(leftRimX, MID_Y, THREE_R, -THREE_JOIN_ANGLE, THREE_JOIN_ANGLE, false);
      ctx.lineTo(C_LEFT, C_BOTTOM - CORNER_OFFSET);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(C_RIGHT, C_TOP + CORNER_OFFSET);
      ctx.lineTo(rightRimX - THREE_JOIN_DX, C_TOP + CORNER_OFFSET);
      ctx.arc(rightRimX, MID_Y, THREE_R, Math.PI + THREE_JOIN_ANGLE, Math.PI - THREE_JOIN_ANGLE, true);
      ctx.lineTo(C_RIGHT, C_BOTTOM - CORNER_OFFSET);
      ctx.stroke();

      // Backboards & Orange Hoops
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(C_LEFT + BB_OFFSET, MID_Y - 10);
      ctx.lineTo(C_LEFT + BB_OFFSET, MID_Y + 10);
      ctx.moveTo(C_RIGHT - BB_OFFSET, MID_Y - 10);
      ctx.lineTo(C_RIGHT - BB_OFFSET, MID_Y + 10);
      ctx.stroke();

      ctx.strokeStyle = '#F2541B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(leftRimX, MID_Y, 4.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightRimX, MID_Y, 4.4, 0, Math.PI * 2);
      ctx.stroke();

      // Work-rate indicator ring color around player dot
      var wrRing = session.workRate === 'hard' ? '#EF4444' : (session.workRate === 'easy' ? '#38BDF8' : '#22C55E');
      var userOnCourt = session.onCourt !== false;

      // 5 Home & 5 Away moving player dots spread naturally across the 15m width
      var laneOffsets = [-56, -28, 0, 28, 56];
      var xOffsets = [-16, 12, 2, 16, -12];
      for (var i = 0; i < 5; i++) {
        var jitterX = Math.sin(ts * 0.0046 + i * 1.7) * 9;
        var jitterY = Math.cos(ts * 0.0038 + i * 1.3) * 5;
        var hy = NSB.core.clamp(MID_Y + laneOffsets[i] + jitterY, C_TOP + 12, C_BOTTOM - 12);
        var ay = NSB.core.clamp(MID_Y - laneOffsets[i] - jitterY * 0.8, C_TOP + 12, C_BOTTOM - 12);
        var hx = NSB.core.clamp(C_LEFT + C_W * (ballX * 0.72 + 0.08) + jitterX + xOffsets[i], C_LEFT + 14, C_RIGHT - 14);
        var ax = NSB.core.clamp(C_LEFT + C_W * (ballX * 0.72 + 0.20) - jitterX - xOffsets[i], C_LEFT + 14, C_RIGHT - 14);

        var isHomeUser = userOnCourt && session.playerIsHome && i === 2;
        var isAwayUser = userOnCourt && !session.playerIsHome && i === 2;

        // Home player
        if (isHomeUser) {
          ctx.strokeStyle = wrRing;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(hx, hy, 10.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = isHomeUser ? '#FACC15' : homeCol;
        ctx.strokeStyle = '#090A0F';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(hx, hy, isHomeUser ? 6.8 : 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Away player
        if (isAwayUser) {
          ctx.strokeStyle = wrRing;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(ax, ay, 10.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = isAwayUser ? '#FACC15' : awayCol;
        ctx.strokeStyle = '#090A0F';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ax, ay, isAwayUser ? 6.8 : 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // If player is resting on the bench, draw a clear sideline indicator!
      if (!userOnCourt) {
        var benchX = session.playerIsHome ? 88 : W - 88;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(benchX - 42, H - 22, 84, 17);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(benchX - 42, H - 22, 84, 17);
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🪑 NO BANCO', benchX, H - 13.5);
      }

      // Basketball
      var bx = leftRimX + ballX * (rightRimX - leftRimX);
      var by = C_TOP + 16 + ballY * (C_H - 32);
      ctx.fillStyle = '#F2541B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };
})(window.NSB);
