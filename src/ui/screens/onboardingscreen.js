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
    teamId: 'bairro-alto',
    skin: SKIN_TONES[1].value,
    hair: '#241815',
    band: BAND_COLORS[0].value
  };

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
        var sTeam = NSB.data.getTeamById(sp.teamId);
        var sDiv = NSB.data.getDivision(sp.divisionId);
        var sStars = NSB.core.getStarRating(savedState);
        var sPos = NSB.data.getPositionLabel ? NSB.data.getPositionLabel(sp.position) : sp.position;

        container.innerHTML =
          '<div class="onboarding-wrap cover-wrap">' +
            renderHero() +

            '<div class="card-hardwood">' +
              '<div class="ticket-strip">' +
                '<span class="ticket-stamp">CARREIRA GUARDADA</span>' +
                '<span class="pill pill-dark">ÉPOCA ' + savedState.season.number + '</span>' +
              '</div>' +
              '<div class="ticket-body">' +
                '<div class="flex-gap mb-8">' +
                  NSB.ui.icons.teamCrest(sTeam, 48) +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-family:var(--font-display);font-weight:900;font-size:21px;line-height:1.05;text-transform:uppercase;">' +
                      sp.name + ' <span style="color:var(--orange);">#' + sp.number + '</span>' +
                    '</div>' +
                    '<div style="font-size:12px;color:var(--text-muted);font-weight:700;margin-top:2px;">' +
                      sTeam.name + ' · ' + sDiv.shortName + ' · ' + sPos +
                    '</div>' +
                    '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">' +
                      '<span class="pill pill-gold">★ ' + sStars.toFixed(1) + '</span>' +
                      '<span class="pill pill-green">€' + sp.cash + '</span>' +
                      '<span class="pill pill-cyan">J' + (savedState.season.round + (savedState.season.finished ? 0 : 1)) + '</span>' +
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

      var div3 = NSB.data.getDivision(3);
      var selectedTeam = div3.teams.find(function (t) { return t.id === draft.teamId; }) || div3.teams[0];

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
                    selectedTeam.primary,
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
                  '<input id="ob-num" class="input-retro" type="number" min="0" max="99" value="' + draft.number + '" />' +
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

              '<div class="form-group">' +
                '<label class="form-label" for="ob-team">Clube Inicial (Divisão 3 — Liga Distrital Pro)</label>' +
                '<select id="ob-team" class="input-retro">' +
                  div3.teams.map(function (t) {
                    return '<option value="' + t.id + '"' + (t.id === draft.teamId ? ' selected' : '') + '>' +
                      t.name + ' (OVR ' + t.rating + ')' +
                    '</option>';
                  }).join('') +
                '</select>' +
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
        preview.innerHTML = NSB.ui.icons.playerAvatar(
          { skin: draft.skin, hair: draft.hair, band: draft.band },
          selectedTeam.primary,
          draft.number,
          48
        );
      }

      nameInput.value = draft.name;
      nameInput.addEventListener('input', function (e) {
        draft.name = e.target.value.replace(/[<>"]/g, '');
      });
      numberInput.addEventListener('input', function (e) {
        draft.number = NSB.core.clamp(parseInt(e.target.value, 10) || 0, 0, 99);
        updateAvatar();
      });
      numberInput.addEventListener('change', function () {
        numberInput.value = draft.number;
      });
      container.querySelector('#ob-team').addEventListener('change', function (e) {
        draft.teamId = e.target.value;
        selectedTeam = div3.teams.find(function (team) { return team.id === draft.teamId; });
        updateAvatar();
      });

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

      container.querySelector('#ob-start-btn').addEventListener('click', function () {
        var cleanName = (draft.name || '').trim() || 'Alex Silva';
        var newState = NSB.core.createCareerState({
          name: cleanName,
          number: draft.number,
          position: draft.position,
          teamId: draft.teamId,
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
