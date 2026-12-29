(function (NSB) {
  'use strict';

  var SUITS = ['♠', '♥', '♦', '♣'];
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SLOT_ICONS = ['🏀', '⚡', '⭐', '🏆', '7️⃣'];

  function drawCard() {
    var r = Math.floor(Math.random() * RANKS.length);
    var s = SUITS[Math.floor(Math.random() * SUITS.length)];
    var rank = RANKS[r];
    var numVal = r === 0 ? 11 : (r >= 9 ? 10 : r + 1);
    var hiLoVal = r === 0 ? 14 : r + 1; // Ace high for Hi-Lo
    return { rank: rank, suit: s, red: s === '♥' || s === '♦', bjVal: numVal, hiLoVal: hiLoVal };
  }

  function bjHandScore(cards) {
    var total = 0;
    var aces = 0;
    cards.forEach(function (c) {
      total += c.bjVal;
      if (c.rank === 'A') aces += 1;
    });
    while (total > 21 && aces > 0) {
      total -= 10;
      aces -= 1;
    }
    return total;
  }

  function renderCardHtml(card, hidden) {
    if (hidden) {
      return '<div class="playing-card card-back"><span>★</span></div>';
    }
    return (
      '<div class="playing-card ' + (card.red ? 'red' : 'black') + '">' +
        '<div class="pc-rank">' + card.rank + '</div>' +
        '<div class="pc-suit">' + card.suit + '</div>' +
      '</div>'
    );
  }

  NSB.ui.modals.casino = {
    open: function (initialGame) {
      var activeGame = initialGame || 'blackjack';
      var bet = 20;

      // Blackjack state
      var bj = { active: false, activeBet: 0, player: [], dealer: [], msg: 'Escolhe a aposta e carrega em DAR CARTAS!' };
      // Slots state
      var slots = { reels: ['🏀', '⭐', '7️⃣'], spinning: false, activeBet: 0, timer: null, msg: '3 iguais = JACKPOT! 2 iguais = 1.5x!' };
      // Hi-Lo state
      var hilo = { active: false, current: drawCard(), pot: 0, streak: 0, msg: 'Aposta e adivinha se a próxima carta é Maior ou Menor!' };

      NSB.ui.router.showModal(function (modalEl, close) {
        function adjustCash(delta, bigWinMsg, countHand) {
          NSB.core.store.update(function (st) {
            st.player.cash = Math.max(0, st.player.cash + delta);
            st.casinoStats.netProfit = (st.casinoStats.netProfit || 0) + delta;
            if (countHand) {
              st.casinoStats.handsPlayed = (st.casinoStats.handsPlayed || 0) + 1;
            }
            if (bigWinMsg) {
              NSB.core.addNews(st, '🎰', bigWinMsg);
            }
          });
        }

        function render() {
          var st = NSB.core.store.getState();
          var cash = st ? st.player.cash : 0;
          var net = st && st.casinoStats ? st.casinoStats.netProfit : 0;
          if (!bj.active && !slots.spinning && !hilo.active && bet > cash && cash >= 10) bet = Math.min(bet, cash);

          var bodyHtml = '';
          if (activeGame === 'blackjack') {
            var pScore = bj.player.length ? bjHandScore(bj.player) : 0;
            var dScore = bj.dealer.length ? (bj.active ? bj.dealer[0].bjVal : bjHandScore(bj.dealer)) : 0;
            bodyHtml =
              '<div class="casino-table">' +
                '<div class="casino-zone-label">BANCA (' + (bj.dealer.length ? dScore : '—') + ')</div>' +
                '<div class="card-row">' +
                  (bj.dealer.length
                    ? bj.dealer.map(function (c, idx) { return renderCardHtml(c, bj.active && idx === 1); }).join('')
                    : '<div class="text-muted" style="color:#94A3B8;font-size:11px;">Aguarda aposta...</div>') +
                '</div>' +
                '<div class="casino-zone-label" style="margin-top:8px;">TUA MÃO (' + (bj.player.length ? pScore : '—') + ')</div>' +
                '<div class="card-row">' +
                  (bj.player.length
                    ? bj.player.map(function (c) { return renderCardHtml(c, false); }).join('')
                    : '<div class="text-muted" style="color:#94A3B8;font-size:11px;">Boa sorte!</div>') +
                '</div>' +
                '<div class="casino-msg">' + bj.msg + '</div>' +
              '</div>' +
              (!bj.active
                ? renderBetBar(cash, bet) +
                  '<button class="btn btn-gold btn-block" id="bj-deal"' + (cash < 10 ? ' disabled' : '') + '>🃏 DAR CARTAS (€' + bet + ')</button>'
                : '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">' +
                    '<button class="btn btn-green btn-sm" id="bj-hit">PEDIR</button>' +
                    '<button class="btn btn-primary btn-sm" id="bj-stand">PARAR</button>' +
                    '<button class="btn btn-gold btn-sm" id="bj-double"' + (cash < (bj.activeBet || bet) || bj.player.length > 2 ? ' disabled' : '') + '>2x DOBRAR</button>' +
                  '</div>');
          } else if (activeGame === 'slots') {
            bodyHtml =
              '<div class="casino-table" style="text-align:center;">' +
                '<div class="slots-machine">' +
                  slots.reels.map(function (ic) { return '<div class="slot-reel">' + ic + '</div>'; }).join('') +
                '</div>' +
                '<div style="font-size:10px;color:#CBD5E1;margin-top:6px;">7️⃣7️⃣7️⃣ = 15x · 🏆🏆🏆 = 8x · ⭐⭐⭐ = 5x · 2 iguais = 1.5x</div>' +
                '<div class="casino-msg">' + slots.msg + '</div>' +
              '</div>' +
              renderBetBar(cash, bet) +
              '<button class="btn btn-gold btn-block" id="slot-spin"' + (slots.spinning || cash < 10 ? ' disabled' : '') + '>' +
                (slots.spinning ? '🎰 A RODAR...' : '🎰 RODAR SLOTS (€' + bet + ')') +
              '</button>';
          } else {
            bodyHtml =
              '<div class="casino-table" style="text-align:center;">' +
                '<div class="casino-zone-label">CARTA ATUAL · SÉRIE: ' + hilo.streak + ' · POTE: €' + hilo.pot + '</div>' +
                '<div class="card-row" style="justify-content:center;margin:8px 0;">' +
                  renderCardHtml(hilo.current, false) +
                '</div>' +
                '<div class="casino-msg">' + hilo.msg + '</div>' +
              '</div>' +
              (!hilo.active
                ? renderBetBar(cash, bet) +
                  '<button class="btn btn-gold btn-block" id="hilo-start"' + (cash < 10 ? ' disabled' : '') + '>🔺 INICIAR MAIOR/MENOR (€' + bet + ')</button>'
                : '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
                    '<button class="btn btn-green" id="hilo-hi"' + (hilo.current.hiLoVal >= 14 ? ' disabled' : '') + '>⬆️ MAIOR</button>' +
                    '<button class="btn btn-red" id="hilo-lo"' + (hilo.current.hiLoVal <= 2 ? ' disabled' : '') + '>⬇️ MENOR</button>' +
                  '</div>' +
                  '<button class="btn btn-gold btn-block btn-sm" id="hilo-cashout"' + (hilo.streak === 0 ? ' disabled' : '') + '>💶 RECOLHER €' + hilo.pot + '</button>');
          }

          var closeLabel = bj.active
            ? 'SAIR (PERDES €' + bj.activeBet + ')'
            : (hilo.active && hilo.streak === 0
              ? 'SAIR (PERDES €' + hilo.pot + ')'
              : (hilo.active && hilo.streak > 0
                ? 'RECOLHER €' + hilo.pot + ' & SAIR'
                : 'SAIR DO CASINO'));

          modalEl.innerHTML =
            '<div class="modal-banner">🎰 CASINO RETRO NSS · SALDO €' + cash + '</div>' +
            '<div class="flex-between" style="font-size:11px;margin-bottom:8px;">' +
              '<span class="text-muted">Lucro Histórico Casino:</span>' +
              '<span class="pill ' + (net >= 0 ? 'pill-green' : 'pill-red') + '">' + (net >= 0 ? '+€' : '-€') + Math.abs(net) + '</span>' +
            '</div>' +
            '<div class="subtabs" style="margin-bottom:8px;">' +
              '<button class="subtab-btn ' + (activeGame === 'blackjack' ? 'active' : '') + '" data-cg="blackjack">🃏 21</button>' +
              '<button class="subtab-btn ' + (activeGame === 'slots' ? 'active' : '') + '" data-cg="slots">🎰 Slots</button>' +
              '<button class="subtab-btn ' + (activeGame === 'hilo' ? 'active' : '') + '" data-cg="hilo">🔺 Hi-Lo</button>' +
            '</div>' +
            bodyHtml +
            '<button class="btn btn-secondary btn-block btn-sm mt-8" id="casino-close">' + closeLabel + '</button>';

          modalEl.querySelector('#casino-close').addEventListener('click', function () {
            if (slots.timer) {
              clearInterval(slots.timer);
              slots.timer = null;
            }
            if (slots.spinning && slots.activeBet > 0) {
              var slotRefund = slots.activeBet;
              slots.spinning = false;
              slots.activeBet = 0;
              NSB.core.store.update(function (st) {
                st.player.cash = Math.max(0, st.player.cash + slotRefund);
                st.casinoStats.netProfit = (st.casinoStats.netProfit || 0) + slotRefund;
                st.casinoStats.handsPlayed = Math.max(0, (st.casinoStats.handsPlayed || 0) - 1);
              });
            }
            // Active Blackjack hands are forfeited on close (no free mulligan exploit)
            if (bj.active) {
              bj.active = false;
              bj.activeBet = 0;
            }
            // Hi-Lo: cash out if player earned a streak; forfeit initial stake if streak === 0
            if (hilo.active) {
              if (hilo.streak > 0 && hilo.pot > 0) {
                adjustCash(hilo.pot, hilo.pot >= 200 ? 'Série incrível no Maior/Menor! Ganhaste €' + hilo.pot + '!' : null);
              }
              hilo.active = false;
              hilo.pot = 0;
              hilo.streak = 0;
            }
            close();
          });

          modalEl.querySelectorAll('[data-cg]').forEach(function (b) {
            b.addEventListener('click', function () {
              if (bj.active || slots.spinning || hilo.active) return;
              activeGame = b.getAttribute('data-cg');
              render();
            });
          });

          modalEl.querySelectorAll('[data-bet]').forEach(function (b) {
            b.addEventListener('click', function () {
              if (bj.active || slots.spinning || hilo.active) return;
              var val = b.getAttribute('data-bet');
              bet = val === 'all' ? Math.max(10, cash) : Math.min(cash, Number(val));
              if (bet < 10) bet = 10;
              if (NSB.core.audio) NSB.core.audio.click();
              render();
            });
          });

          // --- BLACKJACK HANDLERS ---
          var dealBtn = modalEl.querySelector('#bj-deal');
          if (dealBtn) {
            dealBtn.addEventListener('click', function () {
              if (cash < bet || bet < 10) return;
              adjustCash(-bet, null, true);
              bj.player = [drawCard(), drawCard()];
              bj.dealer = [drawCard(), drawCard()];
              bj.active = true;
              bj.activeBet = bet;
              if (NSB.core.audio) NSB.core.audio.cardFlip();
              if (bjHandScore(bj.player) === 21) {
                bj.active = false;
                bj.activeBet = 0;
                var win = Math.round(bet * 2.5);
                adjustCash(win, win >= 200 ? 'BLACKJACK no Casino! Ganhaste €' + win + '!' : null);
                bj.msg = '🔥 BLACKJACK NATURAL!! Ganhaste €' + win + '!';
                if (NSB.core.audio) NSB.core.audio.jackpot();
              } else {
                bj.msg = 'Pede carta ou para!';
              }
              render();
            });
          }

          var hitBtn = modalEl.querySelector('#bj-hit');
          if (hitBtn) {
            hitBtn.addEventListener('click', function () {
              bj.player.push(drawCard());
              if (NSB.core.audio) NSB.core.audio.cardFlip();
              var sc = bjHandScore(bj.player);
              if (sc > 21) {
                var bustStake = bj.activeBet || bet;
                bj.active = false;
                bj.activeBet = 0;
                bj.msg = '💥 REBENTASTE (' + sc + ')! Perdeste €' + bustStake + '.';
                if (NSB.core.audio) NSB.core.audio.miss();
              } else if (sc === 21) {
                finishDealer(false);
                return;
              }
              render();
            });
          }

          var standBtn = modalEl.querySelector('#bj-stand');
          if (standBtn) {
            standBtn.addEventListener('click', function () { finishDealer(false); });
          }

          var dblBtn = modalEl.querySelector('#bj-double');
          if (dblBtn) {
            dblBtn.addEventListener('click', function () {
              var stake = bj.activeBet || bet;
              if (cash < stake) return;
              adjustCash(-stake);
              var doubledStake = stake * 2;
              bj.activeBet = doubledStake;
              bj.player.push(drawCard());
              if (NSB.core.audio) NSB.core.audio.cardFlip();
              if (bjHandScore(bj.player) > 21) {
                bj.active = false;
                bj.activeBet = 0;
                bj.msg = '💥 REBENTASTE ao dobrar! Perdeste €' + doubledStake + '.';
                if (NSB.core.audio) NSB.core.audio.miss();
                render();
              } else {
                finishDealer(true);
              }
            });
          }

          function finishDealer() {
            var stake = bj.activeBet || bet;
            bj.active = false;
            bj.activeBet = 0;
            while (bjHandScore(bj.dealer) < 17) {
              bj.dealer.push(drawCard());
            }
            var ps = bjHandScore(bj.player);
            var ds = bjHandScore(bj.dealer);
            if (ds > 21 || ps > ds) {
              var payout = stake * 2;
              adjustCash(payout, payout >= 250 ? 'Grande noite no Blackjack! Saíste com €' + payout + '!' : null);
              bj.msg = '🏆 GANHASTE! (' + ps + ' vs ' + ds + ') +€' + payout + '!';
              if (NSB.core.audio) NSB.core.audio.cash();
            } else if (ps === ds) {
              adjustCash(stake);
              bj.msg = '🤝 EMPATE (' + ps + ')! Aposta devolvida.';
            } else {
              bj.msg = '❌ A BANCA VENCEU (' + ds + ' vs ' + ps + ').';
              if (NSB.core.audio) NSB.core.audio.miss();
            }
            render();
          }

          // --- SLOTS HANDLER ---
          var spinBtn = modalEl.querySelector('#slot-spin');
          if (spinBtn) {
            spinBtn.addEventListener('click', function () {
              if (slots.spinning || cash < bet || bet < 10) return;
              adjustCash(-bet, null, true);
              slots.spinning = true;
              slots.activeBet = bet;
              slots.msg = 'A rodar rolos...';
              render();

              var ticks = 0;
              slots.timer = setInterval(function () {
                if (!modalEl.isConnected) {
                  clearInterval(slots.timer);
                  slots.timer = null;
                  if (slots.spinning && slots.activeBet > 0) {
                    var extRefund = slots.activeBet;
                    slots.spinning = false;
                    slots.activeBet = 0;
                    NSB.core.store.update(function (st) {
                      st.player.cash = Math.max(0, st.player.cash + extRefund);
                      st.casinoStats.netProfit = (st.casinoStats.netProfit || 0) + extRefund;
                      st.casinoStats.handsPlayed = Math.max(0, (st.casinoStats.handsPlayed || 0) - 1);
                    });
                  }
                  return;
                }
                ticks += 1;
                slots.reels = [
                  SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
                  SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
                  SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)]
                ];
                if (NSB.core.audio) NSB.core.audio.slotTick();
                render();

                if (ticks >= 9) {
                  clearInterval(slots.timer);
                  slots.timer = null;
                  var stake = slots.activeBet || bet;
                  slots.spinning = false;
                  slots.activeBet = 0;
                  var a = slots.reels[0], b = slots.reels[1], c = slots.reels[2];
                  if (a === b && b === c) {
                    var mult = a === '7️⃣' ? 15 : (a === '🏆' ? 8 : (a === '⭐' ? 5 : 4));
                    var win = stake * mult;
                    adjustCash(win, 'JACKPOT NAS SLOTS (' + a + a + a + ')! Ganhaste €' + win + '!');
                    slots.msg = '🔥 JACKPOT ' + mult + 'x!! Ganhaste €' + win + '!!';
                    if (NSB.core.audio) NSB.core.audio.jackpot();
                  } else if (a === b || b === c || a === c) {
                    var smallWin = Math.round(stake * 1.5);
                    adjustCash(smallWin);
                    slots.msg = '✨ PAR! Ganhaste €' + smallWin + '!';
                    if (NSB.core.audio) NSB.core.audio.cash();
                  } else {
                    slots.msg = 'Sem combinação desta vez. Tenta novamente!';
                    if (NSB.core.audio) NSB.core.audio.miss();
                  }
                  render();
                }
              }, 80);
            });
          }

          // --- HI-LO HANDLERS ---
          var hiloStart = modalEl.querySelector('#hilo-start');
          if (hiloStart) {
            hiloStart.addEventListener('click', function () {
              if (cash < bet || bet < 10) return;
              adjustCash(-bet, null, true);
              hilo.active = true;
              hilo.pot = bet;
              hilo.streak = 0;
              hilo.current = drawCard();
              hilo.msg = 'Próxima carta será Maior ou Menor que ' + hilo.current.rank + '?';
              if (NSB.core.audio) NSB.core.audio.cardFlip();
              render();
            });
          }

          function playHiLo(guessHigh) {
            var curVal = hilo.current.hiLoVal;
            var favorable = guessHigh ? (14 - curVal) : (curVal - 2);
            if (favorable <= 0) return;
            var next = drawCard();
            if (NSB.core.audio) NSB.core.audio.cardFlip();
            var won = guessHigh ? (next.hiLoVal > curVal) : (next.hiLoVal < curVal);
            var prevRank = hilo.current.rank;
            hilo.current = next;
            if (won) {
              var mult = Math.max(1.03, Math.min(9.0, (0.95 * 13) / favorable));
              hilo.streak += 1;
              hilo.pot = Math.round(hilo.pot * mult);
              hilo.msg = '✅ Saiu ' + next.rank + next.suit + ' (vs ' + prevRank + ') · ' + mult.toFixed(2) + 'x! Pote: €' + hilo.pot + '!';
              if (NSB.core.audio) NSB.core.audio.cash();
            } else {
              hilo.active = false;
              var tieNote = next.hiLoVal === curVal ? ' (Empate favorece a banca)' : '';
              hilo.msg = '❌ Saiu ' + next.rank + next.suit + ' (vs ' + prevRank + ')' + tieNote + '! Perdeste o pote!';
              hilo.pot = 0;
              hilo.streak = 0;
              if (NSB.core.audio) NSB.core.audio.miss();
            }
            render();
          }

          var hiBtn = modalEl.querySelector('#hilo-hi');
          var loBtn = modalEl.querySelector('#hilo-lo');
          var cashoutBtn = modalEl.querySelector('#hilo-cashout');
          if (hiBtn) hiBtn.addEventListener('click', function () { playHiLo(true); });
          if (loBtn) loBtn.addEventListener('click', function () { playHiLo(false); });
          if (cashoutBtn) {
            cashoutBtn.addEventListener('click', function () {
              if (!hilo.active || hilo.pot <= 0) return;
              var wonPot = hilo.pot;
              adjustCash(wonPot, wonPot >= 200 ? 'Série incrível no Maior/Menor! Ganhaste €' + wonPot + '!' : null);
              hilo.active = false;
              hilo.pot = 0;
              hilo.streak = 0;
              hilo.msg = '💶 Recolheste €' + wonPot + ' para o bolso!';
              if (NSB.core.audio) NSB.core.audio.jackpot();
              render();
            });
          }
        }

        render();
      });
    }
  };

  function renderBetBar(cash, currentBet) {
    var presets = [10, 25, 50, 100];
    return (
      '<div class="bet-preset-row">' +
        presets.map(function (v) {
          return '<button class="btn btn-dark btn-sm ' + (currentBet === v ? 'bet-active' : '') + '" data-bet="' + v + '"' + (cash < v ? ' disabled' : '') + '>€' + v + '</button>';
        }).join('') +
        '<button class="btn btn-red btn-sm" data-bet="all"' + (cash < 10 ? ' disabled' : '') + '>ALL-IN</button>' +
      '</div>'
    );
  }
})(window.NSB);
