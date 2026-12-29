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

  var AWARD_LABELS = {
    mvp: '🏅 MVP da Liga',
    league_mvp: '🏅 MVP da Liga',
    season_mvp: '🏅 MVP da Liga',
    regular_season_mvp: '🏅 MVP da Liga',
    mvp_da_liga: '🏅 MVP da Liga',
    scoring_champion: '🎯 Melhor Marcador',
    top_scorer: '🎯 Melhor Marcador',
    points_leader: '🎯 Melhor Marcador',
    scorer: '🎯 Melhor Marcador',
    melhor_marcador: '🎯 Melhor Marcador',
    finals_mvp: '👑 MVP das Finais',
    playoff_mvp: '👑 MVP das Finais',
    finalsmvp: '👑 MVP das Finais',
    mvp_das_finais: '👑 MVP das Finais',
    champion: '🏆 Campeão',
    league_champion: '🏆 Campeão',
    all_star: '⭐ All-Star',
    allstar: '⭐ All-Star',
    rookie_of_the_year: '🌟 Revelação do Ano',
    roy: '🌟 Revelação do Ano',
    defensive_player_of_the_year: '🛡️ Melhor Defesa',
    dpoy: '🛡️ Melhor Defesa',
    assists_leader: '🎯 Melhor Assistente',
    rebounds_leader: '💪 Melhor Ressaltador'
  };

  function normalizeAwardKey(value) {
    return String(value === undefined || value === null ? '' : value)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function formatAward(award) {
    if (award === undefined || award === null) return '';
    if (typeof award === 'string') {
      var rawStr = award.trim();
      if (!rawStr) return '';
      var mapped = AWARD_LABELS[normalizeAwardKey(rawStr)];
      if (mapped) return mapped;
      return escHtml(rawStr);
    }
    if (typeof award !== 'object') return '';
    if (award.won === false) return '';

    var rawCandidates = [award.label, award.title, award.name, award.text, award.description, award.id, award.key, award.type, award.code];
    var raw = '';
    for (var i = 0; i < rawCandidates.length; i++) {
      var cand = rawCandidates[i];
      if (typeof cand === 'string' && cand.trim()) {
        raw = cand.trim();
        break;
      }
    }

    var keyCandidates = [award.id, award.key, award.type, award.code, award.slug, award.label, award.title, award.name, award.text];
    for (var j = 0; j < keyCandidates.length; j++) {
      var key = normalizeAwardKey(keyCandidates[j]);
      if (key && AWARD_LABELS[key]) return AWARD_LABELS[key];
    }

    var emoji = '';
    if (typeof award.emoji === 'string' && award.emoji.trim()) emoji = award.emoji.trim();
    else if (typeof award.icon === 'string' && award.icon.trim()) emoji = award.icon.trim();

    if (raw) {
      if (emoji && raw.indexOf(emoji) !== 0) return escHtml(emoji + ' ' + raw);
      return escHtml(raw);
    }
    if (emoji) return escHtml(emoji);
    return '';
  }

  NSB.ui.modals.event = {
    openDilemma: function () {
      var state = NSB.core.store.getState();
      var dilemma = NSB.systems.event.getPendingDilemma(state);
      if (!dilemma) return;
      if (NSB.core.audio) NSB.core.audio.dilemma();

      NSB.ui.router.showModal(function (modalEl, close) {
        modalEl.innerHTML =
          '<div class="modal-banner">' + escHtml(dilemma.emoji) + ' DILEMA · ' + escHtml(dilemma.category) + '</div>' +
          (dilemma.customHeaderHtml || '') +
          '<h3 class="card-title mb-8">' + escHtml(dilemma.title) + '</h3>' +
          '<p style="font-size:13px;line-height:1.45;margin:0 0 12px;">' + escHtml(dilemma.text) + '</p>' +
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            dilemma.choices.map(function (c, i) {
              return '<button class="btn btn-secondary btn-block" data-choice="' + i + '" style="text-align:left;justify-content:flex-start;">' + escHtml(c.label) + '</button>';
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
                    return '<span class="pill ' + (d.good ? 'pill-green' : 'pill-red') + '">' + escHtml(d.label) + '</span>';
                  }).join('') +
                '</div>'
              : '';

            var actionHtml = (outcome.offersRelationship && outcome.offeredGirl && NSB.modules && NSB.modules.romance)
              ? '<div style="display:flex;flex-direction:column;gap:7px;">' +
                  '<button class="btn btn-primary btn-block" id="ev-accept-rel">💘 ACEITAR NAMORAR COM ' + escHtml(String(outcome.offeredGirl.name || '').split(' ')[0].toUpperCase()) + '</button>' +
                  '<button class="btn btn-secondary btn-block" id="ev-ok-btn">😎 CONTINUAR SOLTEIRO</button>' +
                '</div>'
              : '<button class="btn btn-primary btn-block" id="ev-ok-btn">CONTINUAR</button>';

            modalEl.innerHTML =
              '<div class="modal-banner">' + escHtml(outcome.emoji || dilemma.emoji) + ' ' + escHtml(outcome.title || 'RESULTADO') + '</div>' +
              '<p style="font-size:13px;line-height:1.45;margin:0 0 10px;">' + escHtml(outcome.text) + '</p>' +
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

    openSeasonEnd: function (rejectedIndexes, cachedInfo) {
      var rejected = rejectedIndexes || [];
      var state = NSB.core.store.getState();
      var info = cachedInfo || NSB.systems.league.getSeasonSummaryAndOffers(state, false);
      var div = NSB.data.getDivision(state.player.divisionId);

      NSB.ui.router.showModal(function (modalEl, close) {
        var headline = info.champion
          ? '🏆 CAMPEÃO DA ' + escHtml(div.name.toUpperCase()) + '!'
          : (info.promoted ? '⬆️ SUBIDA DE DIVISÃO!' : '🏁 FIM DA ÉPOCA ' + state.season.number);

        var remaining = info.offers.filter(function (_, idx) { return rejected.indexOf(idx) === -1; });

        var awardsList = (state && state.season && Array.isArray(state.season.awards)) ? state.season.awards : [];
        var awardsTexts = [];
        for (var aIdx = 0; aIdx < awardsList.length; aIdx++) {
          var awardTxt = formatAward(awardsList[aIdx]);
          if (awardTxt && awardsTexts.indexOf(awardTxt) === -1) awardsTexts.push(awardTxt);
        }
        var awardsBannerHtml = '';
        if (awardsList.length) {
          awardsBannerHtml =
            '<div style="margin:0 0 10px;padding:8px 10px;border:1.5px solid #7A5600;border-radius:10px;background:linear-gradient(135deg,#FFF8DC,#FFE58A);box-shadow:2px 2px 0 #000;">' +
              '<div style="font-family:var(--font-display);font-weight:900;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;color:#7A5600;margin-bottom:5px;">🏆 Prémios Individuais da Época</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
                (awardsTexts.length
                  ? awardsTexts.map(function (txt) {
                      return '<span class="pill" style="background:#FFD24A;color:#2B1E00;border:1px solid #7A5600;font-weight:800;">' + txt + '</span>';
                    }).join('')
                  : '<span class="pill" style="background:#FFD24A;color:#2B1E00;border:1px solid #7A5600;font-weight:800;">🏅 Prémio da Época</span>') +
              '</div>' +
            '</div>';
        }

        modalEl.innerHTML =
          '<div class="modal-banner">' + headline + '</div>' +
          awardsBannerHtml +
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
                      '<div class="item-name">' + escHtml(t.name) + '</div>' +
                      '<div class="item-desc">' + escHtml(d.name) + ' · ' + escHtml(of.note) + '</div>' +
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
                NSB.ui.modals.event.openSeasonEnd(nextRej, info);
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
                      '<div class="item-name">' + escHtml(t.name) + '</div>' +
                      '<div class="item-desc">' + escHtml(d.name) + ' · ' + escHtml(of.note) + '</div>' +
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
      var namePacks = NSB.data && NSB.data.namePacks;

      function refreshRoute() {
        if (NSB.ui.router.render) {
          NSB.ui.router.render();
        } else {
          NSB.ui.router.go(NSB.ui.router.getRoute ? NSB.ui.router.getRoute() : 'onboarding');
        }
      }

      NSB.ui.router.showModal(function (modalEl, close) {
        var namePacksHtml = '';
        if (namePacks) {
          var packs = namePacks.listPacks();
          var activePackId = namePacks.getActivePackId(state);
          var activePack = null;
          for (var pIdx = 0; pIdx < packs.length; pIdx++) {
            if (packs[pIdx].id === activePackId) {
              activePack = packs[pIdx];
              break;
            }
          }
          var activeSummary = '';
          if (activePack) {
            if (activePack.counts && activePack.counts.clubs > 0) {
              activeSummary = activePack.counts.clubs + ' clubes · ' +
                activePack.counts.divisions + ' divisões · ' +
                activePack.counts.competitions + ' competições';
            } else {
              activeSummary = activePack.description || '';
            }
          }
          var hasCustomPack = packs.some(function (p) { return p.id === 'custom'; });

          namePacksHtml =
            '<div class="divider"></div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Pacotes de Nomes (Europa + FIBA)</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:6px;">' +
              packs.map(function (pack) {
                var isActive = pack.id === activePackId;
                return (
                  '<button class="btn ' + (isActive ? 'btn-green' : 'btn-secondary') + ' btn-block btn-sm" data-select-namepack="' + escHtml(pack.id) + '">' +
                    '🏷️ ' + escHtml(pack.label) + (isActive ? ': ATIVO ✓' : '') +
                  '</button>'
                );
              }).join('') +
            '</div>' +
            (activeSummary
              ? '<div style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">' + escHtml(activeSummary) + '</div>'
              : '') +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
              '<button class="btn btn-dark btn-block btn-sm" id="set-export-namepack">📤 Modelo (.json)</button>' +
              '<button class="btn btn-cyan btn-block btn-sm" id="set-import-namepack">📥 Importar Pack</button>' +
            '</div>' +
            '<input type="file" id="set-import-namepack-file" accept=".json,application/json" style="display:none;" />' +
            (hasCustomPack
              ? '<button class="btn btn-secondary btn-block btn-sm" id="set-clear-namepack">🗑️ Remover Pack Personalizado</button>'
              : '');
        }

        var quickSimHtml = '';
        var hasWorldRules = Boolean(state && (
          (NSB.core.isWorldSave && NSB.core.isWorldSave(state)) ||
          (state.settings && state.settings.scheduleRules)
        ));
        if (hasWorldRules) {
          var scheduleRules = (NSB.core.getScheduleRules ? NSB.core.getScheduleRules(state) : null) ||
            (state.settings && state.settings.scheduleRules) || {};
          var quickSimPolicy = scheduleRules.quickSimPolicy || 'regular_only';
          var quickSimOptions = [
            { id: 'regular_only', label: '🔒 Playoffs/Finais Só Jogáveis (Padrão)' },
            { id: 'all', label: '⏩ Permitir em Todos os Jogos (com aviso)' },
            { id: 'off', label: '⛔ Desativar Simulação' }
          ];
          quickSimHtml =
            '<div class="divider"></div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Simulação Rápida (Quick-Sim)</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">' +
              quickSimOptions.map(function (opt) {
                var active = quickSimPolicy === opt.id;
                return (
                  '<button class="btn ' + (active ? 'btn-green' : 'btn-secondary') + ' btn-block btn-sm" data-quicksim-policy="' + escHtml(opt.id) + '">' +
                    escHtml(opt.label) + (active ? ': ATIVO ✓' : '') +
                  '</button>'
                );
              }).join('') +
            '</div>';
        }

        var modulesHtml = '';
        if (state && registeredModules.length) {
          modulesHtml =
            '<div class="divider"></div>' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Módulos Extras (Opcionais)</div>' +
            registeredModules.map(function (mod) {
              var on = NSB.core.isModuleEnabled(state, mod.id);
              return (
                '<div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">' +
                  '<button class="btn ' + (on ? 'btn-green' : 'btn-secondary') + ' btn-block btn-sm" data-toggle-mod="' + escHtml(mod.id) + '">' +
                    escHtml(mod.emoji) + ' Módulo ' + escHtml(mod.name) + ': ' + (on ? 'LIGADO ✓' : 'DESLIGADO') +
                  '</button>' +
                  (on
                    ? '<button class="btn btn-primary btn-block btn-sm" data-test-mod="' + escHtml(mod.id) + '">' +
                        escHtml(mod.emoji) + ' Forçar Dilema ' + escHtml(mod.name) + ' (Teste)' +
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
            namePacksHtml +
            quickSimHtml +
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
                if (
                  !parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
                  !parsed.player || typeof parsed.player !== 'object' || Array.isArray(parsed.player) ||
                  !parsed.season || typeof parsed.season !== 'object' || Array.isArray(parsed.season)
                ) {
                  throw new Error('Formato de save inválido');
                }
                if (NSB.core.migrateState) {
                  parsed = NSB.core.migrateState(parsed);
                }
                NSB.core.store.setState(parsed);
                if (NSB.core.audio) NSB.core.audio.levelUp();
                close();
                NSB.ui.router.go('hub');
                NSB.ui.router.toast('📥 Save importado! Bem-vindo, ' + (parsed.player.name || 'Jogador') + '!', 'success');
              } catch (err) {
                console.error('Import save failed:', err);
                NSB.ui.router.toast('Ficheiro inválido. Escolhe um .json do New Star Basket.', 'danger');
              }
            };
            reader.readAsText(file);
          });
        }

        modalEl.querySelectorAll('[data-select-namepack]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var packId = btn.getAttribute('data-select-namepack');
            if (state) {
              NSB.core.store.update(function (st) {
                NSB.data.namePacks.setActivePackId(packId, st);
              });
            } else {
              NSB.data.namePacks.setActivePackId(packId);
              refreshRoute();
            }
            if (NSB.core.audio) NSB.core.audio.click();
            NSB.ui.router.toast('🏷️ Pacote de nomes alterado!');
            NSB.ui.modals.event.openSettings();
          });
        });

        modalEl.querySelectorAll('[data-quicksim-policy]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var policy = btn.getAttribute('data-quicksim-policy');
            if (policy !== 'regular_only' && policy !== 'all' && policy !== 'off') return;
            NSB.core.store.update(function (st) {
              if (!st.settings) st.settings = {};
              if (!st.settings.scheduleRules) st.settings.scheduleRules = {};
              st.settings.scheduleRules.quickSimPolicy = policy;
            });
            if (NSB.core.audio) NSB.core.audio.click();
            NSB.ui.router.toast('⏩ Política de Simulação Rápida atualizada!');
            NSB.ui.modals.event.openSettings();
          });
        });

        var namePackExportBtn = modalEl.querySelector('#set-export-namepack');
        if (namePackExportBtn) {
          namePackExportBtn.addEventListener('click', function () {
            try {
              var template = NSB.data.namePacks.exportTemplatePack();
              var blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = 'nsb-namepack-template.json';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
              if (NSB.core.audio) NSB.core.audio.click();
              NSB.ui.router.toast('📤 Modelo de pacote exportado (.json)!', 'success');
            } catch (err) {
              console.error('Export namepack failed:', err);
              NSB.ui.router.toast('Erro ao exportar modelo de pacote.', 'danger');
            }
          });
        }

        var namePackImportBtn = modalEl.querySelector('#set-import-namepack');
        var namePackImportFile = modalEl.querySelector('#set-import-namepack-file');
        if (namePackImportBtn && namePackImportFile) {
          namePackImportBtn.addEventListener('click', function () {
            if (NSB.core.audio) NSB.core.audio.click();
            namePackImportFile.value = '';
            namePackImportFile.click();
          });
          namePackImportFile.addEventListener('change', function (e) {
            var file = e.target.files && e.target.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function (ev) {
              try {
                var text = String(ev.target.result || '');
                var res;
                if (state) {
                  NSB.core.store.update(function (st) {
                    res = NSB.data.namePacks.importCustomPack(text, st);
                  });
                } else {
                  res = NSB.data.namePacks.importCustomPack(text);
                }
                if (res && res.ok === true) {
                  if (!state) refreshRoute();
                  if (NSB.core.audio) NSB.core.audio.levelUp();
                  NSB.ui.router.toast('📥 Pacote personalizado importado (' + res.summary.clubs + ' clubes)!', 'success');
                  NSB.ui.modals.event.openSettings();
                } else {
                  NSB.ui.router.toast((res && res.error) || 'Pacote JSON inválido.', 'danger');
                }
              } catch (err) {
                console.error('Import namepack failed:', err);
                NSB.ui.router.toast('Pacote JSON inválido.', 'danger');
              }
            };
            reader.readAsText(file);
          });
        }

        var clearNamePackBtn = modalEl.querySelector('#set-clear-namepack');
        if (clearNamePackBtn) {
          clearNamePackBtn.addEventListener('click', function () {
            if (state) {
              NSB.core.store.update(function (st) {
                NSB.data.namePacks.clearCustomPack(st);
              });
            } else {
              NSB.data.namePacks.clearCustomPack();
              refreshRoute();
            }
            if (NSB.core.audio) NSB.core.audio.click();
            NSB.ui.router.toast('Pacote personalizado removido.');
            NSB.ui.modals.event.openSettings();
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
