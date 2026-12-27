(function (NSB) {
  'use strict';

  NSB.ui.modals.event = {
    openDilemma: function () {
      var state = NSB.core.store.getState();
      var dilemma = NSB.systems.event.getPendingDilemma(state);
      if (!dilemma) return;
      if (NSB.core.audio) NSB.core.audio.dilemma();

      NSB.ui.router.showModal(function (modalEl, close) {
        modalEl.innerHTML =
          '<div class="modal-banner">' + dilemma.emoji + ' DILEMA · ' + dilemma.category + '</div>' +
          (dilemma.customHeaderHtml || '') +
          '<h3 class="card-title mb-8">' + dilemma.title + '</h3>' +
          '<p style="font-size:13px;line-height:1.45;margin:0 0 12px;">' + dilemma.text + '</p>' +
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            dilemma.choices.map(function (c, i) {
              return '<button class="btn btn-secondary btn-block" data-choice="' + i + '" style="text-align:left;justify-content:flex-start;">' + c.label + '</button>';
            }).join('') +
          '</div>';

        modalEl.querySelectorAll('[data-choice]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var idx = Number(btn.getAttribute('data-choice'));
            var outcome;
            NSB.core.store.update(function (st) {
              outcome = NSB.systems.event.resolveDilemma(st, idx);
            });
            if (!outcome) {
              close();
              return;
            }
            if (NSB.core.audio) NSB.core.audio.click();
            var deltasHtml = (outcome.deltas && outcome.deltas.length)
              ? '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:12px;">' +
                  outcome.deltas.map(function (d) {
                    return '<span class="pill ' + (d.good ? 'pill-green' : 'pill-red') + '">' + d.label + '</span>';
                  }).join('') +
                '</div>'
              : '';

            var actionHtml = (outcome.offersRelationship && outcome.offeredGirl && NSB.modules && NSB.modules.romance)
              ? '<div style="display:flex;flex-direction:column;gap:7px;">' +
                  '<button class="btn btn-primary btn-block" id="ev-accept-rel">💘 ACEITAR NAMORAR COM ' + outcome.offeredGirl.name.split(' ')[0].toUpperCase() + '</button>' +
                  '<button class="btn btn-secondary btn-block" id="ev-ok-btn">😎 CONTINUAR SOLTEIRO</button>' +
                '</div>'
              : '<button class="btn btn-primary btn-block" id="ev-ok-btn">CONTINUAR</button>';

            modalEl.innerHTML =
              '<div class="modal-banner">' + (outcome.emoji || dilemma.emoji) + ' ' + (outcome.title || 'RESULTADO') + '</div>' +
              '<p style="font-size:13px;line-height:1.45;margin:0 0 10px;">' + outcome.text + '</p>' +
              deltasHtml +
              actionHtml;

            var okBtn = modalEl.querySelector('#ev-ok-btn');
            if (okBtn) okBtn.addEventListener('click', close);

            var accRelBtn = modalEl.querySelector('#ev-accept-rel');
            if (accRelBtn) {
              accRelBtn.addEventListener('click', function () {
                var startRes;
                NSB.core.store.update(function (st) {
                  startRes = NSB.modules.romance.startDating(st, outcome.offeredGirl, 'De uma noite épica nasceu romance!');
                });
                close();
                if (startRes) NSB.ui.router.toast('💘 ' + startRes.title, 'success');
              });
            }
          });
        });
      });
    },

    openSeasonEnd: function (rejectedIndexes) {
      var rejected = rejectedIndexes || [];
      var state = NSB.core.store.getState();
      var info = NSB.systems.league.getSeasonSummaryAndOffers(state, false);
      var div = NSB.data.getDivision(state.player.divisionId);

      NSB.ui.router.showModal(function (modalEl, close) {
        var headline = info.champion
          ? '🏆 CAMPEÃO DA ' + div.name.toUpperCase() + '!'
          : (info.promoted ? '⬆️ SUBIDA DE DIVISÃO!' : '🏁 FIM DA ÉPOCA ' + state.season.number);

        var remaining = info.offers.filter(function (_, idx) { return rejected.indexOf(idx) === -1; });

        modalEl.innerHTML =
          '<div class="modal-banner">' + headline + '</div>' +
          '<p style="font-size:12px;margin:0 0 10px;">Terminaste em <strong>' + info.rank + '.º lugar</strong> com ' +
            state.player.seasonStats.points + ' PTS e ' + state.player.seasonStats.assists + ' AST. Escolhe uma proposta para <strong>Negociar Contrato</strong>:</p>' +
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            info.offers.map(function (of, i) {
              var isOut = rejected.indexOf(i) !== -1;
              var t = NSB.data.getTeamById(of.teamId);
              var d = NSB.data.getDivision(of.divisionId);
              return (
                '<div class="item-card" style="margin:0;' + (isOut ? 'opacity:0.45;' : '') + '">' +
                  '<div class="item-left">' +
                    NSB.ui.icons.teamCrest(t, 34) +
                    '<div>' +
                      '<div class="item-name">' + t.name + '</div>' +
                      '<div class="item-desc">' + d.name + ' · ' + of.note + '</div>' +
                      '<div class="item-effect">Base: €' + of.wage + '/j · +€' + of.pointBonus + '/PT</div>' +
                    '</div>' +
                  '</div>' +
                  (isOut
                    ? '<span class="pill pill-red">RETIRADA</span>'
                    : '<button class="btn btn-primary btn-sm" data-offer="' + i + '">NEGOCIAR</button>') +
                '</div>'
              );
            }).join('') +
            (remaining.length === 0
              ? '<button class="btn btn-gold btn-block" id="ev-fallback-renew">✍️ ASSINAR RENOVAÇÃO MÍNIMA NO CLUBE</button>'
              : '') +
          '</div>';

        var fbBtn = modalEl.querySelector('#ev-fallback-renew');
        if (fbBtn) {
          fbBtn.addEventListener('click', function () {
            var baseOffer = info.offers[0];
            NSB.core.store.update(function (st) {
              NSB.systems.league.startNextSeason(st, baseOffer);
            });
            close();
            NSB.ui.router.go('hub');
            NSB.ui.router.toast('🏀 Nova época iniciada!', 'success');
          });
        }

        modalEl.querySelectorAll('[data-offer]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var idx = Number(btn.getAttribute('data-offer'));
            var offer = info.offers[idx];
            NSB.ui.modals.contract.openNegotiation(
              offer,
              'season_end',
              function (acceptedDeal) {
                NSB.core.store.update(function (st) {
                  NSB.systems.league.startNextSeason(st, acceptedDeal);
                });
                NSB.ui.router.go('hub');
                NSB.ui.router.toast('✍️ Contrato assinado! Nova época iniciada!', 'success');
              },
              function (collapsed) {
                var nextRej = collapsed ? rejected.concat([idx]) : rejected;
                NSB.ui.modals.event.openSeasonEnd(nextRej);
              }
            );
          });
        });
      });
    },

    openTransferMarket: function () {
      var state = NSB.core.store.getState();
      if (state && state.season && state.season.finished) {
        this.openSeasonEnd();
        return;
      }
      var info = NSB.systems.league.getSeasonSummaryAndOffers(state, true);

      NSB.ui.router.showModal(function (modalEl, close) {
        modalEl.innerHTML =
          '<div class="modal-banner">✈️ MERCADO DE TRANSFERÊNCIAS</div>' +
          '<p style="font-size:12px;margin:0 0 10px;">Estes clubes estão interessados no teu passe! Escolhe um para negociar:</p>' +
          '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">' +
            info.offers.map(function (of, i) {
              var t = NSB.data.getTeamById(of.teamId);
              var d = NSB.data.getDivision(of.divisionId);
              return (
                '<div class="item-card" style="margin:0;">' +
                  '<div class="item-left">' +
                    NSB.ui.icons.teamCrest(t, 34) +
                    '<div>' +
                      '<div class="item-name">' + t.name + '</div>' +
                      '<div class="item-desc">' + d.name + ' · ' + of.note + '</div>' +
                      '<div class="item-effect">Base: €' + of.wage + '/j · +€' + of.pointBonus + '/PT</div>' +
                    '</div>' +
                  '</div>' +
                  '<button class="btn btn-primary btn-sm" data-tr-offer="' + i + '">NEGOCIAR</button>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
          '<button class="btn btn-secondary btn-block btn-sm" id="tr-close">FICAR NO CLUBE ATUAL</button>';

        modalEl.querySelector('#tr-close').addEventListener('click', close);

        modalEl.querySelectorAll('[data-tr-offer]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var offer = info.offers[Number(btn.getAttribute('data-tr-offer'))];
            NSB.ui.modals.contract.openNegotiation(
              offer,
              'transfer',
              function (acceptedDeal) {
                NSB.core.store.update(function (st) {
                  NSB.systems.league.applyMidSeasonTransfer(st, acceptedDeal);
                });
                NSB.ui.router.go('hub');
                NSB.ui.router.toast('✈️ Transferência concluída!', 'success');
              },
              function (collapsed) {
                if (collapsed) {
                  NSB.core.store.update(function (st) {
                    st.player.relations.coach = NSB.core.clamp(st.player.relations.coach - 5, 0, 100);
                  });
                  NSB.ui.router.toast('Negociação falhou! O treinador ficou descontente (-5%).', 'danger');
                }
              }
            );
          });
        });
      });
    },

    openSettings: function () {
      var state = NSB.core.store.getState();
      var isMuted = NSB.core.audio && NSB.core.audio.isMuted();

      var registeredModules = NSB.core.getRegisteredModules ? NSB.core.getRegisteredModules() : [];

      NSB.ui.router.showModal(function (modalEl, close) {
        var modulesHtml = '';
        if (state && registeredModules.length) {
          modulesHtml =
            '<div class="divider"></div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Módulos Extras (Opcionais)</div>' +
            registeredModules.map(function (mod) {
              var on = NSB.core.isModuleEnabled(state, mod.id);
              return (
                '<div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">' +
                  '<button class="btn ' + (on ? 'btn-green' : 'btn-secondary') + ' btn-block btn-sm" data-toggle-mod="' + mod.id + '">' +
                    mod.emoji + ' Módulo ' + mod.name + ': ' + (on ? 'LIGADO ✓' : 'DESLIGADO') +
                  '</button>' +
                  (on
                    ? '<button class="btn btn-primary btn-block btn-sm" data-test-mod="' + mod.id + '">' +
                        mod.emoji + ' Forçar Dilema ' + mod.name + ' (Teste)' +
                      '</button>'
                    : '') +
                '</div>'
              );
            }).join('');
        }

        modalEl.innerHTML =
          '<div class="modal-banner">⚙️ OPÇÕES · NSS EDITION v2.0.2</div>' +
          '<div style="font-size:12px;margin-bottom:10px;">' +
            '<strong>Motor de Jogadas Chave:</strong> <code>' + NSB.match.keyMomentAdapter.mode + '</code><br/>' +
            '<span class="text-muted">Física 2.5D interativa, Taça Nacional, Seleção, Casino, Staff & Módulos Extras.</span>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<button class="btn btn-dark btn-block" id="set-toggle-audio">' + (isMuted ? '🔇 Som Retro: DESLIGADO (Ativar)' : '🔊 Som Retro: LIGADO (Silenciar)') + '</button>' +
            '<div style="display:grid;grid-template-columns:' + (state ? '1fr 1fr' : '1fr') + ';gap:8px;">' +
              (state ? '<button class="btn btn-green btn-block btn-sm" id="set-export-save">📤 Exportar Save (.json)</button>' : '') +
              '<button class="btn btn-cyan btn-block btn-sm" id="set-import-save">📥 Importar Save (.json)</button>' +
            '</div>' +
            '<input type="file" id="set-import-file" accept=".json,application/json" style="display:none;" />' +
            (state
              ? '<button class="btn btn-primary btn-block" id="set-go-home">🏠 Voltar ao Início (Debug)</button>' +
                '<button class="btn btn-gold btn-block" id="set-add-cash">💰 +€500 (Modo Teste)</button>' +
                '<button class="btn btn-cyan btn-block" id="set-trigger-event">⚡ Forçar Dilema Aleatório (Teste)</button>' +
                '<button class="btn btn-secondary btn-block" id="set-repair-save">🔧 Reparar & Guardar Save Atual</button>' +
                modulesHtml +
                '<div class="divider"></div>' +
                '<button class="btn btn-red btn-block" id="set-reset-save">🗑️ Apagar Save / Nova Carreira</button>'
              : '<p class="text-muted text-center">Ainda não tens carreira guardada.</p>') +
            '<button class="btn btn-secondary btn-block" id="set-close">FECHAR</button>' +
          '</div>';

        modalEl.querySelector('#set-close').addEventListener('click', close);
        modalEl.addEventListener('keydown', function (event) {
          if (event.key === 'Escape') close();
        });

        var exportBtn = modalEl.querySelector('#set-export-save');
        if (exportBtn) {
          exportBtn.addEventListener('click', function () {
            var current = NSB.core.store.getState();
            if (!current) return;
            try {
              var safeName = ((current.player && current.player.name) || 'save')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'save';
              var json = JSON.stringify(current, null, 2);
              var blob = new Blob([json], { type: 'application/json' });
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = 'nsb-' + safeName + '-s' + ((current.season && current.season.number) || 1) + '.json';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
              if (NSB.core.audio) NSB.core.audio.click();
              NSB.ui.router.toast('📤 Save exportado (.json)!', 'success');
            } catch (err) {
              console.error('Export save failed:', err);
              NSB.ui.router.toast('Erro ao exportar save.', 'danger');
            }
          });
        }

        var importBtn = modalEl.querySelector('#set-import-save');
        var importFile = modalEl.querySelector('#set-import-file');
        if (importBtn && importFile) {
          importBtn.addEventListener('click', function () {
            if (NSB.core.audio) NSB.core.audio.click();
            importFile.value = '';
            importFile.click();
          });
          importFile.addEventListener('change', function (e) {
            var file = e.target.files && e.target.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function (ev) {
              try {
                var parsed = JSON.parse(String(ev.target.result || ''));
                if (!parsed || typeof parsed !== 'object' || !parsed.player || !parsed.season) {
                  throw new Error('Formato de save inválido');
                }
                if (NSB.core.migrateState) {
                  parsed = NSB.core.migrateState(parsed);
                }
                NSB.core.store.setState(parsed);
                if (NSB.core.audio) NSB.core.audio.levelUp();
                close();
                NSB.ui.router.go('hub');
                NSB.ui.router.toast('📥 Save importado! Bem-vindo, ' + parsed.player.name + '!', 'success');
              } catch (err) {
                console.error('Import save failed:', err);
                NSB.ui.router.toast('Ficheiro inválido. Escolhe um .json do New Star Basket.', 'danger');
              }
            };
            reader.readAsText(file);
          });
        }

        var homeBtn = modalEl.querySelector('#set-go-home');
        if (homeBtn) {
          homeBtn.addEventListener('click', function () {
            if (NSB.core.audio) NSB.core.audio.click();
            close();
            NSB.ui.router.go('hub');
            NSB.ui.router.toast('🏠 Voltou ao Início (Hub).');
          });
        }

        modalEl.querySelectorAll('[data-toggle-mod]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var modId = btn.getAttribute('data-toggle-mod');
            NSB.core.store.update(function (st) {
              var nextVal = !NSB.core.isModuleEnabled(st, modId);
              NSB.core.setModuleEnabled(st, modId, nextVal);
            });
            NSB.ui.modals.event.openSettings();
          });
        });

        modalEl.querySelectorAll('[data-test-mod]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var modId = btn.getAttribute('data-test-mod');
            NSB.core.store.update(function (st) {
              NSB.systems.event.maybeQueueDilemma(st, modId);
            });
            close();
            NSB.ui.modals.event.openDilemma();
          });
        });

        modalEl.querySelector('#set-toggle-audio').addEventListener('click', function () {
          if (NSB.core.audio) {
            var nowMuted = NSB.core.audio.toggleMute();
            var topBtn = document.getElementById('btn-toggle-audio');
            if (topBtn) topBtn.textContent = nowMuted ? '🔇 Som' : '🔊 Som';
            NSB.ui.modals.event.openSettings();
          }
        });

        var cashBtn = modalEl.querySelector('#set-add-cash');
        if (cashBtn) {
          cashBtn.addEventListener('click', function () {
            NSB.core.store.update(function (st) {
              st.player.cash += 500;
              st.player.relations.fans = NSB.core.clamp(st.player.relations.fans + 15, 0, 100);
            });
            NSB.ui.router.toast('💰 +€500 e +15% Adeptos (modo teste)', 'success');
            close();
          });
        }

        var evBtn = modalEl.querySelector('#set-trigger-event');
        if (evBtn) {
          evBtn.addEventListener('click', function () {
            NSB.core.store.update(function (st) {
              NSB.systems.event.maybeQueueDilemma(st, 'core');
            });
            close();
            NSB.ui.modals.event.openDilemma();
          });
        }

        var repairBtn = modalEl.querySelector('#set-repair-save');
        if (repairBtn) {
          repairBtn.addEventListener('click', function () {
            NSB.core.store.update(function (st) {
              NSB.core.migrateState(st);
            });
            close();
            NSB.ui.router.go('hub');
            NSB.ui.router.toast('🔧 Save verificado e reparado com sucesso!', 'success');
          });
        }

        var resetBtn = modalEl.querySelector('#set-reset-save');
        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            NSB.core.store.setState(null);
            close();
            NSB.ui.router.go('onboarding');
            NSB.ui.router.toast('Carreira reiniciada.', 'danger');
          });
        }
      });
    }
  };
})(window.NSB);
