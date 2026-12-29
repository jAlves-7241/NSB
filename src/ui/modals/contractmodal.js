(function (NSB) {
  'use strict';

  function escHtml(value) {
    if (NSB.ui && typeof NSB.ui.escapeHtml === 'function') return NSB.ui.escapeHtml(value);
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  NSB.ui.modals.contract = {
    openNegotiation: function (offer, mode, onAccepted, onWalkedAway) {
      // mode: 'season_end' | 'transfer'
      var state = NSB.core.store.getState();
      var team = NSB.data.getTeamById(offer.teamId);
      var div = NSB.data.getDivision(offer.divisionId);
      var agent = NSB.core.getActiveAgent(state);

      var isEuroLeagueClub = offer.fibaReleaseClause === 'club_priority';
      if (!isEuroLeagueClub && state.world && state.world.euroQualifiers && state.world.euroQualifiers.euroleague) {
        var euroQualifiers = state.world.euroQualifiers.euroleague;
        var targetTeamId = String(offer.teamId);
        var qualifierMatchesTeam = function (entry) {
          if (entry === null || typeof entry === 'undefined') return false;
          if (typeof entry === 'string' || typeof entry === 'number') return String(entry) === targetTeamId;
          if (typeof entry === 'object') {
            var id = entry.teamId !== undefined ? entry.teamId :
              (entry.clubId !== undefined ? entry.clubId : entry.id);
            if (id !== undefined && id !== null && String(id) === targetTeamId) return true;
            var keys = Object.keys(entry);
            for (var i = 0; i < keys.length; i++) {
              var k = keys[i];
              if (k === 'teamId' || k === 'clubId' || k === 'id' || k === 'name' || k === 'divisionId') continue;
              if (entry[k] === true && String(k) === targetTeamId) return true;
              if (entry[k] && typeof entry[k] === 'object' && qualifierMatchesTeam(entry[k])) return true;
            }
          }
          return false;
        };
        if (qualifierMatchesTeam(euroQualifiers)) isEuroLeagueClub = true;
      }
      var clubProposedClause = offer.fibaReleaseClause || (isEuroLeagueClub ? 'club_priority' : 'free');

      var maxPatience = 3 + (agent ? agent.negotiationPatience : 0);
      var patience = maxPatience;

      // Club's hidden max willingness
      var baseWinBonus = (typeof offer.winBonus === 'number' && isFinite(offer.winBonus)) ? offer.winBonus : div.winBonus;
      var basePointBonus = (typeof offer.pointBonus === 'number' && isFinite(offer.pointBonus)) ? offer.pointBonus : 1;
      var maxWage = Math.round(offer.wage * (1.18 + (agent ? agent.tier * 0.06 : 0)));
      var maxWinBonus = Math.round(baseWinBonus * 1.35);
      var maxPointBonus = basePointBonus + 2 + (agent ? agent.tier : 0);

      var proposal = {
        wage: offer.wage,
        winBonus: baseWinBonus,
        pointBonus: basePointBonus,
        seasons: offer.seasons || 1,
        fibaReleaseClause: offer.fibaReleaseClause || (isEuroLeagueClub ? 'club_priority' : 'free')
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
                  '<div style="font-weight:700;font-size:14px;">' + escHtml(team.name) + '</div>' +
                  '<div style="font-size:11px;color:var(--text-light-muted);">' + escHtml(div.name) + ' · ' + escHtml(offer.note) + '</div>' +
                  '<div style="display:flex;align-items:center;gap:6px;margin-top:5px;">' +
                    '<span style="font-size:10px;color:var(--gold);font-weight:700;">PACIÊNCIA:</span>' +
                    '<div class="patience-row">' + patienceBars + '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div style="font-size:12px;background:#FFF8E7;border:2px solid var(--border-ink);border-radius:7px;padding:8px;margin-bottom:10px;line-height:1.35;">' +
              '<strong>Presidente:</strong> "' + escHtml(statusMsg) + '"' +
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
                (isEuroLeagueClub
                  ? '<div class="neg-row">' +
                      '<span>🌍 Cláusula Seleção (FIBA)</span>' +
                      '<div class="neg-ctrl">' +
                        '<button class="btn btn-dark btn-sm" data-adj="fibaReleaseClause:toggle">' +
                          (proposal.fibaReleaseClause === 'club_priority' ? 'Prioridade Clube' : 'Livre (Seleção)') +
                        '</button>' +
                      '</div>' +
                    '</div>'
                  : '') +
                (agent ? '<div style="font-size:10px;color:var(--green-dark);font-weight:700;margin:6px 0;">💼 Agente ' + escHtml(agent.name) + ' ativo (+' + agent.negotiationPatience + ' Paciência)!</div>' : '') +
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
              if (key === 'fibaReleaseClause') {
                proposal.fibaReleaseClause = proposal.fibaReleaseClause === 'club_priority' ? 'free' : 'club_priority';
              }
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
              if (clubProposedClause === 'club_priority' && proposal.fibaReleaseClause === 'free') {
                var clauseCost = 1.2;
                var wageConcession = Math.max(0, offer.wage - proposal.wage);
                var winConcession = Math.max(0, baseWinBonus - proposal.winBonus);
                var ptConcession = Math.max(0, basePointBonus - proposal.pointBonus);
                clauseCost -= wageConcession / 12 + winConcession / 15 + ptConcession * 1.1;
                greedScore += Math.max(0, clauseCost);
              }

              if (greedScore <= 0.15) {
                finished = true;
                collapsed = false;
                statusMsg = 'Acordo fechado! É um prazer contar contigo no ' + team.name + '!';
                if (NSB.core.audio) NSB.core.audio.jackpot();
              } else {
                var patienceDrop = greedScore > 5.0 ? maxPatience : (greedScore > 2.2 ? 2 : 1);
                patience = Math.max(0, patience - patienceDrop);
                if (patience <= 0) {
                  finished = true;
                  collapsed = true;
                  statusMsg = 'Essas exigências são absurdas! Retiramos a proposta da mesa!';
                  if (NSB.core.audio) NSB.core.audio.miss();
                } else {
                  // Club makes a gradual counter-offer instead of immediately revealing its hidden ceiling
                  var stepRatio = greedScore > 2.2 ? 0.25 : 0.45;
                  if (proposal.wage > maxWage) {
                    proposal.wage = Math.min(maxWage, Math.max(offer.wage, Math.round(offer.wage + (maxWage - offer.wage) * stepRatio)));
                  }
                  if (proposal.winBonus > maxWinBonus) {
                    proposal.winBonus = Math.min(maxWinBonus, Math.max(baseWinBonus, Math.round(baseWinBonus + (maxWinBonus - baseWinBonus) * stepRatio)));
                  }
                  if (proposal.pointBonus > maxPointBonus) {
                    proposal.pointBonus = Math.min(maxPointBonus, Math.max(basePointBonus, Math.round(basePointBonus + (maxPointBonus - basePointBonus) * stepRatio)));
                  }
                  if (clubProposedClause === 'club_priority' && proposal.fibaReleaseClause === 'free') {
                    var remClauseCost = 1.2;
                    remClauseCost -= Math.max(0, offer.wage - proposal.wage) / 12;
                    remClauseCost -= Math.max(0, baseWinBonus - proposal.winBonus) / 15;
                    remClauseCost -= Math.max(0, basePointBonus - proposal.pointBonus) * 1.1;
                    if (Math.max(0, remClauseCost) > 0.15) {
                      proposal.fibaReleaseClause = clubProposedClause;
                    }
                  }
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
                countryId: offer.countryId,
                wage: proposal.wage,
                winBonus: proposal.winBonus,
                pointBonus: proposal.pointBonus,
                seasons: proposal.seasons,
                fibaReleaseClause: proposal.fibaReleaseClause
              };
              if (offer.upgradeToWorld !== undefined) finalDeal.upgradeToWorld = offer.upgradeToWorld;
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
