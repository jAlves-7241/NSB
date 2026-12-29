(function (NSB) {
  'use strict';

  function getMod() { return NSB.modules.romance; }
  function getData() { return NSB.modules.romanceData; }

  function esc(value) {
    if (NSB.ui && typeof NSB.ui.escapeHtml === 'function') return NSB.ui.escapeHtml(value);
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Retro NSS-style SVG portrait reflecting each girl's physical description
   * (hair color/style, skin tone, eyes, lipstick, accessories, outfit).
   */
  function girlPortrait(girl, size) {
    var s = size || 54;
    var lk = (girl && girl.look) || {};
    var skin = lk.skinHex || '#F1C6A5';
    var hair = lk.hairHex || '#3B2314';
    var style = lk.hairStyle || 'long_wavy';
    var eyes = lk.eyeHex || '#4A2C18';
    var lip = lk.lipHex || '#D97B8A';
    var outfit = lk.outfitHex || '#EA580C';
    var acc = lk.accessory || 'none';
    var isBad = girl && girl.spectrum >= 65;

    var hairBack = '';
    if (style === 'long_wavy') {
      hairBack = '<path d="M11 19 C9 29 10 38 14 43 L34 43 C38 38 39 29 37 19 C36 8 12 8 11 19 Z" fill="' + hair + '" stroke="#12141A" stroke-width="2"/>';
    } else if (style === 'long_straight') {
      hairBack = '<path d="M12 17 L11 43 L37 43 L36 17 C35 7 13 7 12 17 Z" fill="' + hair + '" stroke="#12141A" stroke-width="2"/>';
    } else if (style === 'curly') {
      hairBack = '<circle cx="13" cy="21" r="6" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
                 '<circle cx="35" cy="21" r="6" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
                 '<circle cx="14" cy="30" r="5.5" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
                 '<circle cx="34" cy="30" r="5.5" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
                 '<ellipse cx="24" cy="17" rx="13" ry="10" fill="' + hair + '" stroke="#12141A" stroke-width="2"/>';
    } else if (style === 'ponytail') {
      hairBack = '<path d="M31 12 C40 12 42 22 39 33 C36 30 35 24 31 18 Z" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
                 '<ellipse cx="24" cy="17" rx="11.5" ry="9" fill="' + hair + '" stroke="#12141A" stroke-width="2"/>';
    } else {
      // bob
      hairBack = '<path d="M12 18 C11 27 13 32 16 33 L32 33 C35 32 37 27 36 18 C35 8 13 8 12 18 Z" fill="' + hair + '" stroke="#12141A" stroke-width="2"/>';
    }

    var accHtml = '';
    if (acc === 'glasses') {
      accHtml = '<rect x="16.2" y="19.2" width="6.5" height="4.5" rx="1.2" fill="rgba(255,255,255,0.22)" stroke="#12141A" stroke-width="1.3"/>' +
                '<rect x="25.3" y="19.2" width="6.5" height="4.5" rx="1.2" fill="rgba(255,255,255,0.22)" stroke="#12141A" stroke-width="1.3"/>' +
                '<line x1="22.7" y1="21.4" x2="25.3" y2="21.4" stroke="#12141A" stroke-width="1.3"/>';
    } else if (acc === 'choker') {
      accHtml = '<rect x="19" y="30.5" width="10" height="2.4" fill="#12141A"/><circle cx="24" cy="31.7" r="1.1" fill="#FACC15"/>';
    } else if (acc === 'hoops') {
      accHtml = '<circle cx="14.5" cy="25.5" r="2.1" fill="none" stroke="#FACC15" stroke-width="1.4"/>' +
                '<circle cx="33.5" cy="25.5" r="2.1" fill="none" stroke="#FACC15" stroke-width="1.4"/>';
    } else if (acc === 'pearls') {
      accHtml = '<circle cx="15.2" cy="25" r="1.3" fill="#FFFFFF" stroke="#12141A" stroke-width="0.7"/>' +
                '<circle cx="32.8" cy="25" r="1.3" fill="#FFFFFF" stroke="#12141A" stroke-width="0.7"/>';
    } else if (acc === 'freckles') {
      accHtml = '<circle cx="18.8" cy="24.2" r="0.6" fill="#A16244"/><circle cx="20.4" cy="24.6" r="0.6" fill="#A16244"/>' +
                '<circle cx="27.6" cy="24.6" r="0.6" fill="#A16244"/><circle cx="29.2" cy="24.2" r="0.6" fill="#A16244"/>';
    }

    var bgCol = isBad ? '#261420' : '#162030';
    var badgeHtml = girl && girl.isMatureActress
      ? '<rect x="29" y="4" width="15" height="10" rx="2" fill="#DC2626" stroke="#12141A" stroke-width="1.2"/>' +
        '<text x="36.5" y="11.5" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="900" font-size="7.5" fill="#FFF">+18</text>'
      : '';

    return (
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48" style="display:block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="2" y="2" width="44" height="44" rx="3" fill="' + bgCol + '" stroke="#12141A" stroke-width="2.5"/>' +
        hairBack +
        // Shoulders & outfit
        '<path d="M11 45 C11 35 16 32.5 24 32.5 C32 32.5 37 35 37 45 Z" fill="' + outfit + '" stroke="#12141A" stroke-width="2"/>' +
        // Neck
        '<rect x="20.5" y="28.5" width="7" height="5" fill="' + skin + '"/>' +
        // Face
        '<rect x="16" y="12.5" width="16" height="17.5" rx="6.5" fill="' + skin + '" stroke="#12141A" stroke-width="1.9"/>' +
        // Bangs / top hair
        '<path d="M15.5 17.5 C16.5 10.5 31.5 10.5 32.5 17.5 C29 14.2 21 14.2 15.5 17.5 Z" fill="' + hair + '" stroke="#12141A" stroke-width="1.4"/>' +
        // Eyes
        '<circle cx="20" cy="21.5" r="1.5" fill="' + eyes + '"/>' +
        '<circle cx="28" cy="21.5" r="1.5" fill="' + eyes + '"/>' +
        '<circle cx="20.4" cy="21.1" r="0.45" fill="#FFFFFF"/>' +
        '<circle cx="28.4" cy="21.1" r="0.45" fill="#FFFFFF"/>' +
        // Lips / smile
        '<path d="M21 26.2 Q24 28.4 27 26.2" stroke="' + lip + '" stroke-width="2.1" fill="none" stroke-linecap="round"/>' +
        accHtml +
        badgeHtml +
      '</svg>'
    );
  }

  function renderSpectrumBar(spectrum) {
    var val = NSB.core.clamp(Number(spectrum) || 0, 0, 100);
    var tier = getMod().getSpectrumTier(val);
    return (
      '<div class="rom-spectrum-wrap">' +
        '<div class="rom-spectrum-labels">' +
          '<span>😇 Good-Girl</span>' +
          '<strong style="color:' + tier.color + ';">' + tier.emoji + ' ' + tier.label + ' (' + val + ')</strong>' +
          '<span>Bad-Girl 😈</span>' +
        '</div>' +
        '<div class="rom-spectrum-track">' +
          '<div class="rom-spectrum-marker" style="left:calc(' + val + '% - 5px);"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderEventGirlBanner(girl) {
    if (!girl) return '';
    var tier = getMod().getSpectrumTier(girl.spectrum);
    return (
      '<div class="rom-event-banner">' +
        girlPortrait(girl, 56) +
        '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
            '<strong style="font-family:var(--font-display);font-size:17px;text-transform:uppercase;line-height:1;">' +
              esc(girl.name) + ' <span style="font-size:13px;color:var(--text-muted);">(' + esc(girl.age) + ')</span>' +
            '</strong>' +
            '<span class="pill ' + tier.pillClass + '">' + tier.emoji + ' ' + tier.label + '</span>' +
          '</div>' +
          '<div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin:2px 0 5px;">' + esc(girl.profession) + '</div>' +
          renderSpectrumBar(girl.spectrum) +
        '</div>' +
      '</div>'
    );
  }

  function showResultModal(res) {
    if (!res) return;
    NSB.ui.router.showModal(function (modalEl, close) {
      var deltasHtml = (res.deltas && res.deltas.length)
        ? '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;">' +
            res.deltas.map(function (d) {
              return '<span class="pill ' + (d.good ? 'pill-green' : 'pill-red') + '">' + esc(d.label) + '</span>';
            }).join('') +
          '</div>'
        : '';

      var pressBadgeHtml = res.pressStatus === 'private'
        ? '<div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:10px;">🔒 Ficou entre quatro paredes — a imprensa não soube de nada.</div>'
        : (res.pressStatus === 'press'
          ? '<div style="font-size:11px;font-weight:800;color:var(--orange-dark);margin-bottom:10px;">📰 Rumor publicado na Gazeta do Basket!</div>'
          : '');

      var offerBtns = '';
      if (res.offersRelationship && res.offeredGirl) {
        offerBtns =
          '<div style="display:flex;flex-direction:column;gap:7px;">' +
            '<button class="btn btn-primary btn-block" id="rom-accept-rel">💘 ACEITAR NAMORAR COM ' + esc(res.offeredGirl.name.split(' ')[0].toUpperCase()) + '</button>' +
            '<button class="btn btn-secondary btn-block" id="rom-decline-rel">😎 "FOI SÓ UMA NOITE!" (Continuar Solteiro)</button>' +
          '</div>';
      } else {
        offerBtns = '<button class="btn btn-primary btn-block" id="rom-ok-btn">CONTINUAR</button>';
      }

      modalEl.innerHTML =
        '<div class="modal-banner">' + (res.emoji || '💘') + ' ' + esc(res.title || 'VIDA AMOROSA') + '</div>' +
        '<p style="font-size:13px;line-height:1.48;margin:0 0 10px;">' + esc(res.text) + '</p>' +
        deltasHtml +
        pressBadgeHtml +
        offerBtns;

      var okBtn = modalEl.querySelector('#rom-ok-btn');
      if (okBtn) okBtn.addEventListener('click', close);

      var accBtn = modalEl.querySelector('#rom-accept-rel');
      if (accBtn) {
        accBtn.addEventListener('click', function () {
          var startRes;
          NSB.core.store.update(function (st) {
            startRes = getMod().startDating(st, res.offeredGirl, 'De uma aventura nasceu paixão!');
          });
          close();
          if (startRes) NSB.ui.router.toast('💘 ' + startRes.title, 'success');
        });
      }

      var decBtn = modalEl.querySelector('#rom-decline-rel');
      if (decBtn) {
        decBtn.addEventListener('click', function () {
          close();
          NSB.ui.router.toast('😎 Mantiveste-te solteiro e livre!', 'success');
        });
      }
    });
  }

  function openSeductionModal(state) {
    var mod = getMod();
    var data = getData();
    var rm = mod.ensureState(state);
    if (!rm || !rm.currentGirl) {
      NSB.ui.router.toast('Precisas de ter namorada para esta opção.', 'danger');
      return;
    }
    var girl = rm.currentGirl;
    var p = state.player;
    var unlocked = Array.isArray(girl.unlockedLightMoves) ? girl.unlockedLightMoves : [];
    var exps = data.BEDROOM_EXPERIMENTS;

    NSB.ui.router.showModal(function (modalEl, close) {
      modalEl.innerHTML =
        '<div class="modal-banner">👙 LINGERIE, FANTASIAS & SEDUÇÃO</div>' +
        '<p style="font-size:12px;margin:0 0 8px;">' +
          'Experiências atrevidas e privadas com <strong>' + esc(girl.name) + '</strong>! Cada uma que desbloqueares (<strong>' + unlocked.length + '/' + exps.length + '</strong>) passa a aparecer na <em>Noite no Quarto (Normal)</em> com ela — sem risco de chantagem!' +
        '</p>' +
        '<button class="btn btn-gold btn-block btn-sm mb-8" data-exp-id="random">🎲 Surpresa — Deixa-a Escolher!</button>' +
        '<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">' +
          exps.map(function (e) {
            var isUnlocked = unlocked.indexOf(e.id) !== -1;
            var cantAfford = p.cash < e.costCash || (e.costEnergy > 0 && p.energy < e.costEnergy + 5);
            return (
              '<button class="btn btn-secondary btn-block' + (cantAfford ? ' btn-unaffordable' : '') + '" data-exp-id="' + e.id + '" style="text-align:left;justify-content:space-between;padding:8px 10px;">' +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="font-size:13.5px;font-weight:900;">' + e.emoji + ' ' + e.title + '</div>' +
                  '<div style="font-family:var(--font-body);font-size:11px;font-weight:600;color:var(--text-muted);text-transform:none;white-space:normal;">' +
                    e.desc + ' (-€' + e.costCash + ', -' + e.costEnergy + '⚡)' +
                  '</div>' +
                '</div>' +
                (isUnlocked
                  ? '<span class="pill pill-green" style="flex-shrink:0;">✓ NO NORMAL</span>'
                  : '<span class="pill pill-gold" style="flex-shrink:0;">✨ DESBLOQ.</span>') +
              '</button>'
            );
          }).join('') +
        '</div>' +
        '<button class="btn btn-dark btn-block btn-sm" id="rom-exp-close">VOLTAR</button>';

      modalEl.querySelector('#rom-exp-close').addEventListener('click', close);
      modalEl.querySelectorAll('[data-exp-id]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var eid = btn.getAttribute('data-exp-id');
          var res;
          NSB.core.store.update(function (s) {
            res = mod.performBedroomExperiment(s, eid);
          });
          close();
          if (res && res.ok) showResultModal(res);
          else if (res) NSB.ui.router.toast(res.msg, 'danger');
        });
      });
    });
  }

  function openBdsmModal(state) {
    var mod = getMod();
    var data = getData();
    var rm = mod.ensureState(state);
    if (!rm || !rm.currentGirl) {
      NSB.ui.router.toast('Precisas de ter namorada para esta opção.', 'danger');
      return;
    }
    var girl = rm.currentGirl;
    mod.ensureGirlProgression(girl);
    var p = state.player;
    var tier = girl.bdsmTier;
    var tierObj = data.BDSM_TIERS[tier] || data.BDSM_TIERS[0];
    var nextTierObj = data.BDSM_TIERS[Math.min(3, tier + 1)];
    var roleObj = data.BDSM_ROLES[girl.bdsmRole] || data.BDSM_ROLES.vanilla;
    var costCash = tier === 0 ? 30 : (tier === 1 ? 40 : (tier === 2 ? 50 : 55));
    var costEnergy = tier === 0 ? 10 : (tier === 1 ? 12 : (tier === 2 ? 14 : 16));
    var cantAfford = p.cash < costCash || p.energy < costEnergy + 5;

    NSB.ui.router.showModal(function (modalEl, close) {
      modalEl.innerHTML =
        '<div class="modal-banner">🖤 BDSM & JOGOS DE PODER · ' + esc(girl.name.split(' ')[0].toUpperCase()) + '</div>' +
        '<div style="background:#161922;color:#FFF;border:2px solid #000;padding:9px 10px;margin-bottom:10px;font-size:12px;">' +
          '<div class="flex-between" style="margin-bottom:4px;">' +
            '<strong>' + tierObj.emoji + ' ' + esc(tierObj.name) + '</strong>' +
            '<span class="pill pill-orange">' + roleObj.emoji + ' ' + esc(roleObj.short) + '</span>' +
          '</div>' +
          '<div style="color:#CBD5E1;font-size:11.5px;margin-bottom:4px;">' + esc(tierObj.desc) + '</div>' +
          '<div style="font-size:11px;color:var(--gold);font-weight:700;">' +
            '🔥 Intimidade: ' + girl.intimacy + '% · Sessões: ' + (girl.bdsmSessions || 0) +
            (girl.safeword ? (' · 🔐 Safeword: ' + esc(girl.safeword)) : '') +
          '</div>' +
          (tier < 3
            ? '<div style="font-size:10.5px;color:#94A3B8;margin-top:3px;">Próximo patamar: <strong>' + esc(nextTierObj.name) + '</strong> (' + esc(nextTierObj.desc) + ')</div>'
            : '<div style="font-size:10.5px;color:#FCA5A5;margin-top:3px;">😈 Patamar máximo atingido com ' + esc(girl.name.split(' ')[0]) + '!</div>') +
        '</div>' +

        '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;margin-bottom:6px;">Escolhe o Sentido da Sessão (-€' + costCash + ', -' + costEnergy + '⚡)</div>' +
        '<div style="display:flex;flex-direction:column;gap:7px;margin-bottom:11px;">' +
          '<button class="btn btn-dark btn-block' + (cantAfford ? ' btn-unaffordable' : '') + '" data-bdsm-role="player_dom" style="text-align:left;justify-content:flex-start;padding:9px 10px;">' +
            '<div>' +
              '<div style="font-size:14px;color:var(--gold);">👑 TU NO COMANDO (DOM)</div>' +
              '<div style="font-family:var(--font-body);font-size:11px;font-weight:600;color:#CBD5E1;text-transform:none;white-space:normal;">Tu ditas as regras, cordas, vendas e castigos — ela entrega-te o controlo total!</div>' +
            '</div>' +
          '</button>' +
          '<button class="btn btn-red btn-block' + (cantAfford ? ' btn-unaffordable' : '') + '" data-bdsm-role="girl_dom" style="text-align:left;justify-content:flex-start;padding:9px 10px;">' +
            '<div>' +
              '<div style="font-size:14px;">👠 ELA NO COMANDO (DOMINATRIX · TU SUB)</div>' +
              '<div style="font-family:var(--font-body);font-size:11px;font-weight:600;color:#FEE2E2;text-transform:none;white-space:normal;">Ela pega na coleira, chicote e saltos altos — manda-te obedecer e deixa marcas!</div>' +
            '</div>' +
          '</button>' +
          '<button class="btn btn-primary btn-block' + (cantAfford ? ' btn-unaffordable' : '') + '" data-bdsm-role="switch" style="text-align:left;justify-content:flex-start;padding:9px 10px;">' +
            '<div>' +
              '<div style="font-size:14px;">🔄 ALTERNAR PODER (SWITCH)</div>' +
              '<div style="font-family:var(--font-body);font-size:11px;font-weight:600;color:#FFEDD5;text-transform:none;white-space:normal;">Guerra pelo controlo: ora mandas tu, ora ajoelhas-te tu — caos máximo!</div>' +
            '</div>' +
          '</button>' +
        '</div>' +

        '<div class="divider"></div>' +
        '<div style="font-family:var(--font-display);font-weight:900;font-size:13px;text-transform:uppercase;margin-bottom:5px;">🎯 Aposta Picante Para o Próximo Jogo (Grátis!)</div>' +
        (girl.activeBet
          ? '<div style="font-size:11.5px;font-weight:700;background:#FFF4EE;border:1.5px solid var(--orange);padding:7px 9px;margin-bottom:10px;">' + esc(girl.activeBet.desc) + '</div>'
          : '<p style="font-size:11.5px;color:var(--text-muted);margin:0 0 6px;">Se jogares bem (atingindo a meta de Nota pedida) cobras o prémio em casa; se falhares, há <strong>sessão de castigo</strong> após o jogo!</p>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;margin-bottom:10px;">' +
              '<button class="btn btn-secondary btn-sm" data-bet-role="player_dom">👑 Aposta Dom</button>' +
              '<button class="btn btn-secondary btn-sm" data-bet-role="girl_dom">👠 Ordem Dela</button>' +
              '<button class="btn btn-secondary btn-sm" data-bet-role="switch">🔄 Switch</button>' +
            '</div>') +

        '<button class="btn btn-secondary btn-block btn-sm" id="rom-bdsm-close">FECHAR</button>';

      modalEl.querySelector('#rom-bdsm-close').addEventListener('click', close);

      modalEl.querySelectorAll('[data-bdsm-role]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var role = btn.getAttribute('data-bdsm-role');
          var res;
          NSB.core.store.update(function (s) {
            res = mod.performBdsmSession(s, role);
          });
          close();
          if (res && res.ok) showResultModal(res);
          else if (res) NSB.ui.router.toast(res.msg, 'danger');
        });
      });

      modalEl.querySelectorAll('[data-bet-role]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var role = btn.getAttribute('data-bet-role');
          var res;
          NSB.core.store.update(function (s) {
            res = mod.setMatchBet(s, role);
          });
          if (res && res.ok) {
            NSB.ui.router.toast(res.msg, 'success');
            openBdsmModal(NSB.core.store.getState());
          } else if (res) {
            NSB.ui.router.toast(res.msg, 'danger');
          }
        });
      });
    });
  }

  function renderLifeTab(container, state) {
    var mod = getMod();
    var data = getData();
    var rm = mod.ensureState(state);
    var p = state.player;
    var html = '';
    var lightTotal = data.BEDROOM_EXPERIMENTS.filter(function (e) { return e.level === 'light'; }).length;

    // Show active next-match buffs/debuffs (e.g., "Mal Consegues Andar -12 Vel") right at the top if any!
    if (Array.isArray(rm.tempModifiers) && rm.tempModifiers.length > 0) {
      html +=
        '<div class="card" style="padding:8px 10px;margin-bottom:10px;border-left:4px solid #EC4899;">' +
          '<div style="font-family:var(--font-display);font-weight:900;font-size:12.5px;text-transform:uppercase;margin-bottom:4px;">⚡ Efeitos Ativos para o Próximo Jogo</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            rm.tempModifiers.map(function (m) {
              return '<span class="pill ' + (m.kind === 'buff' ? 'pill-green' : 'pill-red') + '">' + esc(m.emoji) + ' ' + esc(m.label) + ' (' + esc(m.effectText) + ')</span>';
            }).join('') +
          '</div>' +
        '</div>';
    }

    // =====================================================================
    // CASE A: CURRENTLY DATING SOMEONE
    // =====================================================================
    if (rm.currentGirl) {
      var girl = rm.currentGirl;
      mod.ensureGirlProgression(girl);
      var tier = mod.getSpectrumTier(girl.spectrum);
      var relVal = p.relations.personal;
      var relCol = relVal >= 65 ? 'var(--green)' : (relVal >= 35 ? 'var(--gold-dark)' : 'var(--red)');
      var intVal = girl.intimacy || 0;
      var bdsmTierObj = data.BDSM_TIERS[girl.bdsmTier || 0] || data.BDSM_TIERS[0];
      var bdsmRoleObj = data.BDSM_ROLES[girl.bdsmRole || 'vanilla'] || data.BDSM_ROLES.vanilla;
      var secCount = (girl.secrets && girl.secrets.length) || 0;
      var girlUnlocked = Array.isArray(girl.unlockedLightMoves) ? girl.unlockedLightMoves : [];

      html +=
        '<div class="card-dark rom-girl-hero">' +
          '<div class="flex-gap" style="align-items:flex-start;">' +
            girlPortrait(girl, 66) +
            '<div style="flex:1;min-width:0;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
                '<div style="font-family:var(--font-display);font-weight:900;font-size:21px;color:#FFF;text-transform:uppercase;line-height:1;">' +
                  esc(girl.name) + ' <span style="color:var(--gold);font-size:15px;">' + esc(girl.age) + 'a</span>' +
                '</div>' +
                '<span class="pill ' + tier.pillClass + '">' + tier.emoji + ' ' + tier.label + '</span>' +
              '</div>' +
              '<div style="font-size:12px;color:var(--gold);font-weight:700;margin-top:2px;">' + esc(girl.profession) + '</div>' +
              '<div style="font-size:11.5px;color:var(--text-light-muted);line-height:1.38;margin-top:5px;">' + esc(girl.physicalDesc) + '</div>' +
            '</div>' +
          '</div>' +

          '<div style="margin-top:10px;">' + renderSpectrumBar(girl.spectrum) + '</div>' +

          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px;">' +
            '<div>' +
              '<div class="meter-head" style="color:#E2E8F0;font-size:11px;">' +
                '<span>❤️ Relação</span>' +
                '<strong style="color:' + relCol + ';">' + relVal + '%</strong>' +
              '</div>' +
              '<div class="meter-track"><div class="meter-fill" style="width:' + relVal + '%;background:' + relCol + ';"></div></div>' +
            '</div>' +
            '<div>' +
              '<div class="meter-head" style="color:#E2E8F0;font-size:11px;">' +
                '<span>🔥 Intimidade</span>' +
                '<strong style="color:#F472B6;">' + intVal + '%</strong>' +
              '</div>' +
              '<div class="meter-track"><div class="meter-fill" style="width:' + intVal + '%;background:linear-gradient(90deg,#EC4899,#DC2626);"></div></div>' +
            '</div>' +
          '</div>' +

          (girl.activeBet
            ? '<div style="margin-top:8px;padding:6px 8px;background:rgba(242,84,27,0.18);border-left:3px solid var(--orange);font-size:11px;color:#FED7AA;font-weight:700;">' +
                '🎯 <strong>Aposta Ativa:</strong> ' + esc(girl.activeBet.desc) +
              '</div>'
            : '') +

          '<div class="profile-chip-row">' +
            '<span class="profile-chip" style="border-color:#A855F7;color:#E9D5FF;">' + bdsmRoleObj.emoji + ' ' + esc(bdsmRoleObj.short) + ' · ' + esc(bdsmTierObj.name) + '</span>' +
            (girl.safeword ? '<span class="profile-chip">🔐 ' + esc(girl.safeword) + '</span>' : '') +
            (girl.isMatureActress ? '<span class="profile-chip" style="border-color:#EF4444;color:#FCA5A5;">🎬 Estrela Matura +18</span>' : '') +
            (girlUnlocked.length > 0
              ? '<span class="profile-chip" style="border-color:#4ADE80;color:#86EFAC;">✨ ' + girlUnlocked.length + '/' + lightTotal + ' Truques no Normal</span>'
              : '') +
            (secCount > 0
              ? '<span class="profile-chip" style="border-color:#FACC15;color:#FACC15;">📹 ' + secCount + ' Segredo(s)</span>'
              : '<span class="profile-chip">😇 0 Segredos</span>') +
          '</div>' +
        '</div>';

      // Romantic Side
      var romanticActs = data.DATE_ACTIVITIES.filter(function (a) { return a.side === 'romantic'; });
      var spicyActs = data.DATE_ACTIVITIES.filter(function (a) { return a.side === 'spicy'; });

      html +=
        '<div class="section-header">' +
          '<h2 class="section-title">💕 Lado Romântico & Amoroso</h2>' +
          '<span class="section-tag">Livre · Usa ⚡</span>' +
        '</div>' +
        '<div class="grid-2-responsive mb-8">' +
          romanticActs.map(function (a) { return renderActivityCard(a, p, rm); }).join('') +
        '</div>' +

        '<div class="section-header">' +
          '<h2 class="section-title">🔥 Lado Picante & Loucuras</h2>' +
          '<span class="section-tag">Reação depende do Espectro!</span>' +
        '</div>' +
        '<div class="grid-2-responsive mb-8">' +
          spicyActs.map(function (a) { return renderActivityCard(a, p, rm); }).join('') +
        '</div>' +

        // Relationship Management & Temptation
        '<div class="card">' +
          '<div class="card-title-row">' +
            '<h3 class="card-title">💔 Gestão da Relação & Tentação</h3>' +
            (secCount > 0 ? '<span class="pill pill-red">RISCO CHANTAGEM</span>' : '') +
          '</div>' +
          '<p class="text-muted" style="margin:0 0 8px;">' +
            'Cuidado: terminar mal ou trair uma namorada que tem vídeos/segredos teus pode dar em chantagem nas próximas jornadas!' +
          '</p>' +
          '<div style="display:grid;grid-template-columns:1fr;gap:7px;">' +
            '<button class="btn btn-dark btn-sm btn-block' + (p.cash < 40 || p.energy < 17 ? ' btn-unaffordable' : '') + '" id="rom-cheat-btn">😈 Aventura Secreta / One Night Stand às Escondidas (-€40 · Alto Risco!)</button>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">' +
              '<button class="btn btn-secondary btn-sm" id="rom-breakup-gentle">🤝 Terminar a Bem</button>' +
              '<button class="btn btn-red btn-sm" id="rom-breakup-cold">📱 Acabar por SMS Seca</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else {
      // =====================================================================
      // CASE B: SINGLE — BROWSE GIRLS WITH PHYSICAL DESCRIPTIONS + ONS!
      // =====================================================================
      if (!rm.matchPool || !rm.matchPool.length) {
        mod.refreshDatingPool(state, rm.matchPoolMode || 'balanced');
        if (NSB.core.storage) NSB.core.storage.save(state);
      }

      var curMode = rm.matchPoolMode || 'balanced';
      html +=
        '<div class="section-header">' +
          '<h2 class="section-title">😎 Vida de Solteiro (Sem Compromisso)</h2>' +
          '<span class="section-tag">Livre · Usa ⚡</span>' +
        '</div>' +
        '<div class="grid-2-responsive mb-8">' +
          data.SINGLE_ACTIVITIES.map(function (sa) {
            var dis = p.cash < sa.costCash || (sa.costEnergy > 0 && p.energy < sa.costEnergy + 5);
            var costStr = (sa.costCash > 0 ? '-€' + sa.costCash : 'Grátis') + (sa.costEnergy > 0 ? ' · -' + sa.costEnergy + '⚡' : ' · +Energia');
            return (
              '<div class="item-card">' +
                '<div class="item-left">' +
                  '<div class="item-emoji">' + sa.emoji + '</div>' +
                  '<div>' +
                    '<div class="item-name">' + sa.title + '</div>' +
                    '<div class="item-desc">' + sa.desc + '</div>' +
                    '<div class="item-effect">' + sa.tag + ' · ' + costStr + '</div>' +
                  '</div>' +
                '</div>' +
                '<button class="btn btn-green btn-sm' + (dis ? ' btn-unaffordable' : '') + '" data-rom-single="' + sa.id + '">CURTIR</button>' +
              '</div>'
            );
          }).join('') +
        '</div>' +

        '<div class="card-dark">' +
          '<div class="flex-between mb-8">' +
            '<div>' +
              '<div style="font-family:var(--font-display);font-weight:900;font-size:19px;color:var(--gold);text-transform:uppercase;">💘 BasketMatch & Vida Noturna</div>' +
              '<div style="font-size:11.5px;color:var(--text-light-muted);">Se quiseres conhecer alguém — de Good-Girls fofas até Bad-Girls e Atrizes Maturas!</div>' +
            '</div>' +
            '<span class="pill pill-green">Livre · Usa ⚡</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">' +
            '<button class="btn btn-sm ' + (curMode === 'good' ? 'btn-green' : 'btn-secondary') + '" data-rom-mode="good">😇 Café / Good</button>' +
            '<button class="btn btn-sm ' + (curMode === 'balanced' ? 'btn-gold' : 'btn-secondary') + '" data-rom-mode="balanced">🎭 Mistura</button>' +
            '<button class="btn btn-sm ' + (curMode === 'nightlife' ? 'btn-primary' : 'btn-secondary') + '" data-rom-mode="nightlife">🪩 Noite VIP</button>' +
          '</div>' +
          '<button class="btn btn-dark btn-sm btn-block mt-8" id="rom-reroll-pool" style="border-color:#4B5563;">🔄 Procurar Novas Candidatas (-€10)</button>' +
        '</div>';

      html += '<div class="section-header"><h2 class="section-title">Candidatas Disponíveis</h2><span class="section-tag">Namoro ou One Night Stand</span></div>';

      rm.matchPool.forEach(function (cand) {
        var cTier = mod.getSpectrumTier(cand.spectrum);
        var disabledDate = p.cash < 25 || p.energy < 14;
        var disabledOns = p.cash < 35 || p.energy < 14;

        html +=
          '<div class="card rom-cand-card">' +
            '<div class="flex-gap" style="align-items:flex-start;">' +
              girlPortrait(cand, 62) +
              '<div style="flex:1;min-width:0;">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
                  '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;text-transform:uppercase;line-height:1.05;">' +
                    esc(cand.name) + ' <span style="color:var(--text-muted);font-size:14px;">(' + esc(cand.age) + 'a)</span>' +
                  '</div>' +
                  '<span class="pill ' + cTier.pillClass + '">' + cTier.emoji + ' ' + cTier.label + '</span>' +
                '</div>' +
                '<div style="font-size:11.5px;font-weight:800;color:var(--orange-dark);margin-top:2px;">' + esc(cand.profession) + '</div>' +
                '<p style="font-size:11.5px;line-height:1.38;color:var(--text-dark);margin:5px 0 6px;">' + esc(cand.physicalDesc) + '</p>' +
                renderSpectrumBar(cand.spectrum) +
              '</div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:9px;">' +
              '<button class="btn btn-cyan btn-sm' + (disabledDate ? ' btn-unaffordable' : '') + '" data-rom-approach="' + esc(cand.id) + '" data-rom-intent="date">💘 Namorar (-€25)</button>' +
              '<button class="btn btn-primary btn-sm' + (disabledOns ? ' btn-unaffordable' : '') + '" data-rom-approach="' + esc(cand.id) + '" data-rom-intent="ons">🔥 One Night Stand (-€35)</button>' +
            '</div>' +
          '</div>';
      });
    }

    // =====================================================================
    // ROMANCE STATS & EXES ARCHIVE (BLACKMAIL WATCHLIST!)
    // =====================================================================
    var st = rm.stats;
    html +=
      '<div class="card">' +
        '<div class="card-title-row">' +
          '<h3 class="card-title">📜 Historial Amoroso & Ex-Namoradas</h3>' +
          '<span class="pill pill-dark">' + rm.exes.length + ' EX</span>' +
        '</div>' +
        '<div class="quick-stats-grid" style="margin-bottom:10px;">' +
          '<div class="stat-tile"><div class="stat-val">' + st.romanticDates + '</div><div class="stat-lbl">Românticos</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-orange">' + st.wildNights + '</div><div class="stat-lbl">Loucuras</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-blue">' + st.oneNightStands + '</div><div class="stat-lbl">1-Night</div></div>' +
          '<div class="stat-tile"><div class="stat-val" style="color:var(--red);">' + st.videosRecorded + '</div><div class="stat-lbl">Vídeos 📹</div></div>' +
        '</div>' +
        (rm.exes.length === 0
          ? '<p class="text-muted text-center" style="margin:4px 0 0;">Ainda não tens ex-namoradas no cadastro... aproveita a paz enquanto dura!</p>'
          : rm.exes.slice(0, 5).map(function (ex) {
              var exTier = mod.getSpectrumTier(ex.spectrum);
              var exSec = (ex.secrets && ex.secrets.length) || 0;
              var reasonTxt = ex.reason === 'cheated' ? 'Traição 🚨' : (ex.reason === 'cold' ? 'SMS Seca 📱' : (ex.reason === 'neglect' ? 'Falta de Atenção' : 'Amigável 🤝'));
              return (
                '<div class="item-card" style="margin-bottom:6px;padding:7px 9px;">' +
                  '<div class="item-left">' +
                    girlPortrait(ex, 38) +
                    '<div>' +
                      '<div class="item-name" style="font-size:14px;">' + esc(ex.name) + ' <span style="font-size:11px;color:var(--text-muted);">(' + exTier.emoji + ' ' + exTier.label + ')</span></div>' +
                      '<div class="item-desc">' + esc(ex.profession) + ' · Fim: ' + reasonTxt + '</div>' +
                    '</div>' +
                  '</div>' +
                  (exSec > 0
                    ? '<span class="pill pill-red">📹 ' + exSec + ' SEGREDO</span>'
                    : '<span class="pill pill-green">CALMA</span>') +
                '</div>'
              );
            }).join('')) +
      '</div>';

    container.innerHTML = html;

    // Bind events
    container.querySelectorAll('[data-rom-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-rom-act');
        if (actId === 'light-seduction' || actId === 'bedroom-different') {
          openSeductionModal(NSB.core.store.getState());
          return;
        }
        if (actId === 'bdsm-session') {
          openBdsmModal(NSB.core.store.getState());
          return;
        }
        var res;
        NSB.core.store.update(function (s) {
          res = mod.performActivity(s, actId);
        });
        if (res && res.ok) showResultModal(res);
        else if (res) NSB.ui.router.toast(res.msg, 'danger');
      });
    });

    container.querySelectorAll('[data-rom-single]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actId = btn.getAttribute('data-rom-single');
        var res;
        NSB.core.store.update(function (s) {
          res = mod.performSingleActivity(s, actId);
        });
        if (res && res.ok) showResultModal(res);
        else if (res) NSB.ui.router.toast(res.msg, 'danger');
      });
    });

    container.querySelectorAll('[data-rom-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-rom-mode');
        NSB.core.store.update(function (s) {
          mod.refreshDatingPool(s, mode);
        });
        if (NSB.core.audio) NSB.core.audio.click();
      });
    });

    var rerollBtn = container.querySelector('#rom-reroll-pool');
    if (rerollBtn) {
      rerollBtn.addEventListener('click', function () {
        var ok = false;
        NSB.core.store.update(function (s) {
          var romState = mod.ensureState(s);
          if (s.player.cash >= 10) {
            s.player.cash -= 10;
            mod.refreshDatingPool(s, romState.matchPoolMode || 'balanced');
            ok = true;
          }
        });
        if (ok) {
          if (NSB.core.audio) NSB.core.audio.click();
          NSB.ui.router.toast('🔄 Novos perfis encontrados!', 'success');
        } else {
          NSB.ui.router.toast('Precisas de €10 para renovar perfis.', 'danger');
        }
      });
    }

    container.querySelectorAll('[data-rom-approach]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var candId = btn.getAttribute('data-rom-approach');
        var intent = btn.getAttribute('data-rom-intent');
        var res;
        NSB.core.store.update(function (s) {
          res = mod.approachCandidate(s, candId, intent);
        });
        if (res && res.ok) showResultModal(res);
        else if (res) NSB.ui.router.toast(res.msg, 'danger');
      });
    });

    var cheatBtn = container.querySelector('#rom-cheat-btn');
    if (cheatBtn) {
      cheatBtn.addEventListener('click', function () {
        var res;
        NSB.core.store.update(function (s) {
          res = mod.cheatOneNightStand(s);
        });
        if (res && res.ok) showResultModal(res);
        else if (res) NSB.ui.router.toast(res.msg, 'danger');
      });
    }

    var gentleBtn = container.querySelector('#rom-breakup-gentle');
    if (gentleBtn) {
      gentleBtn.addEventListener('click', function () {
        var res;
        NSB.core.store.update(function (s) {
          res = mod.breakUp(s, 'gentle');
        });
        if (res && res.ok) showResultModal(res);
      });
    }

    var coldBtn = container.querySelector('#rom-breakup-cold');
    if (coldBtn) {
      coldBtn.addEventListener('click', function () {
        var res;
        NSB.core.store.update(function (s) {
          res = mod.breakUp(s, 'cold');
        });
        if (res && res.ok) showResultModal(res);
      });
    }
  }

  function renderActivityCard(a, p, rm) {
    var girl = rm.currentGirl;
    var isModal = Boolean(a.opensSeductionModal || a.opensBdsmModal);
    var minCash = a.opensSeductionModal ? 15 : (a.opensBdsmModal ? 30 : a.costCash);
    var minEnergy = a.opensSeductionModal ? 6 : (a.opensBdsmModal ? 10 : a.costEnergy);
    var disabled = !a.opensBdsmModal && (p.cash < minCash || (minEnergy > 0 && p.energy < minEnergy + 5));
    var costStr = a.opensSeductionModal
      ? '€15–€45 · 5 Ideias'
      : (a.opensBdsmModal
        ? ('Nv. ' + ((girl && girl.bdsmTier) || 0) + '/3 · Dom / Sub / Switch')
        : ((a.costCash > 0 ? '-€' + a.costCash : 'Grátis') + (a.costEnergy > 0 ? ' · -' + a.costEnergy + '⚡' : ' · +Energia')));
    var btnCls = a.opensBdsmModal ? 'btn-dark' : (a.side === 'spicy' ? 'btn-primary' : 'btn-cyan');
    var unlockedCount = (girl && Array.isArray(girl.unlockedLightMoves)) ? girl.unlockedLightMoves.length : 0;
    var extraTag = a.id === 'romantic-bedroom' && unlockedCount > 0
      ? (' · ✨ ' + unlockedCount + ' truque(s) com ela!')
      : '';
    var btnText = a.opensBdsmModal ? 'ABRIR' : (a.opensSeductionModal ? 'ESCOLHER' : 'IR');
    return (
      '<div class="item-card">' +
        '<div class="item-left">' +
          '<div class="item-emoji">' + a.emoji + '</div>' +
          '<div>' +
            '<div class="item-name">' + a.title + '</div>' +
            '<div class="item-desc">' + a.desc + '</div>' +
            '<div class="item-effect">' + a.tag + extraTag + ' · ' + costStr + '</div>' +
          '</div>' +
        '</div>' +
        '<button class="btn ' + btnCls + ' btn-sm' + (disabled ? ' btn-unaffordable' : '') + '" data-rom-act="' + a.id + '">' + btnText + '</button>' +
      '</div>'
    );
  }

  NSB.modules.romanceUI = {
    girlPortrait: girlPortrait,
    renderSpectrumBar: renderSpectrumBar,
    renderEventGirlBanner: renderEventGirlBanner,
    renderLifeTab: renderLifeTab
  };
})(window.NSB);
