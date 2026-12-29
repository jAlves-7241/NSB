(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * MOBILE-FIRST 2D BASKETBALL TRAINING DRILLS (6 Bespoke Skill Drills!)
   * =========================================================================
   * Designed for effortless 1-thumb mobile play AND crisp desktop mouse play:
   * - shooting2 : 5-spot Mid-Range & Bank-Shot circuit (drag anywhere on court + Mini-Ball)
   * - shooting3 : 5-station 3-Point Contest around arc (5th ball = Money Ball worth 2!)
   * - passing   : 4 live passes to cutting teammate past patrolling defender (drag anywhere)
   * - dribbling : Auto-forward Slalom through 5 cones (just slide thumb Left/Right anywhere!)
   * - defense   : 9s Lateral Footwork drill (auto-Y spacing! Slide Left/Right + big ⚡ ROUBAR button!)
   * - speed     : 6 Explosive Sprints & Rebounds (just TAP the landing ring to sprint there + auto-catch!)
   */

  var DRILL_INFO = {
    shooting2: {
      title: '🎯 MEIA-DISTÂNCIA & TABELA (5 BOLAS)',
      hint: 'Arrasta em qualquer zona da quadra para apontar e solta (usa o quadrado vermelho na tabela)!',
      hasSpin: true,
      actionBtn: null
    },
    shooting3: {
      title: '🔥 CONCURSO DE TRIPLOS (5 ESTAÇÕES)',
      hint: 'Percorre o arco dos 3PT! A 5.ª bola é MONEY BALL (vale 2 pontos)!',
      hasSpin: true,
      actionBtn: null
    },
    passing: {
      title: '🤝 PASSE ENTRE DEFESAS (4 PASSES)',
      hint: 'Arrasta para passar ao colega verde em movimento! Sobe o arco na bola para passar por cima!',
      hasSpin: true,
      actionBtn: null
    },
    dribbling: {
      title: '⚡ SLALOM DE CONES (DRIBLE)',
      hint: 'O jogador avança sozinho! Desliza o dedo ESQUERDA / DIREITA para passar nos 5 portões verdes!',
      hasSpin: false,
      actionBtn: null
    },
    defense: {
      title: '🛡️ FOOTWORK DEFENSIVO (9s)',
      hint: 'Desliza ESQUERDA / DIREITA para ficar na zona verde e carrega em ⚡ ROUBAR quando brilhar!',
      hasSpin: false,
      actionBtn: { id: 'td-steal-btn', label: '⚡ ROUBAR!', cls: 'btn-gold' }
    },
    speed: {
      title: '💨 SPRINT & EXPLOSÃO (6 BOLAS)',
      hint: 'TOCA no círculo dourado onde a bola vai cair para correr em velocidade e ganhar ao rival!',
      hasSpin: false,
      actionBtn: null
    }
  };

  NSB.match.trainingDrill = {
    mount: function (containerEl, skillKey, skillVal, onFinish) {
      var R = NSB.match.renderer;
      var audio = NSB.core.audio;
      var info = DRILL_INFO[skillKey] || DRILL_INFO.shooting2;

      var destroyed = false;
      var done = false;
      var rafId = null;
      var pendingTimers = [];
      var lastTs = null;
      var particles = [];
      var banner = '';
      var bannerCol = '#F6AE2D';
      var bannerT = 0;
      var spin = { x: 0, y: skillKey === 'shooting3' ? 0.32 : 0.16 };

      var isSlideMode = (skillKey === 'dribbling' || skillKey === 'defense');
      var useThumbPad = (skillKey !== 'speed');
      var padIcon = isSlideMode
        ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M9 8l-4 4 4 4M15 8l4 4-4 4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="9" r="3"/><path d="M12 12v8M8 16l4 4 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

      containerEl.innerHTML =
        '<div class="km-overlay">' +
          '<div class="km-header">' +
            '<span class="km-badge">' + info.title + '</span>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
              '<span id="td-score" class="pill pill-gold">0</span>' +
              '<button class="btn btn-dark btn-sm" id="td-cancel" style="padding:3px 8px;">✕</button>' +
            '</div>' +
          '</div>' +
          '<div class="km-stage-area">' +
            '<div class="court-frame physics-canvas-wrap km-court-fit">' +
              '<canvas id="td-canvas" class="physics-canvas" width="' + R.W + '" height="' + R.H + '"></canvas>' +
            '</div>' +
          '</div>' +
          (useThumbPad
            ? '<div id="td-thumb-pad" class="km-thumb-pad" aria-label="Zona de controlo tátil">' +
                '<div class="km-thumb-ring">' + padIcon + '</div>' +
              '</div>'
            : '') +
          (info.actionBtn
            ? '<div class="km-action-bar">' +
                '<button id="' + info.actionBtn.id + '" class="btn ' + info.actionBtn.cls + ' btn-block">' + info.actionBtn.label + '</button>' +
              '</div>'
            : '') +
        '</div>';

      var canvas = containerEl.querySelector('#td-canvas');
      var ctx = R.setupCanvas(canvas);
      var scoreEl = containerEl.querySelector('#td-score');
      var thumbPad = containerEl.querySelector('#td-thumb-pad');

      var origCapture = canvas.setPointerCapture;
      canvas.setPointerCapture = function (id) {
        try {
          if (origCapture) origCapture.call(canvas, id);
        } catch (_) {}
      };

      if (thumbPad) {
        var padActiveId = null;

        function forwardDrillPtr(evType, e) {
          var cx = e.clientX;
          var cy = e.clientY;
          if (isSlideMode) {
            var padRect = thumbPad.getBoundingClientRect();
            var cvsRect = canvas.getBoundingClientRect();
            var relX = R.clamp((e.clientX - padRect.left) / Math.max(1, padRect.width), 0, 1);
            cx = cvsRect.left + relX * cvsRect.width;
            cy = cvsRect.top + cvsRect.height * 0.55;
          }
          try {
            var syn = new PointerEvent(evType, {
              clientX: cx,
              clientY: cy,
              pointerId: e.pointerId,
              pointerType: e.pointerType || 'touch',
              bubbles: false
            });
            canvas.dispatchEvent(syn);
          } catch (_) {}
        }

        thumbPad.addEventListener('pointerdown', function (e) {
          if (done || destroyed) return;
          e.preventDefault();
          padActiveId = e.pointerId;
          thumbPad.classList.add('active');
          try { thumbPad.setPointerCapture && thumbPad.setPointerCapture(e.pointerId); } catch (_) {}
          forwardDrillPtr('pointerdown', e);
        });

        thumbPad.addEventListener('pointermove', function (e) {
          if (padActiveId === null || e.pointerId !== padActiveId) return;
          e.preventDefault();
          forwardDrillPtr('pointermove', e);
        });

        function endDrillPad(evType, e) {
          if (padActiveId === null || e.pointerId !== padActiveId) return;
          padActiveId = null;
          thumbPad.classList.remove('active');
          forwardDrillPtr(evType, e);
        }

        thumbPad.addEventListener('pointerup', function (e) { endDrillPad('pointerup', e); });
        thumbPad.addEventListener('pointercancel', function (e) { endDrillPad('pointercancel', e); });
      }

      function setScoreLabel(txt) {
        if (scoreEl) scoreEl.textContent = txt;
      }
      function setHint() {}
      function flashBanner(txt, col, dur) {
        banner = txt; bannerCol = col || '#F6AE2D'; bannerT = dur || 0.65;
      }

      function scheduleTimer(fn, ms) {
        var tid = setTimeout(function () {
          var idx = pendingTimers.indexOf(tid);
          if (idx !== -1) pendingTimers.splice(idx, 1);
          if (destroyed) return;
          fn();
        }, ms);
        pendingTimers.push(tid);
        return tid;
      }

      function completeDrill(stars, summaryBanner) {
        if (done || destroyed) return;
        done = true;
        var quality = stars >= 3 ? 'perfect' : (stars >= 2 ? 'good' : 'ok');
        flashBanner(summaryBanner || (stars + '/3 ★'), stars >= 3 ? '#F6AE2D' : (stars >= 2 ? '#2EAD4B' : '#DF2935'), 1.2);
        if (audio) {
          if (stars >= 2) audio.cheer();
          else audio.whistle();
        }
        scheduleTimer(function () {
          cleanup();
          onFinish({ hits: stars, total: 3, quality: quality });
        }, 950);
      }

      containerEl.querySelector('#td-cancel').addEventListener('click', function () {
        cleanup();
        containerEl.innerHTML = '';
      });

      var drillImpl = null;
      var extraCleanup = null;

      // =====================================================================
      // DRILL 1 & 2: SHOOTING 2PT (5 spots) & 3-POINT CONTEST (5 stations)
      // =====================================================================
      if (skillKey === 'shooting2' || skillKey === 'shooting3') {
        var is3 = skillKey === 'shooting3';
        var spots = is3
          ? [
              { name: 'Canto Esq.', x: 24, y: 78 },
              { name: 'Ala 45° Esq.', x: 64, y: 184 },
              { name: 'Topo do Arco', x: 170, y: 230 },
              { name: 'Ala 45° Dir.', x: 276, y: 184 },
              { name: 'MONEY BALL (2 PTS)!', x: 316, y: 78, money: true }
            ]
          : [
              { name: 'Poste Baixo Esq. (Tabela)', x: 108, y: 92 },
              { name: 'Cotovelo Esq.', x: 114, y: 168 },
              { name: 'Lance Livre', x: 170, y: 174 },
              { name: 'Cotovelo Dir.', x: 226, y: 168 },
              { name: 'Poste Baixo Dir. (Tabela)', x: 232, y: 92 }
            ];

        var idx = 0, points = 0, maxPts = is3 ? 6 : 5;
        var netRipple = 0, bbFlash = 0;
        var stationResolved = false;
        var drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, movedDist: 0 };
        var ball = { x: 0, y: 0, z: 16, vx: 0, vy: 0, vz: 0, flying: false, scored: false, banked: false, rimHits: 0, floorBounces: 0, spin: 0, t: 0 };

        function loadStation() {
          var sp = spots[idx];
          stationResolved = false;
          ball.x = sp.x; ball.y = sp.y; ball.z = 16;
          ball.vx = 0; ball.vy = 0; ball.vz = 0;
          ball.flying = false; ball.scored = false; ball.banked = false;
          ball.rimHits = 0; ball.floorBounces = 0; ball.t = 0;
          setScoreLabel(points + '/' + maxPts + ' PTS');
        }
        loadStation();

        function nextStation(made) {
          if (stationResolved) return;
          stationResolved = true;
          var sp = spots[idx];
          if (made) {
            points += sp.money ? 2 : 1;
            setScoreLabel(points + '/' + maxPts + ' PTS');
            flashBanner(sp.money ? 'MONEY BALL +2!' : (ball.banked ? 'TABELA!' : 'SWISH!'), '#2EAD4B', 0.85);
          } else {
            flashBanner(ball.rimHits > 0 ? 'NO ARO!' : 'FALHOU', '#DF2935', 0.65);
          }
          scheduleTimer(function () {
            if (destroyed || done) return;
            idx += 1;
            if (idx >= spots.length) {
              var stars = points >= 4 ? 3 : (points >= 2 ? 2 : 1);
              completeDrill(stars, points + '/' + maxPts + ' · ' + stars + '★');
            } else {
              loadStation();
            }
          }, made ? 920 : 720);
        }

        function computeLaunch(dx, dy) {
          var px = -dx, py = -dy;
          var rawLen = Math.hypot(px, py);
          if (rawLen < NSB.match.passHelper.CANCEL_PULL_RADIUS) return null;
          var len = R.clamp(rawLen, 0, 145);
          var targetDist = len * 2.15;
          var flightT = R.clamp(0.58 + targetDist / 380 + spin.y * 0.16, 0.48, 1.38);
          return {
            vx: (px / rawLen) * (targetDist / flightT),
            vy: (py / rawLen) * (targetDist / flightT),
            vz: ((R.RIM_Z - 16) + 0.5 * R.GRAVITY * flightT * flightT) / flightT,
            flightT: flightT
          };
        }

        canvas.addEventListener('pointerdown', function (e) {
          if (done || ball.flying) return;
          var pt = R.getCanvasPos(canvas, e);
          drag.active = true; drag.sx = pt.x; drag.sy = pt.y; drag.cx = pt.x; drag.cy = pt.y; drag.movedDist = 0;
          canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', function (e) {
          if (!drag.active || ball.flying) return;
          var pt = R.getCanvasPos(canvas, e);
          drag.movedDist += Math.hypot(pt.x - drag.cx, pt.y - drag.cy);
          drag.cx = pt.x; drag.cy = pt.y;
        });
        function relShot() {
          if (!drag.active || ball.flying || done) return;
          var dx = drag.cx - drag.sx, dy = drag.cy - drag.sy;
          var moved = drag.movedDist;
          drag.active = false;
          if (NSB.match.passHelper.isCancelZone(dx, dy, moved)) return;
          var l = computeLaunch(dx, dy);
          if (!l) return;
          ball.flying = true; ball.vx = l.vx; ball.vy = l.vy; ball.vz = l.vz;
          if (audio) audio.pass();
        }
        canvas.addEventListener('pointerup', relShot);
        canvas.addEventListener('pointercancel', relShot);

        drillImpl = {
          update: function (dt) {
            if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
            if (bbFlash > 0) bbFlash = Math.max(0, bbFlash - dt * 3.2);
            if (!ball.flying) return;

            var subDt = dt / 2;
            for (var s = 0; s < 2; s++) {
              var prevX = ball.x, prevY = ball.y, prevZ = ball.z;
              ball.t += subDt;
              if (!ball.scored && ball.floorBounces === 0) ball.vx += (-spin.x * 54) * subDt;
              ball.x += ball.vx * subDt; ball.y += ball.vy * subDt;
              ball.vz -= R.GRAVITY * subDt; ball.z += ball.vz * subDt;
              ball.spin += subDt * 11;

              if (prevY >= R.BACKBOARD_Y && ball.y < R.BACKBOARD_Y && ball.vy < 0) {
                var f = (R.BACKBOARD_Y - prevY) / (ball.y - prevY);
                var hx = prevX + (ball.x - prevX) * f;
                var hz = prevZ + (ball.z - prevZ) * f;
                if (Math.abs(hx - R.HOOP_X) <= R.BACKBOARD_HALF_W + 3 && hz >= R.BACKBOARD_Z_MIN - 3 && hz <= R.BACKBOARD_Z_MAX + 3) {
                  ball.x = hx; ball.y = R.BACKBOARD_Y + 2.5; ball.z = hz;
                  ball.vy = -ball.vy * 0.52; ball.vx = ball.vx * 0.68 - spin.x * 26; ball.vz *= 0.78;
                  if (Math.abs(hx - R.HOOP_X) <= 16 && hz >= R.RIM_Z && hz <= R.RIM_Z + 28) {
                    var dropT = Math.max(0.22, (Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * R.GRAVITY * (ball.z - R.RIM_Z))) + ball.vz) / R.GRAVITY);
                    ball.vx = ball.vx * 0.42 + ((R.HOOP_X - ball.x) / dropT) * 0.58;
                    ball.vy = ball.vy * 0.42 + ((R.HOOP_Y - ball.y) / dropT) * 0.58;
                  }
                  ball.banked = true; bbFlash = 1.0;
                  if (audio) audio.rimHit();
                }
              }

              if (!ball.scored && prevZ >= R.RIM_Z && ball.z < R.RIM_Z && ball.vz < 0) {
                var rf = (R.RIM_Z - prevZ) / (ball.z - prevZ);
                var rx = prevX + (ball.x - prevX) * rf;
                var ry = prevY + (ball.y - prevY) * rf;
                var dH = R.dist(rx, ry, R.HOOP_X, R.HOOP_Y);
                var swishR = 9.4 + (skillVal / 99) * 3.4;
                var rimOuterR = R.RIM_RADIUS + 5.6 + (skillVal / 99) * 2.2;

                if (dH <= swishR) {
                  // Match shootingMode physics: guide smoothly through hoop & net (keep ball.flying = true!)
                  ball.scored = true;
                  ball.x = R.HOOP_X + (rx - R.HOOP_X) * 0.35;
                  ball.y = R.HOOP_Y + (ry - R.HOOP_Y) * 0.35;
                  ball.vx *= 0.18;
                  ball.vy *= 0.18;
                  ball.vz = Math.max(ball.vz * 0.45, -85);
                  netRipple = 1.0;
                  R.spawnBurst(particles, R.HOOP_X, R.projectY(R.HOOP_Y, R.RIM_Z), '#F6AE2D', 24);
                  if (audio) audio.swish();
                  nextStation(true);
                } else if (dH <= rimOuterR && ball.rimHits < 2) {
                  ball.rimHits += 1;
                  if (audio) audio.rimHit();
                  R.spawnBurst(particles, rx, R.projectY(ry, R.RIM_Z), '#F6AE2D', 8);

                  var closeness = 1 - ((dH - swishR) / Math.max(1, rimOuterR - swishR));
                  var friendlyRollProb = R.clamp(0.24 + closeness * 0.5 + (skillVal / 210), 0.2, 0.88);
                  if (ball.rimHits === 1 && Math.random() < friendlyRollProb) {
                    ball.z = R.RIM_Z + 1.5;
                    ball.vz = 72 + Math.random() * 18;
                    ball.vx = (R.HOOP_X - rx) * 2.15;
                    ball.vy = (R.HOOP_Y - ry) * 2.15;
                  } else {
                    var ang = Math.atan2(ry - R.HOOP_Y, rx - R.HOOP_X);
                    var bounceSpd = 68 + Math.min(72, Math.hypot(ball.vx, ball.vy) * 0.42);
                    ball.z = R.RIM_Z + 1.5;
                    ball.vx = Math.cos(ang) * bounceSpd;
                    ball.vy = Math.sin(ang) * bounceSpd + 18;
                    ball.vz = 64 + Math.random() * 26;
                  }
                }
              }

              // Real floor bounce (ball drops through net and bounces cleanly!)
              if (ball.z <= 0) {
                ball.z = 0;
                ball.vz = Math.abs(ball.vz) * 0.54;
                ball.vx *= 0.78;
                ball.vy *= 0.78;
                if (ball.vz > 18) {
                  ball.floorBounces += 1;
                  if (audio) audio.bounce();
                } else {
                  ball.vz = 0;
                }
                if (!ball.scored && !stationResolved && ball.floorBounces >= 1) {
                  if (audio) audio.miss();
                  nextStation(false);
                }
              }

              if (!ball.scored && !stationResolved && (ball.x < -12 || ball.x > R.W + 12 || ball.y < -15 || ball.y > R.H + 15 || ball.t > 3.0)) {
                if (audio) audio.miss();
                nextStation(false);
              }
            }
          },
          draw: function () {
            var sp = spots[Math.min(idx, spots.length - 1)];
            R.drawHalfCourt(ctx);

            spots.forEach(function (s, i) {
              if (i === idx) return;
              ctx.fillStyle = i < idx ? 'rgba(46,173,75,0.35)' : (s.money ? 'rgba(246,174,45,0.48)' : 'rgba(255,255,255,0.28)');
              ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
            });

            R.drawPlayerSprite(ctx, sp.x, sp.y, '#F26419', 'TU', 11.5, sp.money ? '#F6AE2D' : '#FFFFFF', Math.atan2(R.HOOP_Y - sp.y, R.HOOP_X - sp.x));

            if (drag.active && !ball.flying) {
              var sDx = drag.cx - drag.sx, sDy = drag.cy - drag.sy;
              if (NSB.match.passHelper.isCancelZone(sDx, sDy, drag.movedDist)) {
                NSB.match.passHelper.drawCancelCue(ctx, sp.x, sp.y);
              } else {
                var pr = computeLaunch(sDx, sDy);
                if (pr) {
                  var steps = 11, sDt = (pr.flightT * 0.78) / steps;
                  var sx = sp.x, sy = sp.y, sz = 16, svx = pr.vx, svy = pr.vy, svz = pr.vz;
                  for (var k = 1; k <= steps; k++) {
                    svx += (-spin.x * 54) * sDt;
                    sx += svx * sDt; sy += svy * sDt;
                    svz -= R.GRAVITY * sDt; sz = Math.max(0, sz + svz * sDt);
                    ctx.fillStyle = 'rgba(246,174,45,' + R.clamp(1 - k / (steps + 3), 0.2, 0.94).toFixed(2) + ')';
                    ctx.beginPath(); ctx.arc(sx, R.projectY(sy, sz), 3.1, 0, Math.PI * 2); ctx.fill();
                  }
                }
              }
            }
            R.drawBasketAndBall(ctx, ball, netRipple, bbFlash);
          }
        };
      }

      // =====================================================================
      // DRILL 3: PASSING THROUGH TRAFFIC (4 Passes with Cut Arrows & Finishes!)
      // =====================================================================
      else if (skillKey === 'passing') {
        var PH = NSB.match.passHelper;
        var passAtt = 0, passHits = 0, maxPass = 4;
        var passer = { x: 170, y: 254 };
        var cutter = { x: 90, y: 120, vx: 58, vy: 0, minX: 48, maxX: 292, alley: false, jumpZ: 0 };
        var dummy = { x: 170, y: 186, phase: 0, amp: 56, speed: 2.1, jumpZ: 0 };
        var pBall = {
          x: passer.x, y: passer.y, z: 14, vx: 0, vy: 0, vz: 0,
          flying: false, spin: 0, t: 0, styleId: 'chest', gravityMult: 0.85, canBounce: false, hasBounced: false
        };
        var pDrag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, movedDist: 0 };
        var pTrail = [], pRings = [];
        var pAssist = null, pNetRipple = 0, pClock = 0;

        function resetPass() {
          pAssist = null;
          pTrail.length = 0;
          pBall.flying = false; pBall.x = passer.x; pBall.y = passer.y; pBall.z = 14; pBall.t = 0; pBall.hasBounced = false;
          cutter.y = passAtt % 2 === 1 ? 104 : 138;
          cutter.alley = passAtt % 2 === 1;
          cutter.jumpZ = 0;
          setScoreLabel(passHits + '/' + maxPass + ' PASSES');
          setHint('Passe ' + (passAtt + 1) + '/' + maxPass + (cutter.alley ? ' · ★ Passe automático (LOB se o corredor fechar ou longe)!' : ' · Passe automático (direto ou picado)!'));
        }
        resetPass();

        function finishPassTry(ok, msg) {
          pBall.flying = false;
          if (ok) {
            passHits += 1;
          } else {
            dummy.jumpZ = 18;
            if (audio) audio.block();
          }
          flashBanner(msg, ok ? '#2EAD4B' : '#DF2935', 0.65);
          setScoreLabel(passHits + '/' + maxPass + ' PASSES');
          scheduleTimer(function () {
            if (destroyed || done) return;
            passAtt += 1;
            if (passAtt >= maxPass) {
              var stars = passHits >= 4 ? 3 : (passHits >= 2 ? 2 : 1);
              completeDrill(stars, passHits + '/' + maxPass + ' · ' + stars + '★');
            } else {
              resetPass();
            }
          }, 680);
        }

        canvas.addEventListener('pointerdown', function (e) {
          if (done || pBall.flying || pAssist) return;
          var pt = R.getCanvasPos(canvas, e);
          pDrag.active = true; pDrag.sx = pt.x; pDrag.sy = pt.y; pDrag.cx = pt.x; pDrag.cy = pt.y; pDrag.movedDist = 0;
          canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', function (e) {
          if (!pDrag.active || pBall.flying || pAssist) return;
          var pt = R.getCanvasPos(canvas, e);
          pDrag.movedDist += Math.hypot(pt.x - pDrag.cx, pt.y - pDrag.cy);
          pDrag.cx = pt.x; pDrag.cy = pt.y;
        });
        function relPass() {
          if (!pDrag.active || pBall.flying || pAssist || done) return;
          var dx = pDrag.cx - pDrag.sx, dy = pDrag.cy - pDrag.sy;
          var moved = pDrag.movedDist;
          pDrag.active = false;
          if (PH.isCancelZone(dx, dy, moved)) return;
          var l = PH.computeAutoPassLaunch(passer, dx, dy, [cutter], [dummy], 135, cutter);
          if (!l) return;
          pBall.flying = true;
          pBall.vx = l.vx; pBall.vy = l.vy; pBall.vz = l.vz;
          pBall.styleId = l.style.id; pBall.gravityMult = l.gravityMult;
          pBall.canBounce = l.canBounce; pBall.hasBounced = false;
          pTrail.length = 0;
          if (audio) audio.pass();
        }
        canvas.addEventListener('pointerup', relPass);
        canvas.addEventListener('pointercancel', relPass);

        drillImpl = {
          update: function (dt) {
            pClock += dt * 1000;
            if (pNetRipple > 0) pNetRipple = Math.max(0, pNetRipple - dt * 1.4);
            if (dummy.jumpZ > 0) dummy.jumpZ = Math.max(0, dummy.jumpZ - dt * 36);
            PH.updateRings(pRings, dt);

            if (pAssist) {
              pAssist.update(dt);
              return;
            }

            cutter.x += cutter.vx * dt;
            if (cutter.x < cutter.minX || cutter.x > cutter.maxX) cutter.vx = -cutter.vx;
            dummy.phase += dt * dummy.speed;
            dummy.x = 170 + Math.sin(dummy.phase) * dummy.amp;

            if (pBall.flying) {
              pBall.t += dt;
              pBall.vx += (-spin.x * 42) * dt;
              pBall.x += pBall.vx * dt; pBall.y += pBall.vy * dt;
              pBall.vz -= R.GRAVITY * pBall.gravityMult * dt;
              pBall.z += pBall.vz * dt;
              pBall.spin += dt * 12;

              pTrail.push({ x: pBall.x, y: R.projectY(pBall.y, Math.max(0, pBall.z)) });
              if (pTrail.length > 10) pTrail.shift();

              if (pBall.z <= 0) {
                pBall.z = 0;
                if (pBall.canBounce && !pBall.hasBounced) {
                  pBall.hasBounced = true;
                  pBall.vz = Math.abs(pBall.vz) * 0.85 + 65;
                  pRings.push({ x: pBall.x, y: pBall.y, life: 1.0, color: '#38BDF8' });
                  if (audio) audio.bounce();
                } else {
                  pBall.vz = 0;
                }
              }

              var interR = pBall.styleId === 'bounce' ? 11.5 : 14.5;
              if (R.dist(pBall.x, pBall.y, dummy.x, dummy.y) < interR && pBall.z < 28) {
                finishPassTry(false, 'INTERCETADO!');
                return;
              }
              if (R.dist(pBall.x, pBall.y, cutter.x, cutter.y) < 28 + (skillVal / 99) * 8 && pBall.z < 70) {
                pBall.flying = false;
                var isAlley = cutter.alley && (pBall.styleId === 'lob' || pBall.z >= 14);
                pAssist = PH.createAssistSequence({
                  teammate: cutter,
                  isAlleyOop: isAlley,
                  isBouncePass: pBall.hasBounced,
                  wasDriveKick: false,
                  audio: audio,
                  particles: particles,
                  onNetScore: function () { pNetRipple = 1.0; },
                  onComplete: function (out) { finishPassTry(true, out.banner); }
                });
                return;
              }
              if (pBall.x < 8 || pBall.x > R.W - 8 || pBall.y < R.BASELINE_Y - 6 || pBall.y > R.H || pBall.t > 2.3) {
                finishPassTry(false, 'FORA!');
              }
            }
          },
          draw: function () {
            var sh = pAssist ? pAssist.getShake() : { x: 0, y: 0 };
            ctx.save();
            ctx.translate(sh.x, sh.y);

            R.drawHalfCourt(ctx);
            PH.drawBounceRings(ctx, pRings);
            var pCancelling = pDrag.active && !pBall.flying && !pAssist && PH.isCancelZone(pDrag.cx - pDrag.sx, pDrag.cy - pDrag.sy, pDrag.movedDist);
            var pPreview = (pDrag.active && !pBall.flying && !pAssist && !pCancelling)
              ? PH.computeAutoPassLaunch(passer, pDrag.cx - pDrag.sx, pDrag.cy - pDrag.sy, [cutter], [dummy], 135, cutter)
              : null;
            var st = pPreview ? pPreview.style : (pBall.flying ? PH.getPassStyle(pBall.styleId) : { id: 'auto', label: '🤖 PASSE AUTO', color: '#94A3B8' });
            if (!pAssist) PH.drawTeammateCue(ctx, cutter, pClock, st.id === 'lob' && cutter.alley);

            if (pBall.flying && pTrail.length > 1) {
              var tc = pBall.styleId === 'lob' ? '246,174,45' : (pBall.styleId === 'bounce' ? '56,189,248' : '46,173,75');
              for (var ti = 0; ti < pTrail.length; ti++) {
                var tf = (ti + 1) / pTrail.length;
                ctx.fillStyle = 'rgba(' + tc + ',' + (tf * 0.45).toFixed(2) + ')';
                ctx.beginPath(); ctx.arc(pTrail[ti].x, pTrail[ti].y, 2 + tf * 3.2, 0, Math.PI * 2); ctx.fill();
              }
            }

            R.drawPlayerSprite(ctx, cutter.x, cutter.y, '#2EAD4B', cutter.alley ? '★' : 'COL', 12.5, cutter.alley ? '#F6AE2D' : '#FFFFFF', Math.atan2(R.HOOP_Y - cutter.y, R.HOOP_X - cutter.x), cutter.jumpZ);
            R.drawPlayerSprite(ctx, dummy.x, dummy.y, '#DF2935', 'DEF', 11, null, null, dummy.jumpZ);
            R.drawPlayerSprite(ctx, passer.x, passer.y, '#F26419', 'TU', 12, '#FFFFFF', -Math.PI / 2);

            if (pDrag.active && !pBall.flying && !pAssist) {
              if (pCancelling) {
                PH.drawCancelCue(ctx, passer.x, passer.y);
              } else if (pPreview) {
                PH.drawIntentReticle(ctx, 'pass', cutter, pPreview.style, pClock);
                PH.drawPassPreview(ctx, passer.x, passer.y, pPreview, spin.x, 11);
              }
            }
            R.drawBasketAndBall(ctx, pAssist ? pAssist.getBall() : pBall, pNetRipple, 0);
            if (pAssist) pAssist.drawEffects(ctx);

            ctx.restore();
          }
        };
      }

      // =====================================================================
      // DRILL 4: DRIBBLING — MOBILE-FIRST AUTO-FORWARD SLALOM!
      // Player dribbles forward automatically; slide finger LEFT/RIGHT anywhere!
      // =====================================================================
      else if (skillKey === 'dribbling') {
        var me = { x: 170, y: 288, tx: 170, dribblePhase: 0, hitCooldown: 0 };
        var gates = [
          { x: 100, y: 244, coneX: 162, passed: false, missed: false },
          { x: 240, y: 204, coneX: 178, passed: false, missed: false },
          { x: 100, y: 164, coneX: 162, passed: false, missed: false },
          { x: 240, y: 126, coneX: 178, passed: false, missed: false },
          { x: 170, y: 86, coneX: null, passed: false, missed: false, isRim: true }
        ];
        var gatesPassed = 0;
        var coneHits = 0;
        var started = false;
        var dragging = false;

        function setSteerX(e) {
          started = true;
          var pt = R.getCanvasPos(canvas, e);
          me.tx = R.clamp(pt.x, 30, R.W - 30);
        }
        var dribPointerId = null;
        canvas.addEventListener('pointerdown', function (e) {
          if (dribPointerId !== null && dribPointerId !== e.pointerId) return;
          dribPointerId = e.pointerId;
          dragging = true; setSteerX(e);
          canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', function (e) {
          if (dribPointerId !== null && e.pointerId !== dribPointerId) return;
          if (dragging || e.pointerType === 'mouse') setSteerX(e);
        });
        function endDribDrag(e) {
          if (e && dribPointerId !== null && e.pointerId !== dribPointerId) return;
          dribPointerId = null;
          dragging = false;
        }
        canvas.addEventListener('pointerup', endDribDrag);
        canvas.addEventListener('pointercancel', endDribDrag);

        setScoreLabel('0/5 PORTÕES');

        drillImpl = {
          update: function (dt) {
            if (done) return;
            if (me.hitCooldown > 0) me.hitCooldown = Math.max(0, me.hitCooldown - dt);

            // Smooth rapid horizontal steering (zero thumb-blocking!)
            var dx = me.tx - me.x;
            if (Math.abs(dx) > 1.5) {
              var latSpd = (260 + skillVal * 1.2) * (me.hitCooldown > 0 ? 0.45 : 1.0);
              me.x += Math.sign(dx) * Math.min(Math.abs(dx), latSpd * dt);
            }

            // Auto-forward dribble once player touches/moves (comfortable steady pace!)
            if (started) {
              me.y -= (34 + skillVal * 0.08) * dt;
              me.dribblePhase += dt * 15;
            }

            gates.forEach(function (g) {
              if (g.coneX !== null && me.hitCooldown <= 0 && R.dist(me.x, me.y, g.coneX, g.y) < 16) {
                coneHits += 1;
                me.hitCooldown = 0.55;
                if (audio) audio.rimHit();
                flashBanner('BATEU NO CONE!', '#DF2935', 0.45);
              }
              if (!g.passed && !g.missed) {
                if (R.dist(me.x, me.y, g.x, g.y) < 30) {
                  g.passed = true;
                  gatesPassed += 1;
                  R.spawnBurst(particles, g.x, g.y, '#2EAD4B', 16);
                  if (audio) audio.swish();
                } else if (me.y < g.y - 18) {
                  g.missed = true;
                }
              }
            });

            setScoreLabel(gatesPassed + '/5 PORTÕES');

            if (me.y <= R.HOOP_Y + 18) {
              var stars = (gatesPassed >= 5 && coneHits === 0) ? 3 : (gatesPassed >= 3 ? 2 : 1);
              completeDrill(stars, gatesPassed + '/5 · ' + stars + '★');
            }
          },
          draw: function () {
            R.drawHalfCourt(ctx);

            gates.forEach(function (g, i) {
              if (g.coneX !== null) {
                ctx.fillStyle = '#F26419';
                ctx.strokeStyle = '#0F1722';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(g.coneX, g.y - 9);
                ctx.lineTo(g.coneX - 8, g.y + 7);
                ctx.lineTo(g.coneX + 8, g.y + 7);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }

              // Wide generous green slalom gate
              ctx.fillStyle = g.passed ? 'rgba(46,173,75,0.45)' : (g.missed ? 'rgba(223,41,53,0.22)' : 'rgba(46,173,75,0.26)');
              ctx.strokeStyle = g.passed ? '#2EAD4B' : (g.missed ? '#DF2935' : '#F6AE2D');
              ctx.lineWidth = g.passed ? 2 : 2.8;
              ctx.beginPath();
              ctx.arc(g.x, g.y, 24, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = '#FFFFFF';
              ctx.font = 'bold 10px "Chakra Petch", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(g.isRim ? '🏀' : (g.passed ? '✔' : (i + 1)), g.x, g.y);
            });

            // Bottom thumb-slide guide rail
            ctx.fillStyle = 'rgba(15,23,34,0.82)';
            ctx.fillRect(20, R.H - 22, R.W - 40, 16);
            ctx.fillStyle = '#F6AE2D';
            ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(started ? '◀ DESLIZA ESQUERDA / DIREITA ▶' : 'TOCA E DESLIZA PARA COMEÇAR O SLALOM!', R.W / 2, R.H - 14);

            R.drawPlayerSprite(ctx, me.x, me.y, me.hitCooldown > 0 ? '#64748B' : '#F26419', 'TU', 11.5, '#F6AE2D', -Math.PI / 2);
            var bz = Math.abs(Math.sin(me.dribblePhase)) * 11 + 4;
            R.drawBasketAndBall(ctx, { x: me.x + 11, y: me.y - 2, z: bz, spin: me.dribblePhase }, 0, 0);
          }
        };
      }

      // =====================================================================
      // DRILL 5: DEFENSE — MOBILE-FIRST LATERAL SLIDE + BIG ⚡ ROUBAR BUTTON!
      // Auto-maintains ideal Y spacing so player just slides thumb Left/Right!
      // =====================================================================
      else if (skillKey === 'defense') {
        var dur = 9.0;
        var scorePct = 0;
        var atk = { x: 170, y: 222, tx: 100, timer: 0.6, dribble: 0 };
        var def = { x: 170, y: 184, tx: 170 };
        var exposeT = 0, nextExpose = 1.4;
        var draggingDef = false;
        var stealBtn = containerEl.querySelector('#td-steal-btn');

        function setDefX(e) {
          var pt = R.getCanvasPos(canvas, e);
          def.tx = R.clamp(pt.x, 34, R.W - 34);
        }
        function tryDrillSteal() {
          if (done) return;
          if (exposeT > 0 && Math.abs(def.x - atk.x) < 62) {
            scorePct = R.clamp(scorePct + 26, 0, 100);
            exposeT = 0;
            R.spawnBurst(particles, atk.x, atk.y, '#F6AE2D', 22);
            if (audio) audio.swish();
            flashBanner('ROUBO +26%!', '#F6AE2D', 0.55);
          } else if (exposeT <= 0) {
            if (audio) audio.click();
            flashBanner('ESPERA O BRILHO!', '#DF2935', 0.4);
          }
        }
        var defPointerId = null;
        canvas.addEventListener('pointerdown', function (e) {
          if (defPointerId !== null && defPointerId !== e.pointerId) return;
          defPointerId = e.pointerId;
          draggingDef = true; setDefX(e);
          canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', function (e) {
          if (defPointerId !== null && e.pointerId !== defPointerId) return;
          if (draggingDef || e.pointerType === 'mouse') setDefX(e);
        });
        function endDefDrag(e) {
          if (e && defPointerId !== null && e.pointerId !== defPointerId) return;
          defPointerId = null;
          draggingDef = false;
        }
        canvas.addEventListener('pointerup', endDefDrag);
        canvas.addEventListener('pointercancel', endDefDrag);
        if (stealBtn) stealBtn.addEventListener('click', tryDrillSteal);

        function onDefKey(e) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); tryDrillSteal(); } }
        window.addEventListener('keydown', onDefKey);
        extraCleanup = function () { window.removeEventListener('keydown', onDefKey); };

        drillImpl = {
          update: function (dt) {
            if (done) return;
            dur = Math.max(0, dur - dt);
            atk.dribble += dt * 13;
            atk.timer -= dt;
            if (atk.timer <= 0) {
              atk.timer = 0.75 + Math.random() * 0.55;
              atk.tx = 52 + Math.random() * (R.W - 104);
            }
            var dxA = atk.tx - atk.x;
            if (Math.abs(dxA) > 2) atk.x += Math.sign(dxA) * Math.min(Math.abs(dxA), 112 * dt);
            atk.y = 218 + Math.sin(dur * 2.0) * 18;

            // Smooth lateral tracking + automatic ideal Y spacing!
            var dxD = def.tx - def.x;
            if (Math.abs(dxD) > 1.5) {
              def.x += Math.sign(dxD) * Math.min(Math.abs(dxD), (230 + skillVal * 1.2) * dt);
            }
            var idealY = atk.y - 34;
            def.y += (idealY - def.y) * Math.min(1, dt * 8);

            if (Math.abs(def.x - atk.x) < 34) {
              scorePct = R.clamp(scorePct + 14.5 * dt, 0, 100);
            }

            if (exposeT > 0) {
              exposeT = Math.max(0, exposeT - dt);
            } else {
              nextExpose -= dt;
              if (nextExpose <= 0) {
                exposeT = 0.85;
                nextExpose = 1.8 + Math.random() * 0.7;
                if (audio) audio.click();
              }
            }

            if (stealBtn) {
              stealBtn.style.filter = exposeT > 0 ? 'brightness(1.2)' : 'opacity(0.65)';
            }

            setScoreLabel(Math.round(scorePct) + '% · ' + dur.toFixed(1) + 's');
            if (dur <= 0 || scorePct >= 100) {
              var stars = scorePct >= 75 ? 3 : (scorePct >= 45 ? 2 : 1);
              completeDrill(stars, Math.round(scorePct) + '% · ' + stars + '★');
            }
          },
          draw: function () {
            R.drawHalfCourt(ctx);
            var inside = Math.abs(def.x - atk.x) < 34;

            ctx.fillStyle = inside ? 'rgba(46,173,75,0.34)' : 'rgba(246,174,45,0.18)';
            ctx.strokeStyle = inside ? '#2EAD4B' : '#F6AE2D';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.arc(atk.x, atk.y - 34, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.setLineDash([]);

            if (exposeT > 0) {
              ctx.strokeStyle = '#F6AE2D'; ctx.lineWidth = 4;
              ctx.beginPath(); ctx.arc(atk.x, atk.y, 24, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = '#F6AE2D'; ctx.fillRect(R.W / 2 - 72, 8, 144, 20);
              ctx.fillStyle = '#0F1722'; ctx.font = 'bold 8.5px "Press Start 2P", monospace';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText('⚡ CARREGA ROUBAR!', R.W / 2, 18);
            }

            // Bottom slide guide
            ctx.fillStyle = 'rgba(15,23,34,0.82)';
            ctx.fillRect(20, R.H - 22, R.W - 40, 16);
            ctx.fillStyle = '#93C5FD';
            ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('◀ DESLIZA ESQ. / DIR. NA QUADRA ▶', R.W / 2, R.H - 14);

            R.drawPlayerSprite(ctx, def.x, def.y, '#24A0ED', 'TU', 12, '#FFFFFF', Math.PI / 2);
            R.drawPlayerSprite(ctx, atk.x, atk.y, '#DF2935', 'ATK', 11.5, exposeT > 0 ? '#F6AE2D' : null);
            R.drawBasketAndBall(ctx, { x: atk.x + 11, y: atk.y - 2, z: Math.abs(Math.sin(atk.dribble)) * 10 + 4, spin: atk.dribble }, 0, 0);
          }
        };
      }

      // =====================================================================
      // DRILL 6: SPEED — TAP-TO-SPRINT EXPLOSIVE REBOUNDS (6 BOARDS!)
      // Simply TAP the golden landing ring (no thumb-blocking drag needed!)
      // =====================================================================
      else {
        var totalBoards = 6, boardIdx = 0, boardsWon = 0;
        var player = { x: 170, y: 192, tx: 170, ty: 192, jumpZ: 0 };
        var rival = { x: 120, y: 132 };
        var rebBall = { x: R.HOOP_X, y: R.HOOP_Y, z: R.RIM_Z, vx: 0, vy: 0, vz: 0, targetX: 170, targetY: 140, active: false, spin: 0 };

        function spawnRebound() {
          var tx = 62 + Math.random() * (R.W - 124);
          var ty = 104 + Math.random() * 126;
          var flightT = 1.42; // Comfortable mobile reaction window!
          rebBall.x = R.HOOP_X; rebBall.y = R.HOOP_Y; rebBall.z = R.RIM_Z;
          rebBall.targetX = tx; rebBall.targetY = ty;
          rebBall.vx = (tx - R.HOOP_X) / flightT;
          rebBall.vy = (ty - R.HOOP_Y) / flightT;
          rebBall.vz = ((12 - R.RIM_Z) + 0.5 * R.GRAVITY * flightT * flightT) / flightT;
          rebBall.active = true;
          if (audio) audio.rimHit();
          setScoreLabel(boardsWon + '/' + totalBoards + ' RESSALTOS');
          setHint('Ressalto ' + (boardIdx + 1) + '/' + totalBoards + ' · TOCA no círculo dourado para correr até lá!');
        }
        spawnRebound();

        function tapTarget(e) {
          var pt = R.getCanvasPos(canvas, e);
          player.tx = R.clamp(pt.x, 26, R.W - 26);
          player.ty = R.clamp(pt.y, R.HOOP_Y + 14, R.HALFCOURT_Y - 16);
        }
        // Tap once (or drag) sets sprint destination — player keeps sprinting after you lift your finger!
        canvas.addEventListener('pointerdown', tapTarget);
        canvas.addEventListener('pointermove', function (e) {
          if (e.buttons > 0 || e.pointerType === 'touch') tapTarget(e);
        });

        drillImpl = {
          update: function (dt) {
            if (done) return;
            if (player.jumpZ > 0) player.jumpZ = Math.max(0, player.jumpZ - dt * 36);

            var pdx = player.tx - player.x, pdy = player.ty - player.y, pd = Math.hypot(pdx, pdy);
            if (pd > 2) {
              var step = Math.min(pd, (190 + skillVal * 1.2) * dt);
              player.x += (pdx / pd) * step; player.y += (pdy / pd) * step;
            }

            if (rebBall.active) {
              var rdx = rebBall.targetX - rival.x, rdy = rebBall.targetY - rival.y, rd = Math.hypot(rdx, rdy);
              if (rd > 2) {
                var rStep = Math.min(rd, 86 * dt);
                rival.x += (rdx / rd) * rStep; rival.y += (rdy / rd) * rStep;
              }

              rebBall.x += rebBall.vx * dt; rebBall.y += rebBall.vy * dt;
              rebBall.vz -= R.GRAVITY * dt; rebBall.z += rebBall.vz * dt;
              rebBall.spin += dt * 10;

              if (rebBall.vz < 0 && rebBall.z <= 28) {
                var dMe = R.dist(player.x, player.y, rebBall.targetX, rebBall.targetY);
                var dRiv = R.dist(rival.x, rival.y, rebBall.targetX, rebBall.targetY);
                if (dMe <= 32 && dMe <= dRiv + 10) {
                  rebBall.active = false;
                  player.jumpZ = 22;
                  boardsWon += 1;
                  R.spawnBurst(particles, player.x, R.projectY(player.y, 18), '#2EAD4B', 20);
                  if (audio) audio.swish();
                  flashBanner('RESSALTO! 💪', '#2EAD4B', 0.55);
                  advanceBoard();
                } else if (rebBall.z <= 4) {
                  rebBall.active = false;
                  if (audio) audio.miss();
                  flashBanner('RIVAL APANHOU!', '#DF2935', 0.55);
                  advanceBoard();
                }
              }
            }
          },
          draw: function () {
            R.drawHalfCourt(ctx);

            if (rebBall.active) {
              // Pulsing landing target ring
              ctx.fillStyle = 'rgba(246, 174, 45, 0.28)';
              ctx.strokeStyle = '#F6AE2D';
              ctx.lineWidth = 3;
              ctx.setLineDash([5, 3]);
              ctx.beginPath();
              ctx.arc(rebBall.targetX, rebBall.targetY, 26, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.fillStyle = '#F6AE2D';
              ctx.font = 'bold 8.5px "Chakra Petch", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('TOCA AQUI', rebBall.targetX, rebBall.targetY);
            }

            R.drawPlayerSprite(ctx, rival.x, rival.y, '#DF2935', 'RIV', 11.5);
            R.drawPlayerSprite(ctx, player.x, player.y, '#F26419', 'TU', 12, '#F6AE2D', null, player.jumpZ);
            R.drawBasketAndBall(ctx, rebBall.active ? rebBall : null, 0, 0);
          }
        };

        function advanceBoard() {
          setScoreLabel(boardsWon + '/' + totalBoards + ' RESSALTOS');
          scheduleTimer(function () {
            if (destroyed || done) return;
            boardIdx += 1;
            if (boardIdx >= totalBoards) {
              var stars = boardsWon >= 5 ? 3 : (boardsWon >= 3 ? 2 : 1);
              completeDrill(stars, boardsWon + '/' + totalBoards + ' · ' + stars + '★');
            } else {
              spawnRebound();
            }
          }, 600);
        }
      }

      function loop(ts) {
        if (destroyed) return;
        if (!lastTs) lastTs = ts;
        var dt = Math.min(0.04, (ts - lastTs) / 1000);
        lastTs = ts;
        if (bannerT > 0) bannerT = Math.max(0, bannerT - dt);
        R.updateParticles(particles, dt);

        if (drillImpl) {
          drillImpl.update(dt);
          drillImpl.draw();
        }
        R.drawParticles(ctx, particles);
        if (bannerT > 0) R.drawBanner(ctx, banner, bannerCol);
        rafId = requestAnimationFrame(loop);
      }

      function cleanup() {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        for (var i = 0; i < pendingTimers.length; i++) {
          clearTimeout(pendingTimers[i]);
        }
        pendingTimers.length = 0;
        if (extraCleanup) extraCleanup();
      }

      rafId = requestAnimationFrame(loop);
      return { destroy: cleanup };
    }
  };
})(window.NSB);
