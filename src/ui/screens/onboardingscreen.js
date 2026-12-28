(function (NSB) {
  'use strict';

  var SKIN_TONES = [
    { value: '#F5CBA7', label: 'Muito claro' },
    { value: '#E8B892', label: 'Claro' },
    { value: '#C68642', label: 'Médio' },
    { value: '#8D5524', label: 'Escuro' },
    { value: '#5C3824', label: 'Muito escuro' }
  ];
  var BAND_COLORS = [
    { value: '#F2541B', label: 'Laranja' },
    { value: '#FACC15', label: 'Amarela' },
    { value: '#16A34A', label: 'Verde' },
    { value: '#1E5EFF', label: 'Azul' },
    { value: '#DC2626', label: 'Vermelha' },
    { value: '#FFFFFF', label: 'Branca' }
  ];

  var viewMode = 'cover'; // 'cover' | 'create'

  var draft = {
    name: 'Diogo Silva',
    number: 10,
    position: 'PG',
    countryId: 'prt',
    nationality: 'prt',
    teamId: 'prt-3-01',
    schedulePreset: 'compact',
    skin: SKIN_TONES[1].value,
    hair: '#241815',
    band: BAND_COLORS[0].value
  };

  function esc(value) {
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function numOr(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function findById(list, id) {
    if (!Array.isArray(list) || id === undefined || id === null) return null;
    var key = String(id);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id) === key) return list[i];
    }
    return null;
  }

  function resolveClubById(clubId) {
    var club = null;
    if (clubId !== undefined && clubId !== null) {
      if (NSB.data && typeof NSB.data.getTeamById === 'function') {
        club = NSB.data.getTeamById(clubId);
      }
      if (!club && NSB.data && typeof NSB.data.getWorldClub === 'function') {
        club = NSB.data.getWorldClub(clubId);
      }
    }
    if (!club) {
      club = { id: clubId, name: 'Clube', short: 'CLU', rating: 0, primary: '#F2541B' };
    }
    return club;
  }

  function teamPrimary(team) {
    if (team && team.primary) return String(team.primary);
    if (team && team.color) return String(team.color);
    return '#F2541B';
  }

  function countryFlag(country) {
    return country && country.flag ? String(country.flag) : '';
  }

  function countryOptionLabel(country) {
    if (!country) return '';
    var flag = countryFlag(country);
    var name = country.name !== undefined && country.name !== null
      ? String(country.name)
      : (country.id !== undefined && country.id !== null ? String(country.id) : '');
    return flag ? (flag + ' ' + name) : name;
  }

  function renderCountryOptions(countries, selectedId) {
    return countries.map(function (country) {
      var selected = String(country.id) === String(selectedId);
      return '<option value="' + esc(country.id) + '"' + (selected ? ' selected' : '') + '>' +
        esc(countryOptionLabel(country)) +
      '</option>';
    }).join('');
  }

  function renderScheduleCard(value, title, description) {
    var selected = draft.schedulePreset === value;
    return '<button type="button" class="pos-card' + (selected ? ' selected' : '') +
      '" data-schedule="' + value + '" aria-pressed="' + selected + '">' +
        '<div class="pos-name">' + esc(title) + '</div>' +
        '<div class="pos-desc">' + esc(description) + '</div>' +
      '</button>';
  }

  function getActiveNamePackId() {
    var np = NSB.data && NSB.data.namePacks;
    if (np && typeof np.getActivePackId === 'function') {
      try {
        var id = np.getActivePackId();
        if (id !== undefined && id !== null && id !== '') return String(id);
      } catch (err) {}
    }
    return 'safe-default';
  }

  function toggleActiveNamePack() {
    var np = NSB.data && NSB.data.namePacks;
    if (!np) return false;
    var current = getActiveNamePackId();
    var next = current === 'real-names' ? 'safe-default' : 'real-names';
    var methods = [
      'setActivePackId', 'setActivePack', 'setActiveId', 'setPackId',
      'activatePack', 'activatePackId', 'applyPack', 'applyActivePackId',
      'usePack', 'selectPack'
    ];
    for (var i = 0; i < methods.length; i++) {
      if (typeof np[methods[i]] !== 'function') continue;
      try {
        var result = np[methods[i]](next);
        if (result === false) continue;
      } catch (err) {
        continue;
      }
      if (getActiveNamePackId() === next) return true;
    }
    return false;
  }

  function renderNamePackPill() {
    var activeId = getActiveNamePackId();
    var packLabel = activeId === 'real-names'
      ? 'Nomes Reais'
      : (activeId === 'safe-default' ? 'Nomes Seguros' : activeId);
    return (
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">' +
        '<span style="font-size:10.5px;font-weight:700;color:var(--text-muted);">Name Pack ativo</span>' +
        '<button type="button" id="ob-namepack-toggle" class="pill pill-dark" style="border:none;cursor:pointer;font-size:10.5px;" title="Alternar Name Pack">' +
          '🔄 ' + esc(packLabel) + ' · ' + esc(activeId) +
        '</button>' +
      '</div>'
    );
  }

  function renderHero() {
    return '<div class="hero-logo">' +
      '<div class="hero-logo-kicker">CLASSIC NSS EDITION · v2.0.2</div>' +
      '<h1 class="hero-logo-title">NEW STAR <span>BASKET</span></h1>' +
      '<div class="hero-logo-sub">Dos Campos do Bairro à Superliga Elite</div>' +
      '<button type="button" class="stage-btn onboarding-settings" data-action="open-settings">⚙️ Opções</button>' +
    '</div>';
  }

  function bindSettingsTrigger(container) {
    container.querySelectorAll('[data-action="open-settings"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (NSB.core.audio) NSB.core.audio.click();
        if (NSB.ui.modals && NSB.ui.modals.event && NSB.ui.modals.event.openSettings) {
          NSB.ui.modals.event.openSettings();
        }
      });
    });
  }

  function renderSwatches(colors, field) {
    return colors.map(function (color) {
      var selected = draft[field] === color.value;
      return '<button type="button" class="swatch' + (selected ? ' selected' : '') +
        '" aria-label="' + color.label + '" aria-pressed="' + selected + '" style="background:' +
        color.value + ';" data-' + field + '="' + color.value + '"></button>';
    }).join('');
  }

  NSB.ui.screens.onboarding = {
    setView: function (mode) {
      viewMode = mode === 'create' ? 'create' : 'cover';
    },

    render: function (container) {
      var savedState = NSB.core.store.getState();
      var hasSave = Boolean(savedState && savedState.player);

      if (hasSave && viewMode === 'cover') {
        var sp = savedState.player;
        var isWorld = Boolean(typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(savedState));
        var sTeam = resolveClubById(sp.teamId);
        var sDiv = null;
        if (isWorld && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
          sDiv = NSB.data.getWorldDivision(sp.divisionId);
        }
        if (!sDiv && NSB.data && typeof NSB.data.getDivision === 'function') {
          sDiv = NSB.data.getDivision(sp.divisionId);
        }
        var sStars = 0;
        if (NSB.core && typeof NSB.core.getStarRating === 'function') {
          sStars = numOr(NSB.core.getStarRating(savedState), 0);
        }
        var sCountry = (sp.countryId && NSB.data && typeof NSB.data.getCountry === 'function')
          ? NSB.data.getCountry(sp.countryId)
          : null;
        var sFlag = countryFlag(sCountry);
        var sDivName = sDiv && sDiv.shortName !== undefined && sDiv.shortName !== null
          ? String(sDiv.shortName)
          : '';
        var sPos = NSB.data.getPositionLabel
          ? NSB.data.getPositionLabel(sp.position)
          : (sp.position !== undefined && sp.position !== null ? String(sp.position) : '');
        var seasonNumber = numOr(savedState.season && savedState.season.number, 1);
        var seasonRound = numOr(savedState.season && savedState.season.round, 0);
        var seasonFinished = Boolean(savedState.season && savedState.season.finished);
        var playerCash = numOr(sp.cash, 0);
        var teamLine = (sFlag ? esc(sFlag) + ' ' : '') +
          esc(sTeam.name !== undefined && sTeam.name !== null ? sTeam.name : 'Clube') +
          (sDivName ? ' · ' + esc(sDivName) : '') +
          (sPos ? ' · ' + esc(sPos) : '');

        container.innerHTML =
          '<div class="onboarding-wrap cover-wrap">' +
            renderHero() +

            '<div class="card-hardwood">' +
              '<div class="ticket-strip">' +
                '<span class="ticket-stamp">CARREIRA GUARDADA</span>' +
                '<span class="pill pill-dark">ÉPOCA ' + esc(seasonNumber) + '</span>' +
              '</div>' +
              '<div class="ticket-body">' +
                '<div class="flex-gap mb-8">' +
                  NSB.ui.icons.teamCrest(sTeam, 48) +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-family:var(--font-display);font-weight:900;font-size:21px;line-height:1.05;text-transform:uppercase;">' +
                      esc(sp.name !== undefined && sp.name !== null ? sp.name : 'Jogador') +
                      ' <span style="color:var(--orange);">#' + esc(numOr(sp.number, 0)) + '</span>' +
                    '</div>' +
                    '<div style="font-size:12px;color:var(--text-muted);font-weight:700;margin-top:2px;">' +
                      teamLine +
                    '</div>' +
                    '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">' +
                      '<span class="pill pill-gold">★ ' + sStars.toFixed(1) + '</span>' +
                      '<span class="pill pill-green">€' + esc(playerCash) + '</span>' +
                      '<span class="pill pill-cyan">J' + esc(seasonRound + (seasonFinished ? 0 : 1)) + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="ticket-tear"></div>' +
                '<button id="cover-continue-btn" class="btn btn-primary btn-lg btn-block mb-8">' +
                  NSB.ui.icons.svg('play', 16) + '<span>CONTINUAR CARREIRA</span>' +
                '</button>' +
                '<button id="cover-new-btn" class="btn btn-secondary btn-block">NOVA CARREIRA</button>' +
              '</div>' +
            '</div>' +
          '</div>';

        container.querySelector('#cover-continue-btn').addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          NSB.ui.router.go('hub');
        });
        container.querySelector('#cover-new-btn').addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          viewMode = 'create';
          NSB.ui.screens.onboarding.render(container);
        });
        bindSettingsTrigger(container);
        return;
      }

      var countries = (NSB.data && typeof NSB.data.getCountries === 'function')
        ? (NSB.data.getCountries(true) || [])
        : [];
      var selectedCountry = findById(countries, draft.countryId) || countries[0] || null;
      if (selectedCountry) {
        draft.countryId = selectedCountry.id;
      }
      if (!findById(countries, draft.nationality)) {
        draft.nationality = draft.countryId;
      }

      var tier3Id = selectedCountry && selectedCountry.tier3Id ? selectedCountry.tier3Id : null;
      var tier3Div = (tier3Id && NSB.data && typeof NSB.data.getWorldDivision === 'function')
        ? NSB.data.getWorldDivision(tier3Id)
        : null;
      var tier3DivName = tier3Div && tier3Div.name !== undefined && tier3Div.name !== null
        ? String(tier3Div.name)
        : 'Divisão 3';
      var tier3DivId = tier3Div && tier3Div.id !== undefined && tier3Div.id !== null
        ? tier3Div.id
        : tier3Id;
      var clubs = (tier3DivId && NSB.data && typeof NSB.data.getWorldClubsByDivision === 'function')
        ? (NSB.data.getWorldClubsByDivision(tier3DivId) || [])
        : [];

      if (clubs.length) {
        if (!findById(clubs, draft.teamId)) {
          draft.teamId = clubs[0].id;
        }
      } else {
        draft.teamId = '';
      }

      var selectedTeam = findById(clubs, draft.teamId) || clubs[0] || {
        id: draft.teamId,
        name: 'Clube',
        primary: '#F2541B'
      };

      var teamOptions = clubs.map(function (team) {
        var teamName = team.name !== undefined && team.name !== null
          ? String(team.name)
          : (team.id !== undefined && team.id !== null ? String(team.id) : 'Clube');
        var rating = numOr(team.rating, null);
        var ratingText = rating === null ? '—' : String(rating);
        var selected = String(team.id) === String(draft.teamId);
        return '<option value="' + esc(team.id) + '"' + (selected ? ' selected' : '') + '>' +
          esc(teamName + ' (OVR ' + ratingText + ')') +
        '</option>';
      }).join('');

      container.innerHTML =
        '<div class="onboarding-wrap">' +
          renderHero() +

          '<div class="card-hardwood">' +
            '<div class="ticket-strip">' +
              '<span class="ticket-stamp">FICHA DE INSCRIÇÃO</span>' +
              (hasSave
                ? '<button type="button" class="btn btn-secondary btn-sm" id="ob-back-cover" style="padding:2px 8px;font-size:11.5px;">← VOLTAR</button>'
                : '<span class="pill pill-dark">ÉPOCA 1</span>') +
            '</div>' +
            '<div class="ticket-body">' +
              '<div class="flex-between mb-8">' +
                '<div>' +
                  '<div style="font-family:var(--font-display);font-size:18px;font-weight:900;text-transform:uppercase;">Criar Jogador</div>' +
                  '<div style="font-size:11px;color:var(--text-muted);font-weight:600;">Personaliza o teu perfil antes da estreia</div>' +
                '</div>' +
                '<div id="ob-avatar-preview">' +
                  NSB.ui.icons.playerAvatar(
                    { skin: draft.skin, hair: draft.hair, band: draft.band },
                    teamPrimary(selectedTeam),
                    draft.number,
                    48
                  ) +
                '</div>' +
              '</div>' +

              '<div style="display:grid;grid-template-columns:1fr 80px;gap:8px;">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ob-name">Nome</label>' +
                  '<input id="ob-name" class="input-retro" type="text" maxlength="18" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ob-num">N.º</label>' +
                  '<input id="ob-num" class="input-retro" type="number" min="0" max="99" value="' + esc(draft.number) + '" />' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<span class="form-label" id="ob-pos-label">Posição em Campo</span>' +
                '<div class="pos-grid" role="group" aria-labelledby="ob-pos-label">' +
                  NSB.data.POSITIONS.map(function (pos) {
                    var selected = draft.position === pos.id;
                    return (
                      '<button type="button" class="pos-card' + (selected ? ' selected' : '') + '" data-position="' + pos.id + '" aria-pressed="' + selected + '">' +
                        '<div class="pos-code">' + pos.code + '</div>' +
                        '<div class="pos-name">' + pos.name + '</div>' +
                        '<div class="pos-desc">' + pos.shortDesc + '</div>' +
                      '</button>'
                    );
                  }).join('') +
                '</div>' +
              '</div>' +

              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ob-country">País Inicial (Liga)</label>' +
                  '<select id="ob-country" class="input-retro">' +
                    renderCountryOptions(countries, draft.countryId) +
                  '</select>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ob-nationality">Nacionalidade (Seleção)</label>' +
                  '<select id="ob-nationality" class="input-retro">' +
                    renderCountryOptions(countries, draft.nationality) +
                  '</select>' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label class="form-label" for="ob-team">Clube Inicial (' + esc(tier3DivName) + ')</label>' +
                '<select id="ob-team" class="input-retro">' +
                  teamOptions +
                '</select>' +
              '</div>' +

              '<div class="form-group">' +
                '<span class="form-label" id="ob-schedule-label">Calendário da Época</span>' +
                '<div class="pos-grid" role="group" aria-labelledby="ob-schedule-label" style="grid-template-columns:1fr 1fr;gap:8px;">' +
                  renderScheduleCard('compact', 'Compacto Autêntico', '1 volta · Playoffs reais · Padrão') +
                  renderScheduleCard('full', 'Autêntico Completo', '2 voltas · Época completa real') +
                '</div>' +
              '</div>' +

              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">' +
                '<div>' +
                  '<span class="form-label" id="ob-skin-label">Tom de Pele</span>' +
                  '<div class="swatch-row" role="group" aria-labelledby="ob-skin-label">' +
                    renderSwatches(SKIN_TONES, 'skin') +
                  '</div>' +
                '</div>' +
                '<div>' +
                  '<span class="form-label" id="ob-band-label">Fita Retro</span>' +
                  '<div class="swatch-row" role="group" aria-labelledby="ob-band-label">' +
                    renderSwatches(BAND_COLORS, 'band') +
                  '</div>' +
                '</div>' +
              '</div>' +

              renderNamePackPill() +

              '<button id="ob-start-btn" class="btn btn-primary btn-lg btn-block">ASSINAR CONTRATO</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      var backCoverBtn = container.querySelector('#ob-back-cover');
      if (backCoverBtn) {
        backCoverBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          viewMode = 'cover';
          NSB.ui.screens.onboarding.render(container);
        });
      }

      var nameInput = container.querySelector('#ob-name');
      var numberInput = container.querySelector('#ob-num');
      var preview = container.querySelector('#ob-avatar-preview');

      function updateAvatar() {
        if (!preview) return;
        preview.innerHTML = NSB.ui.icons.playerAvatar(
          { skin: draft.skin, hair: draft.hair, band: draft.band },
          teamPrimary(selectedTeam),
          draft.number,
          48
        );
      }

      if (nameInput) {
        nameInput.value = draft.name;
        nameInput.addEventListener('input', function (e) {
          draft.name = e.target.value.replace(/[<>"]/g, '');
        });
      }
      if (numberInput) {
        numberInput.addEventListener('input', function (e) {
          draft.number = NSB.core.clamp(parseInt(e.target.value, 10) || 0, 0, 99);
          updateAvatar();
        });
        numberInput.addEventListener('change', function () {
          numberInput.value = draft.number;
        });
      }

      var countrySelect = container.querySelector('#ob-country');
      if (countrySelect) {
        countrySelect.addEventListener('change', function (e) {
          if (NSB.core.audio) NSB.core.audio.click();
          var oldCountryId = draft.countryId;
          var newCountryId = e.target.value;
          var newCountry = findById(countries, newCountryId);
          var syncNationality = String(draft.nationality) === String(oldCountryId);
          draft.countryId = newCountryId || (newCountry ? newCountry.id : '');
          if (syncNationality) {
            draft.nationality = draft.countryId;
          }
          if (newCountry && newCountry.tier3Id && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
            var newTier3Div = NSB.data.getWorldDivision(newCountry.tier3Id);
            var newClubs = (newTier3Div && typeof NSB.data.getWorldClubsByDivision === 'function')
              ? (NSB.data.getWorldClubsByDivision(newTier3Div.id || newCountry.tier3Id) || [])
              : [];
            draft.teamId = newClubs.length ? newClubs[0].id : '';
          } else {
            draft.teamId = '';
          }
          NSB.ui.screens.onboarding.render(container);
        });
      }

      var nationalitySelect = container.querySelector('#ob-nationality');
      if (nationalitySelect) {
        nationalitySelect.addEventListener('change', function (e) {
          draft.nationality = e.target.value;
        });
      }

      var teamSelect = container.querySelector('#ob-team');
      if (teamSelect) {
        teamSelect.addEventListener('change', function (e) {
          draft.teamId = e.target.value;
          selectedTeam = findById(clubs, draft.teamId) || selectedTeam;
          updateAvatar();
        });
      }

      ['position', 'skin', 'band'].forEach(function (field) {
        var buttons = container.querySelectorAll('[data-' + field + ']');
        buttons.forEach(function (btn) {
          btn.addEventListener('click', function () {
            draft[field] = btn.dataset[field];
            buttons.forEach(function (option) {
              var selected = option === btn;
              option.classList.toggle('selected', selected);
              option.setAttribute('aria-pressed', selected);
            });
            updateAvatar();
          });
        });
      });

      var scheduleButtons = container.querySelectorAll('[data-schedule]');
      scheduleButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          draft.schedulePreset = btn.getAttribute('data-schedule') === 'full' ? 'full' : 'compact';
          scheduleButtons.forEach(function (option) {
            var selected = option === btn;
            option.classList.toggle('selected', selected);
            option.setAttribute('aria-pressed', selected);
          });
        });
      });

      var namePackBtn = container.querySelector('#ob-namepack-toggle');
      if (namePackBtn) {
        namePackBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          if (toggleActiveNamePack()) {
            NSB.ui.screens.onboarding.render(container);
            if (NSB.ui.router && typeof NSB.ui.router.toast === 'function') {
              NSB.ui.router.toast('Name Pack atualizado!', 'success');
            }
          } else if (NSB.ui.modals && NSB.ui.modals.event && NSB.ui.modals.event.openSettings) {
            NSB.ui.modals.event.openSettings();
          }
        });
      }

      container.querySelector('#ob-start-btn').addEventListener('click', function () {
        var cleanName = (draft.name || '').trim() || 'Alex Silva';
        var finalCountryId = draft.countryId || (selectedCountry ? selectedCountry.id : 'prt');
        var finalNationality = draft.nationality || finalCountryId;
        var finalTeamId = draft.teamId || (selectedTeam && selectedTeam.id ? selectedTeam.id : '');
        var newState = NSB.core.createCareerState({
          name: cleanName,
          number: draft.number,
          position: draft.position,
          countryId: finalCountryId,
          nationality: finalNationality,
          teamId: finalTeamId,
          schedulePreset: draft.schedulePreset === 'full' ? 'full' : 'compact',
          worldMode: true,
          skin: draft.skin,
          hair: draft.hair,
          band: draft.band
        });
        NSB.core.store.setState(newState);
        viewMode = 'cover';
        NSB.ui.router.go('hub');
        NSB.ui.router.toast('Carreira iniciada! Boa sorte na estreia!', 'success');
      });
      bindSettingsTrigger(container);
    }
  };
})(window.NSB);
