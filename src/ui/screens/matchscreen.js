(function (NSB) {
  'use strict';

  var session = null;
  var timerId = null;
  var radarRafId = null;
  var activeAdapterHandle = null;
  var fastMode = false;

  var activeContainer = null;

  function clearTimers() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (radarRafId) {
      cancelAnimationFrame(radarRafId);
      radarRafId = null;
    }
    if (activeAdapterHandle && activeAdapterHandle.destroy) {
      activeAdapterHandle.destroy();
      activeAdapterHandle = null;
    }
    if (activeContainer) {
      activeContainer.style.overflowY = '';
      activeContainer = null;
    }
  }

  NSB.ui.screens.match = {
    cleanup: clearTimers,

    start: function (fixture, options) {
      clearTimers();
      var state = NSB.core.store.getState();
      session = NSB.match.createMatchSession(state, fixture, options);
      if (NSB.match.radar) NSB.match.radar.reset();
    },

    render: function (container) {
      if (!session) {
        NSB.ui.router.go('hub');
        return;
      }

      var isHalftimePause = false;
      var isTimeoutPause = false;
      var timeoutContext = null;
      var lastTickerKey = '';
      var finishBannerShown = false;

      var initS = session;
      var homeBg = initS.homeTeam.primary || '#F2541B';
      var awayBg = initS.awayTeam.primary || '#1E5EFF';

      // Build persistent match DOM skeleton ONCE so canvas, ticker scroll,
      // and #km-mount-point are NEVER wiped or reloaded during live play!
      var esc = (NSB.ui && typeof NSB.ui.escapeHtml === 'function')
        ? NSB.ui.escapeHtml
        : function (v) { return String(v === undefined || v === null ? '' : v); };
      activeContainer = container;
      container.innerHTML =
        // TV Broadcast Scoreboard + Quarter Splits
        '<div id="match-scoreboard" class="match-scoreboard">' +
          '<div class="bc-bug-grid">' +
            '<div class="bc-bug-team home" style="background:' + esc(homeBg) + ';">' +
              '<div class="bc-bug-name-wrap">' +
                '<div class="bc-bug-code">' + esc(initS.homeTeam.short) + (initS.playerIsHome ? ' ★' : '') + '</div>' +
                '<div class="bc-bug-sub">' + esc(initS.homeTeam.name) + '</div>' +
              '</div>' +
              '<div id="bc-home-score" class="bc-bug-score">0</div>' +
            '</div>' +
            '<div class="bc-bug-center">' +
              '<div id="bc-clock" class="bc-bug-clock"></div>' +
              '<div id="bc-status" class="bc-bug-status"></div>' +
            '</div>' +
            '<div class="bc-bug-team away" style="background:' + esc(awayBg) + ';">' +
              '<div class="bc-bug-name-wrap" style="text-align:right;">' +
                '<div class="bc-bug-code">' + (!initS.playerIsHome ? '★ ' : '') + esc(initS.awayTeam.short) + '</div>' +
                '<div class="bc-bug-sub">' + esc(initS.awayTeam.name) + '</div>' +
              '</div>' +
              '<div id="bc-away-score" class="bc-bug-score">0</div>' +
            '</div>' +
          '</div>' +
          '<div id="match-quarter-strip"></div>' +
        '</div>' +

        // Final Buzzer CTA Banner right under scoreboard (immediately visible without scrolling!)
        '<div id="match-finish-banner" class="card-dark" style="display:none;border-color:var(--green);padding:10px 12px;margin-bottom:8px;text-align:center;">' +
          '<div id="match-finish-title" style="font-family:var(--font-display);font-size:18px;font-weight:900;color:var(--gold);letter-spacing:0.6px;margin-bottom:6px;"></div>' +
          '<button id="match-finish-btn-top" class="btn btn-green btn-lg btn-block">VER RESUMO FINAL →</button>' +
        '</div>' +

        // Clutch Banner if active
        '<div id="match-clutch-banner" class="clutch-banner" style="display:none;"></div>' +

        // 2D Radar (persistent canvas — never recreated!)
        '<div class="radar-wrap">' +
          '<canvas id="match-radar-canvas" class="radar-canvas" width="336" height="180"></canvas>' +
        '</div>' +

        // Bench Fast-Forward Bar when resting on the bench
        '<div id="match-bench-bar" class="bench-bar" style="display:none;">' +
          '<div>' +
            '<strong>🪑 ESTÁS NO BANCO</strong>' +
            '<span id="match-bench-reason"></span>' +
          '</div>' +
          '<button id="match-sim-bench" class="btn btn-gold btn-sm">⏩ SALTAR ATÉ ENTRAR</button>' +
        '</div>' +

        // Live Broadcast Box Score + Status + Energy Strip
        '<div class="card-dark" style="padding:8px 10px;margin-bottom:8px;">' +
          '<div class="flex-between" style="margin-bottom:6px;gap:6px;">' +
            '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
              '<span id="match-status-pill" class="pill pill-green"></span>' +
              '<span id="match-meta-line" style="font-size:11px;font-weight:700;color:var(--text-light-muted);"></span>' +
            '</div>' +
            '<span id="match-pm" style="font-family:var(--font-display);font-size:14px;font-weight:900;"></span>' +
          '</div>' +
          '<div class="quick-stats-grid">' +
            '<div class="stat-tile"><div id="stat-pts" class="stat-val">0</div><div class="stat-lbl">PTS</div></div>' +
            '<div class="stat-tile"><div id="stat-ast" class="stat-val accent-blue">0</div><div class="stat-lbl">AST</div></div>' +
            '<div class="stat-tile"><div id="stat-def" class="stat-val accent-green">0</div><div class="stat-lbl">REB/DEF</div></div>' +
            '<div class="stat-tile"><div id="stat-rating" class="stat-val">6.0</div><div class="stat-lbl">NOTA</div></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;margin-top:7px;">' +
            '<div style="flex:1;">' +
              '<div class="meter-track" style="height:14px;">' +
                '<div id="match-energy-fill" class="meter-fill" style="width:100%;"></div>' +
                '<div id="match-energy-text" class="energy-bar-text"></div>' +
              '</div>' +
            '</div>' +
            '<button id="match-drink-nrg" class="btn btn-green btn-sm" style="padding:4px 9px;font-size:12px;"></button>' +
          '</div>' +
        '</div>' +

        // Live Intensity + Posture Controls
        '<div id="match-controls-wrap">' +
          '<div class="match-wr-bar">' +
            wrMiniBtn('easy', 'POUPAR', initS.workRate) +
            wrMiniBtn('normal', 'NORMAL', initS.workRate) +
            wrMiniBtn('hard', 'DAR TUDO', initS.workRate) +
          '</div>' +
          '<div class="match-wr-bar" style="margin-top:-4px;">' +
            postureMiniBtn('collective', '🤝 COLETIVO', initS.posture) +
            postureMiniBtn('balanced', '⚖️ EQUIL.', initS.posture) +
            postureMiniBtn('star', '👑 PROTAG.', initS.posture) +
          '</div>' +
        '</div>' +

        // Interactive Halftime Locker Room slot
        '<div id="match-halftime-slot" style="display:none;"></div>' +

        // Interactive Clutch Timeout Overlay slot
        '<div id="match-timeout-slot" style="display:none;"></div>' +

        // Commentary Ticker (persistent scrollable container!)
        '<div class="ticker-box" id="match-ticker"></div>' +

        // Bottom controls bar (speed toggle never re-renders the page!)
        '<div class="flex-between">' +
          '<button id="match-speed-btn" class="btn btn-dark btn-sm"></button>' +
          '<button id="match-finish-btn" class="btn btn-green" style="display:none;">VER RESUMO FINAL →</button>' +
          '<span id="match-moments-pill" class="pill pill-orange"></span>' +
        '</div>' +

        // Persistent Key Moment Overlay mount point
        '<div id="km-mount-point"></div>';

      // Cache stable DOM references
      var scoreboardEl = container.querySelector('#match-scoreboard');
      var homeScoreEl = container.querySelector('#bc-home-score');
      var awayScoreEl = container.querySelector('#bc-away-score');
      var clockEl = container.querySelector('#bc-clock');
      var statusEl = container.querySelector('#bc-status');
      var quarterStripEl = container.querySelector('#match-quarter-strip');
      var clutchBannerEl = container.querySelector('#match-clutch-banner');
      var finishBannerEl = container.querySelector('#match-finish-banner');
      var finishTitleEl = container.querySelector('#match-finish-title');
      var finBtnTop = container.querySelector('#match-finish-btn-top');
      var radarCanvas = container.querySelector('#match-radar-canvas');
      var benchBarEl = container.querySelector('#match-bench-bar');
      var benchReasonEl = container.querySelector('#match-bench-reason');
      var statusPillEl = container.querySelector('#match-status-pill');
      var metaLineEl = container.querySelector('#match-meta-line');
      var pmEl = container.querySelector('#match-pm');
      var statPtsEl = container.querySelector('#stat-pts');
      var statAstEl = container.querySelector('#stat-ast');
      var statDefEl = container.querySelector('#stat-def');
      var statRatingEl = container.querySelector('#stat-rating');
      var energyFillEl = container.querySelector('#match-energy-fill');
      var energyTextEl = container.querySelector('#match-energy-text');
      var nrgBtn = container.querySelector('#match-drink-nrg');
      var controlsWrapEl = container.querySelector('#match-controls-wrap');
      var halftimeSlotEl = container.querySelector('#match-halftime-slot');
      var timeoutSlotEl = container.querySelector('#match-timeout-slot');
      var tickerEl = container.querySelector('#match-ticker');
      var speedBtn = container.querySelector('#match-speed-btn');
      var finBtn = container.querySelector('#match-finish-btn');
      var momentsPillEl = container.querySelector('#match-moments-pill');
      var mountEl = container.querySelector('#km-mount-point');
      var wrBtns = container.querySelectorAll('[data-live-wr]');
      var postureBtns = container.querySelectorAll('[data-live-posture]');

      function startRadarAnim() {
        if (radarRafId) cancelAnimationFrame(radarRafId);
        function raf(ts) {
          if (!session || session.finished) {
            radarRafId = null;
            return;
          }
          if (radarCanvas && !session.activeMoment && NSB.match.radar) {
            NSB.match.radar.draw(radarCanvas, session, ts);
          }
          radarRafId = requestAnimationFrame(raf);
        }
        radarRafId = requestAnimationFrame(raf);
      }

      function renderQuarterStrip(s) {
        var cols = s.quarterScores.home.length;
        var html = '<div class="quarter-strip">';
        for (var i = 0; i < cols; i++) {
          var lbl = i < 4 ? ('Q' + (i + 1)) : ('OT' + (i - 3));
          var active = (i + 1 === s.quarter && !s.finished);
          html +=
            '<div class="q-cell' + (active ? ' active' : '') + '">' +
              '<span class="q-lbl">' + lbl + '</span>' +
              '<span class="q-val">' + s.quarterScores.home[i] + '-' + s.quarterScores.away[i] + '</span>' +
            '</div>';
        }
        html += '</div>';
        return html;
      }

      function updateSpeedBtn() {
        if (!speedBtn) return;
        speedBtn.textContent = fastMode ? 'VELOCIDADE 2x' : 'VELOCIDADE 1x';
        speedBtn.classList.toggle('btn-gold', fastMode);
        speedBtn.classList.toggle('btn-dark', !fastMode);
      }

      function paint() {
        var s = session;
        if (!s) return;
        var st = NSB.core.store.getState();
        var inv = (st && st.player.inventory.consumables) || {};
        var totalDrinks = (inv['nrg-can'] || 0) + (inv['recovery-massage'] || 0) + (inv['protein-shake'] || 0);
        var ratingColor = s.rating >= 7.5 ? '#4ADE80' : (s.rating >= 6.0 ? 'var(--gold)' : '#FCA5A5');
        var energyPct = Math.round(s.energy);
        var energyCol = energyPct >= 50 ? 'var(--green)' : (energyPct >= 25 ? 'var(--gold)' : 'var(--red)');

        var qLabel = s.quarter <= 4 ? ('Q' + s.quarter) : ('OT' + (s.quarter - 4));
        var statusTag = s.getPlayerStatusTag();
        var statusTxt = s.finished
          ? 'FINAL'
          : (isHalftimePause
            ? 'INTERVALO'
            : (isTimeoutPause
              ? 'DESCONTO TEMPO'
              : (s.paused ? 'JOGADA CHAVE' : (s.clutchMode ? '🔥 CLUTCH' : (s.onCourt ? 'EM CAMPO' : 'NO BANCO')))));

        var pmVal = s.stats.plusMinus;
        var pmText = pmVal > 0 ? ('+' + pmVal) : String(pmVal);
        var pmCol = pmVal > 0 ? '#4ADE80' : (pmVal < 0 ? '#FCA5A5' : '#E2E8F0');
        var fgText = s.stats.fgm + '/' + s.stats.fga;

        // Scoreboard
        scoreboardEl.classList.toggle('clutch-active', Boolean(s.clutchMode && !s.finished));
        homeScoreEl.textContent = s.homeScore;
        awayScoreEl.textContent = s.awayScore;
        clockEl.innerHTML =
          (!s.finished && !isHalftimePause && !isTimeoutPause
            ? '<span class="live-pulse-dot' + (s.clutchMode ? ' clutch' : '') + '"></span>'
            : '') +
          '<span>' + qLabel + ' ' + s.clock + '</span>';
        statusEl.innerHTML = statusTxt + ' · <strong style="color:' + ratingColor + ';">★ ' + s.rating.toFixed(1) + '</strong>';
        quarterStripEl.innerHTML = renderQuarterStrip(s);

        // Clutch Banner
        if (s.clutchMode && !s.finished) {
          clutchBannerEl.style.display = '';
          clutchBannerEl.textContent = '🔥 CLUTCH TIME · POSSE A POSSE' + (s.runPoints >= 6 ? ' · PARCIAL ' + s.runPoints + '-0!' : '');
        } else {
          clutchBannerEl.style.display = 'none';
        }

        // Bench Fast-Forward Bar
        if (!s.onCourt && !s.finished && !isHalftimePause && !isTimeoutPause && !s.paused) {
          benchBarEl.style.display = '';
          benchReasonEl.textContent = ' · A recuperar energia (' + (s.fouledOut ? 'Excluído 5F' : (s.role.garbageTimeOnly ? 'À espera de Garbage Time' : 'Rotação ativa')) + ')';
        } else {
          benchBarEl.style.display = 'none';
        }

        // Live Stats & Energy
        statusPillEl.className = 'pill ' + statusTag.cls;
        statusPillEl.textContent = statusTag.label;
        metaLineEl.textContent = 'MIN ' + s.stats.minutes + '\' · FG ' + fgText + ' · ' + s.stats.fouls + 'F';
        pmEl.style.color = pmCol;
        pmEl.textContent = '+/- ' + pmText;
        statPtsEl.textContent = s.stats.points;
        statAstEl.textContent = s.stats.assists;
        statDefEl.textContent = s.stats.rebounds + s.stats.steals + s.stats.blocks;
        statRatingEl.style.color = ratingColor;
        statRatingEl.textContent = s.rating.toFixed(1);
        energyFillEl.style.width = energyPct + '%';
        energyFillEl.style.background = energyCol;
        energyTextEl.textContent = 'ENERGIA ' + energyPct + '%';

        if (!s.finished) {
          nrgBtn.style.display = '';
          nrgBtn.textContent = totalDrinks > 0 ? ('BEBER (x' + totalDrinks + ')') : '+NRG €12';
        } else {
          nrgBtn.style.display = 'none';
        }

        // Live Intensity & Posture controls
        if (!s.finished && !isHalftimePause && !isTimeoutPause) {
          controlsWrapEl.style.display = '';
          wrBtns.forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-live-wr') === s.workRate);
          });
          postureBtns.forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-live-posture') === s.posture);
          });
        } else {
          controlsWrapEl.style.display = 'none';
        }

        // Halftime Locker Room card (only rebuild HTML when toggled on)
        if (isHalftimePause) {
          if (halftimeSlotEl.style.display === 'none') {
            halftimeSlotEl.innerHTML =
              '<div class="card" style="background:#FFF8D6;border-color:var(--border-ink);padding:10px;margin-bottom:10px;">' +
                '<div style="font-family:var(--font-display);font-size:17px;font-weight:900;letter-spacing:0.5px;text-align:center;margin-bottom:3px;">⏸️ BALNEÁRIO · INTERVALO (Q2 → Q3)</div>' +
                '<div style="font-size:11.5px;font-weight:700;text-align:center;margin-bottom:8px;">' +
                  '1.ª Parte: ' + s.stats.minutes + ' min · ' + s.stats.points + ' PTS · ' + s.stats.assists + ' AST · +/- ' + pmText + ' (+' + ((s.energyParams && s.energyParams.halftimeRec) || 3) + '% Energia máx.)' +
                '</div>' +
                '<div style="text-align:center;">' +
                  '<button class="btn btn-primary btn-sm" data-ht-continue>CONTINUAR 3.º QUARTO →</button>' +
                '</div>' +
              '</div>';
            halftimeSlotEl.style.display = '';
          }
        } else {
          if (halftimeSlotEl.style.display !== 'none') {
            halftimeSlotEl.style.display = 'none';
            halftimeSlotEl.innerHTML = '';
          }
        }

        // Clutch Timeout card (only rebuild HTML when toggled on)
        if (isTimeoutPause && timeoutContext) {
          if (timeoutSlotEl.style.display === 'none') {
            timeoutSlotEl.innerHTML =
              '<div class="card-dark" style="border-color:var(--gold);padding:11px;margin-bottom:10px;text-align:center;">' +
                '<div style="font-family:var(--font-display);font-size:18px;font-weight:900;color:var(--gold);margin-bottom:4px;">⏱️ DESCONTO DE TEMPO · ' + timeoutContext.clock + '</div>' +
                '<div style="font-size:12px;font-weight:700;color:#E2E8F0;margin-bottom:9px;">' +
                  esc(timeoutContext.homeShort) + ' ' + timeoutContext.homeScore + ' - ' + timeoutContext.awayScore + ' ' + esc(timeoutContext.awayShort) +
                  ' · O mister entrega-te a decisão da jogada!' +
                '</div>' +
                '<div class="tactic-choice-grid">' +
                  '<button class="btn btn-primary btn-sm" data-to-play="iso">🎯 ISOLAMENTO<br/><small>A bola é minha</small></button>' +
                  '<button class="btn btn-cyan btn-sm" data-to-play="pick_and_roll">🧠 PICK & ROLL<br/><small>Lançar ou Passar</small></button>' +
                  '<button class="btn btn-gold btn-sm" data-to-play="defense_press">🛡️ PRESSÃO DEF.<br/><small>Parar o adversário</small></button>' +
                '</div>' +
              '</div>';
            timeoutSlotEl.style.display = '';
          }
        } else {
          if (timeoutSlotEl.style.display !== 'none') {
            timeoutSlotEl.style.display = 'none';
            timeoutSlotEl.innerHTML = '';
          }
        }

        // Ticker (only re-render when new commentary arrives so scroll isn't reset!)
        var firstLine = s.ticker[0];
        var nextTickerKey = s.ticker.length + ':' + (firstLine ? (firstLine.time + '|' + firstLine.text) : '');
        if (nextTickerKey !== lastTickerKey) {
          lastTickerKey = nextTickerKey;
          tickerEl.innerHTML = s.ticker.map(function (line) {
            return (
              '<div class="ticker-line ' + esc(line.kind) + '">' +
                '<span class="ticker-time">' + esc(line.time) + '</span>' +
                '<span>' + esc(line.text) + '</span>' +
              '</div>'
            );
          }).join('');
        }

        // Bottom & Top Final Summary controls
        updateSpeedBtn();
        if (s.finished) {
          finBtn.style.display = '';
          momentsPillEl.style.display = 'none';
          if (finishBannerEl) {
            finishBannerEl.style.display = '';
            if (finishTitleEl) {
              finishTitleEl.textContent = '🔔 FIM DO JOGO · ' + s.homeTeam.short + ' ' + s.homeScore + ' — ' + s.awayScore + ' ' + s.awayTeam.short;
            }
            if (!finishBannerShown) {
              finishBannerShown = true;
              container.scrollTop = 0;
            }
          }
        } else {
          finBtn.style.display = 'none';
          momentsPillEl.style.display = '';
          momentsPillEl.textContent = 'JOGADAS: ' + s.stats.momentsTotal;
          if (finishBannerEl) finishBannerEl.style.display = 'none';
        }
      }

      // Bind all listeners ONCE on the persistent DOM elements
      wrBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!session || session.finished) return;
          session.setWorkRate(btn.getAttribute('data-live-wr'));
          if (NSB.core.audio) NSB.core.audio.click();
          paint();
        });
      });

      postureBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!session || session.finished) return;
          session.setPosture(btn.getAttribute('data-live-posture'));
          if (NSB.core.audio) NSB.core.audio.click();
          paint();
        });
      });

      var benchSkipBtn = container.querySelector('#match-sim-bench');
      if (benchSkipBtn) {
        benchSkipBtn.addEventListener('click', function () {
          if (!session || session.finished || session.paused || session.onCourt || activeAdapterHandle) return;
          if (NSB.core.audio) NSB.core.audio.click();
          var guard = 0;
          while (session && !session.finished && !session.paused && !session.onCourt && guard < 260) {
            guard += 1;
            var res = session.advanceStep();
            if (res.event === 'halftime') {
              isHalftimePause = true;
              if (timerId) { clearInterval(timerId); timerId = null; }
              break;
            }
            if (res.event === 'timeout') {
              isTimeoutPause = true;
              timeoutContext = res.context;
              if (timerId) { clearInterval(timerId); timerId = null; }
              break;
            }
            if (res.event === 'key_moment') {
              paint();
              triggerKeyMoment(res.context);
              return;
            }
            if (res.event === 'finished') {
              if (timerId) { clearInterval(timerId); timerId = null; }
              break;
            }
          }
          paint();
          if (!isHalftimePause && !isTimeoutPause && !session.finished && !session.paused) {
            restartLoop();
          }
        });
      }

      if (nrgBtn) {
        nrgBtn.addEventListener('click', function () {
          if (session.energy >= 100) {
            NSB.ui.router.toast('Energia já está no máximo (100%)!', 'info');
            return;
          }
          var beforeMatchEnergy = session.energy;
          var res;
          NSB.core.store.update(function (stateObj) {
            res = NSB.systems.career.drinkQuickEnergy(stateObj);
          });
          if (res && res.ok) {
            session.drinkNrgInMatch(res.energyGain || 35, res.fatigueClear || 0);
            var realGain = Math.max(0, Math.round(session.energy - beforeMatchEnergy));
            var msg = '⚡ +' + realGain + '% Energia' + (res.fatigueClear ? ' · -' + res.fatigueClear + ' Fadiga' : '') + '!';
            NSB.ui.router.toast(msg, 'success');
            paint();
          } else if (res) {
            NSB.ui.router.toast(res.msg, 'danger');
          }
        });
      }

      // Event delegation for halftime & timeout choice buttons
      halftimeSlotEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-ht-continue]');
        if (!btn || !session) return;
        isHalftimePause = false;
        session.resumeFromHalftime();
        if (NSB.core.audio) NSB.core.audio.click();
        paint();
        restartLoop();
      });

      timeoutSlotEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-to-play]');
        if (!btn || !session) return;
        var playId = btn.getAttribute('data-to-play');
        isTimeoutPause = false;
        timeoutContext = null;
        session.applyTimeoutChoice(playId);
        if (NSB.core.audio) NSB.core.audio.click();
        paint();
        stepLoop();
        if (session && !session.finished && !session.paused && !timerId) {
          restartLoop();
        }
      });

      if (speedBtn) {
        speedBtn.addEventListener('click', function () {
          fastMode = !fastMode;
          restartLoop();
          updateSpeedBtn();
        });
      }

      if (finBtn) {
        finBtn.addEventListener('click', function () {
          finalizeAndGoPostMatch();
        });
      }

      if (finBtnTop) {
        finBtnTop.addEventListener('click', function () {
          finalizeAndGoPostMatch();
        });
      }

      function triggerKeyMoment(context) {
        if (timerId) {
          clearInterval(timerId);
          timerId = null;
        }
        if (!mountEl) return;
        container.scrollTop = 0;
        container.style.overflowY = 'hidden';

        activeAdapterHandle = NSB.match.keyMomentAdapter.mount(mountEl, context, function (kmResult) {
          activeAdapterHandle = null;
          var res = session.resolveKeyMoment(kmResult);
          if (res.event === 'chain_moment') {
            paint();
            triggerKeyMoment(res.context);
          } else {
            mountEl.innerHTML = '';
            container.style.overflowY = '';
            if (res.event === 'halftime') {
              isHalftimePause = true;
              paint();
            } else if (res.event === 'finished') {
              if (timerId) { clearInterval(timerId); timerId = null; }
              paint();
            } else {
              paint();
              restartLoop();
            }
          }
        });
      }

      function stepLoop() {
        if (!session || session.paused || session.finished || activeAdapterHandle) return;
        var wasOnCourt = session.onCourt;
        var tickResult = session.advanceStep();

        if (tickResult.event === 'halftime') {
          isHalftimePause = true;
          if (timerId) { clearInterval(timerId); timerId = null; }
          paint();
          return;
        }

        if (tickResult.event === 'timeout') {
          isTimeoutPause = true;
          timeoutContext = tickResult.context;
          if (timerId) { clearInterval(timerId); timerId = null; }
          paint();
          return;
        }

        paint();

        if (tickResult.event === 'key_moment') {
          triggerKeyMoment(tickResult.context);
        } else if (tickResult.event === 'finished') {
          if (timerId) { clearInterval(timerId); timerId = null; }
        } else if (wasOnCourt !== session.onCourt) {
          // Adjust speed automatically when stepping on/off the bench!
          restartLoop();
        }
      }

      function restartLoop() {
        if (timerId) clearInterval(timerId);
        if (!session || session.finished || session.paused) return;
        var baseMs = fastMode ? 210 : 420;
        if (!session.onCourt) baseMs = fastMode ? 120 : 210; // Faster simulation while watching from the bench!
        else if (session.clutchMode) baseMs = fastMode ? 320 : 540; // Dramatic slower cadence in Clutch Time!
        timerId = setInterval(stepLoop, baseMs);
      }

      function finalizeAndGoPostMatch() {
        if (!session) return;
        clearTimers();
        var finalRes = session.buildFinalResult();
        session = null;
        NSB.core.store.update(function (st) {
          NSB.systems.career.applyPostMatchCareer(st, finalRes);
        });
        NSB.ui.router.go('postMatch');
      }

      paint();
      startRadarAnim();
      restartLoop();
    }
  };

  function wrMiniBtn(id, label, active) {
    return '<button class="match-wr-btn ' + (active === id ? 'active' : '') + '" data-live-wr="' + id + '">' + label + '</button>';
  }

  function postureMiniBtn(id, label, active) {
    return '<button class="match-wr-btn ' + (active === id ? 'active' : '') + '" style="font-size:11.5px;padding:5px 3px;" data-live-posture="' + id + '">' + label + '</button>';
  }
})(window.NSB);
