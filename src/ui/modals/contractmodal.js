(function (NSB) {
  'use strict';

  NSB.ui.modals.contract = {
    openNegotiation: function (offer, mode, onAccepted, onWalkedAway) {
      // mode: 'season_end' | 'transfer'
      var state = NSB.core.store.getState();
      var team = NSB.data.getTeamById(offer.teamId);
      var div = NSB.data.getDivision(offer.divisionId);
      var agent = NSB.core.getActiveAgent(state);

      var maxPatience = 3 + (agent ? agent.negotiationPatience : 0);
      var patience = maxPatience;

      // Club's hidden max willingness
      var maxWage = Math.round(offer.wage * (1.18 + (agent ? agent.tier * 0.06 : 0)));
      var maxWinBonus = Math.round((offer.winBonus || div.winBonus) * 1.35);
      var maxPointBonus = (offer.pointBonus || 1) + 2 + (agent ? agent.tier : 0);

      var proposal = {
        wage: offer.wage,
        winBonus: offer.winBonus || div.winBonus,
        pointBonus: offer.pointBonus || 1,
        seasons: offer.seasons || 1
      };

      var statusMsg = 'O Presidente do ' + team.name + ' apresentou esta proposta inicial. Podes aceitar já ou negociar melhores condições!';
      var finished = false;
      var collapsed = false;

      NSB.ui.router.showModal(function (modalEl, close) {
        function render() {
          var patienceBars = '';
          for (var i = 0; i < maxPatience; i++) {
            patienceBars += '<span class="patience-pip ' + (i < patience ? 'on' : '') + '"></span>';
          }

          modalEl.innerHTML =
            '<div class="modal-banner">✍️ NEGOCIAÇÃO DE CONTRATO</div>' +
            '<div class="card-dark" style="padding:10px;margin-bottom:10px;">' +
              '<div class="flex-gap">' +
                NSB.ui.icons.teamCrest(team, 42) +
                '<div style="flex:1;">' +
                  '<div style="font-weight:700;font-size:14px;">' + team.name + '</div>' +
                  '<div style="font-size:11px;color:var(--text-light-muted);">' + div.name + ' · ' + offer.note + '</div>' +
                  '<div style="display:flex;align-items:center;gap:6px;margin-top:5px;">' +
                    '<span style="font-size:10px;color:var(--gold);font-weight:700;">PACIÊNCIA:</span>' +
                    '<div class="patience-row">' + patienceBars + '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div style="font-size:12px;background:#FFF8E7;border:2px solid var(--border-ink);border-radius:7px;padding:8px;margin-bottom:10px;line-height:1.35;">' +
              '<strong>Presidente:</strong> "' + statusMsg + '"' +
            '</div>' +

            (!finished
              ? '<div class="neg-row">' +
                  '<span>💶 Salário / Jogo</span>' +
                  '<div class="neg-ctrl">' +
                    '<button class="btn btn-dark btn-sm" data-adj="wage:-5">-</button>' +
                    '<strong>€' + proposal.wage + '</strong>' +
                    '<button class="btn btn-dark btn-sm" data-adj="wage:5">+</button>' +
                  '</div>' +
                '</div>' +
                '<div class="neg-row">' +
                  '<span>🏆 Prémio Vitória</span>' +
                  '<div class="neg-ctrl">' +
                    '<button class="btn btn-dark btn-sm" data-adj="winBonus:-5">-</button>' +
                    '<strong>€' + proposal.winBonus + '</strong>' +
                    '<button class="btn btn-dark btn-sm" data-adj="winBonus:5">+</button>' +
                  '</div>' +
                '</div>' +
                '<div class="neg-row">' +
                  '<span>🎯 Bónus / Ponto</span>' +
                  '<div class="neg-ctrl">' +
                    '<button class="btn btn-dark btn-sm" data-adj="pointBonus:-1">-</button>' +
                    '<strong>€' + proposal.pointBonus + '</strong>' +
                    '<button class="btn btn-dark btn-sm" data-adj="pointBonus:1">+</button>' +
                  '</div>' +
                '</div>' +
                '<div class="neg-row">' +
                  '<span>📅 Duração</span>' +
                  '<div class="neg-ctrl">' +
                    '<button class="btn btn-dark btn-sm" data-adj="seasons:-1">-</button>' +
                    '<strong>' + proposal.seasons + (proposal.seasons === 1 ? ' Época' : ' Épocas') + '</strong>' +
                    '<button class="btn btn-dark btn-sm" data-adj="seasons:1">+</button>' +
                  '</div>' +
                '</div>' +
                (agent ? '<div style="font-size:10px;color:var(--green-dark);font-weight:700;margin:6px 0;">💼 Agente ' + agent.name + ' ativo (+' + agent.negotiationPatience + ' Paciência)!</div>' : '') +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">' +
                  '<button class="btn btn-primary" id="neg-propose">🗣️ PROPOR</button>' +
                  '<button class="btn btn-secondary" id="neg-cancel">RECUSAR</button>' +
                '</div>'
              : (collapsed
                ? '<button class="btn btn-red btn-block" id="neg-done-fail">VOLTAR ÀS PROPOSTAS</button>'
                : '<button class="btn btn-green btn-block" id="neg-done-ok">✍️ ASSINAR & CONTINUAR</button>'));

          modalEl.querySelectorAll('[data-adj]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var parts = btn.getAttribute('data-adj').split(':');
              var key = parts[0];
              var delta = Number(parts[1]);
              if (key === 'wage') proposal.wage = Math.max(15, proposal.wage + delta);
              if (key === 'winBonus') proposal.winBonus = Math.max(0, proposal.winBonus + delta);
              if (key === 'pointBonus') proposal.pointBonus = Math.max(0, proposal.pointBonus + delta);
              if (key === 'seasons') proposal.seasons = NSB.core.clamp(proposal.seasons + delta, 1, 3);
              if (NSB.core.audio) NSB.core.audio.click();
              render();
            });
          });

          var propBtn = modalEl.querySelector('#neg-propose');
          if (propBtn) {
            propBtn.addEventListener('click', function () {
              var wageExcess = Math.max(0, proposal.wage - maxWage);
              var winExcess = Math.max(0, proposal.winBonus - maxWinBonus);
              var ptExcess = Math.max(0, proposal.pointBonus - maxPointBonus);
              var greedScore = wageExcess / 12 + winExcess / 15 + ptExcess * 1.1;

              if (greedScore <= 0.15) {
                finished = true;
                collapsed = false;
                statusMsg = 'Acordo fechado! É um prazer contar contigo no ' + team.name + '!';
                if (NSB.core.audio) NSB.core.audio.jackpot();
              } else {
                var patienceDrop = greedScore > 2.2 ? 2 : 1;
                patience = Math.max(0, patience - patienceDrop);
                if (patience <= 0) {
                  finished = true;
                  collapsed = true;
                  statusMsg = 'Essas exigências são absurdas! Retiramos a proposta da mesa!';
                  if (NSB.core.audio) NSB.core.audio.miss();
                } else {
                  // Club makes a counter-offer nudged toward their max
                  proposal.wage = Math.min(proposal.wage, Math.round((proposal.wage + maxWage) / 2));
                  proposal.winBonus = Math.min(proposal.winBonus, maxWinBonus);
                  proposal.pointBonus = Math.min(proposal.pointBonus, maxPointBonus);
                  statusMsg = 'É um pouco elevado para o nosso orçamento... Que tal estes valores?';
                  if (NSB.core.audio) NSB.core.audio.dilemma();
                }
              }
              render();
            });
          }

          var cancelBtn = modalEl.querySelector('#neg-cancel');
          if (cancelBtn) {
            cancelBtn.addEventListener('click', function () {
              close();
              if (onWalkedAway) onWalkedAway(false);
            });
          }

          var okBtn = modalEl.querySelector('#neg-done-ok');
          if (okBtn) {
            okBtn.addEventListener('click', function () {
              var finalDeal = {
                type: offer.type,
                teamId: offer.teamId,
                divisionId: offer.divisionId,
                wage: proposal.wage,
                winBonus: proposal.winBonus,
                pointBonus: proposal.pointBonus,
                seasons: proposal.seasons
              };
              close();
              if (onAccepted) onAccepted(finalDeal);
            });
          }

          var failBtn = modalEl.querySelector('#neg-done-fail');
          if (failBtn) {
            failBtn.addEventListener('click', function () {
              close();
              if (onWalkedAway) onWalkedAway(true);
            });
          }
        }

        render();
      });
    }
  };
})(window.NSB);
