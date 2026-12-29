(function (NSB) {
  'use strict';

  var subTab = 'energy'; // 'energy' | 'gear' | 'lifestyle' | 'sponsors'

  NSB.ui.screens.shop = {
    setSubTab: function (tab) {
      subTab = tab;
    },

    render: function (container, state) {
      var p = state.player;
      var stars = NSB.core.getStarRating(state);
      var agent = NSB.core.getActiveAgent(state);
      var fanDiscount = agent ? (agent.tier === 3 ? 10 : (agent.tier === 2 ? 5 : 0)) : 0;

      var html =
        '<div class="section-header">' +
          '<h2 class="section-title">Loja & Marcas</h2>' +
          '<span class="section-tag">Saldo: €' + p.cash + '</span>' +
        '</div>' +

        '<div class="subtabs">' +
          subTabBtn('energy', 'Energia') +
          subTabBtn('gear', 'Equip.') +
          subTabBtn('lifestyle', 'Lifestyle') +
          subTabBtn('sponsors', 'Marcas') +
        '</div>';

      if (subTab === 'energy') {
        var fatTier = NSB.systems.calendar ? NSB.systems.calendar.getFatigueTier(p.fatigueLoad || 0) : { value: Math.round(p.fatigueLoad || 0), label: 'NORMAL', cls: 'pill-gold', multPct: 0 };
        html +=
          '<div class="card-dark" style="font-size:12px;">' +
            '<div class="flex-between" style="margin-bottom:5px;gap:6px;flex-wrap:wrap;">' +
              '<span>Energia atual: <strong style="color:var(--gold);">' + Math.round(p.energy) + '%</strong>' + (p.freshBoost ? ' · <span style="color:#38BDF8;">🧊 Fresco -40%</span>' : '') + '</span>' +
              '<span class="pill ' + fatTier.cls + '">CARGA ' + fatTier.value + (fatTier.multPct > 0 ? ' (+' + fatTier.multPct + '% gasto)' : '') + '</span>' +
            '</div>' +
            '<div style="color:var(--text-light-muted);">Usa bebidas para recuperar Energia e Massagens/Batidos/Fisioterapia para limpar a Carga Física acumulada!</div>' +
          '</div>' +
          '<div class="grid-2-responsive">';

        NSB.data.CONSUMABLES.forEach(function (c) {
          var owned = p.inventory.consumables[c.id] || 0;
          html +=
            '<div class="item-card" style="flex-direction:column;align-items:stretch;gap:8px;">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + c.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + c.name + (owned ? ' <span class="pill pill-green">x' + owned + '</span>' : '') + '</div>' +
                  '<div class="item-desc">' + c.desc + '</div>' +
                  '<div class="item-effect">' + c.effectText + '</div>' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                '<button class="btn btn-green btn-sm" style="flex:1;" data-drink="' + c.id + '"' + ((p.energy >= 100 && !(c.fatigueClear && (p.fatigueLoad || 0) > 0) && !(c.grantsFreshBoost && !p.freshBoost)) ? ' disabled' : '') + '>' +
                  (owned > 0 ? 'USAR (1)' : 'USAR €' + c.price) +
                '</button>' +
                '<button class="btn btn-secondary btn-sm" data-buy-bag="' + c.id + '">+1 €' + c.price + '</button>' +
                (c.packPrice
                  ? '<button class="btn btn-gold btn-sm" data-buy-pack="' + c.id + '">PACK ' + c.packQty + 'x €' + c.packPrice + '</button>'
                  : '') +
              '</div>' +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'gear') {
        html += '<div class="card-dark" style="font-size:12px;">Equipamento dá bónus permanentes aos teus atributos e molda o teu estilo de jogo.</div><div class="grid-2-responsive">';
        NSB.data.GEAR.forEach(function (g) {
          var owned = p.inventory.gearOwned.indexOf(g.id) !== -1;
          var equipped = p.inventory.gearEquipped[g.slot] === g.id;
          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + g.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + g.name + '</div>' +
                  '<div class="item-desc">' + g.desc + '</div>' +
                  '<div class="item-effect">' + g.effectText + '</div>' +
                '</div>' +
              '</div>' +
              (equipped
                ? '<span class="pill pill-green">EQUIPADO</span>'
                : '<button class="btn ' + (owned ? 'btn-cyan' : 'btn-gold') + ' btn-sm" data-buy-gear="' + g.id + '"' + (!owned && p.cash < g.price ? ' disabled' : '') + '>' +
                    (owned ? 'EQUIPAR' : '€' + g.price) +
                  '</button>') +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'lifestyle') {
        html += '<div class="card-dark" style="font-size:12px;">O estilo de vida eleva a fama e recupera energia após cada jogo. Podes vender bens a 60% se precisares de liquidez.</div><div class="grid-2-responsive">';
        NSB.data.LIFESTYLE.forEach(function (l) {
          var owned = p.inventory.lifestyleOwned.indexOf(l.id) !== -1;
          var sellVal = Math.round(l.price * 0.6);
          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + l.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + l.name + '</div>' +
                  '<div class="item-desc">' + l.desc + '</div>' +
                  '<div class="item-effect">' + l.effectText + '</div>' +
                '</div>' +
              '</div>' +
              (owned
                ? '<div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;">' +
                    '<span class="pill pill-green">TEU</span>' +
                    '<button class="btn btn-red btn-sm" style="font-size:11px;padding:3px 7px;" data-sell-life="' + l.id + '">VENDER €' + sellVal + '</button>' +
                  '</div>'
                : '<button class="btn btn-gold btn-sm" data-buy-life="' + l.id + '"' + (p.cash < l.price ? ' disabled' : '') + '>€' + l.price + '</button>') +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'sponsors') {
        var curSponsor = p.sponsor ? NSB.data.SPONSORS.find(function (s) { return s.id === p.sponsor.id; }) : null;
        html +=
          '<div class="card-dark" style="font-size:12px;">' +
            (curSponsor
              ? 'Contrato ativo: <strong style="color:var(--gold);">' + curSponsor.name + '</strong> (€' + curSponsor.perMatch + '/jogo · faltam ' + p.sponsor.gamesLeft + ' jogos).'
              : 'Assina com um patrocinador para receberes bónus em cada jogo, ponto e vitória!') +
            (fanDiscount > 0 ? '<div style="color:var(--gold);margin-top:4px;font-size:11px;">Desconto do teu Agente: -' + fanDiscount + '% Adeptos necessários!</div>' : '') +
          '</div><div class="grid-2-responsive">';

        NSB.data.SPONSORS.forEach(function (sp) {
          var isCurrent = p.sponsor && p.sponsor.id === sp.id;
          var reqFans = Math.max(5, sp.minFans - fanDiscount);
          var meetsFans = p.relations.fans >= reqFans;
          var meetsStars = stars >= sp.minStars;
          var canSign = meetsFans && meetsStars && !isCurrent;

          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + sp.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + sp.name + '</div>' +
                  '<div class="item-desc">' + sp.desc + '</div>' +
                  '<div class="item-effect">€' + sp.perMatch + '/jogo · +€' + sp.perPoint + '/PT · +€' + sp.winBonus + ' vit.</div>' +
                  '<div style="font-size:10.5px;font-weight:700;margin-top:2px;color:' + (meetsFans && meetsStars ? 'var(--green-dark)' : 'var(--red)') + ';">' +
                    'Req: ' + reqFans + '% Adeptos · ' + sp.minStars.toFixed(1) + '★' +
                  '</div>' +
                '</div>' +
              '</div>' +
              (isCurrent
                ? '<span class="pill pill-cyan">ATIVO</span>'
                : '<button class="btn btn-dark btn-sm" data-sign-sponsor="' + sp.id + '"' + (!canSign ? ' disabled' : '') + '>ASSINAR</button>') +
            '</div>';
        });
        html += '</div>';
      }

      container.innerHTML = html;

      container.querySelectorAll('[data-subtab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          subTab = btn.getAttribute('data-subtab');
          NSB.ui.screens.shop.render(container, NSB.core.store.getState());
        });
      });

      container.querySelectorAll('[data-drink]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.drinkConsumable(st, btn.getAttribute('data-drink'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-buy-bag]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.buyConsumableToBag(st, btn.getAttribute('data-buy-bag'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-buy-pack]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.buyConsumablePack(st, btn.getAttribute('data-buy-pack'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-buy-gear]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.buyGear(st, btn.getAttribute('data-buy-gear'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-buy-life]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.buyLifestyle(st, btn.getAttribute('data-buy-life'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-sell-life]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.sellLifestyle(st, btn.getAttribute('data-sell-life'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-sign-sponsor]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.signSponsor(st, btn.getAttribute('data-sign-sponsor'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });
    }
  };

  function subTabBtn(id, label) {
    return '<button class="subtab-btn ' + (subTab === id ? 'active' : '') + '" data-subtab="' + id + '">' + label + '</button>';
  }
})(window.NSB);
