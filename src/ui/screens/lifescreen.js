(function (NSB) {
  'use strict';

  var subTab = 'relations'; // 'relations' | 'casino' | 'staff' | 'club'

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

  function statusTag(val, labels) {
    if (val >= 75) return { text: labels[3], cls: 'pill-green' };
    if (val >= 50) return { text: labels[2], cls: 'pill-cyan' };
    if (val >= 28) return { text: labels[1], cls: 'pill-gold' };
    return { text: labels[0], cls: 'pill-red' };
  }

  NSB.ui.screens.life = {
    setSubTab: function (t) {
      subTab = t;
    },

    render: function (container, state) {
      var p = state.player;
      var rel = p.relations;
      var lifePts = NSB.core.getLifestyleLevel(state);
      var passiveRec = NSB.core.getPassiveEnergyRecovery(state);
      var passiveLoad = NSB.core.getPassiveFatigueClear ? NSB.core.getPassiveFatigueClear(state) : 0;

      // Discover enabled optional modules that contribute a Fora de Campo sub-tab
      var moduleTabs = (NSB.core.getRegisteredModules ? NSB.core.getRegisteredModules() : []).filter(function (m) {
        return m.lifeTabId && typeof m.renderLifeTab === 'function' && NSB.core.isModuleEnabled(state, m.id);
      });
      var activeModuleTab = moduleTabs.find(function (m) { return m.lifeTabId === subTab; });
      if (['relations', 'casino', 'staff', 'club'].indexOf(subTab) === -1 && !activeModuleTab) {
        subTab = 'relations';
      }

      var html =
        '<div class="section-header">' +
          '<h2 class="section-title">Fora de Campo</h2>' +
          '<span class="section-tag">Lifestyle Nv. ' + lifePts + '</span>' +
        '</div>' +

        '<div class="subtabs">' +
          subTabBtn('relations', 'Relações') +
          moduleTabs.map(function (m) { return subTabBtn(m.lifeTabId, m.lifeTabLabel || m.name); }).join('') +
          subTabBtn('casino', 'Casino') +
          subTabBtn('staff', 'Staff') +
          subTabBtn('club', 'Clube') +
        '</div>';

      if (activeModuleTab) {
        html += '<div id="life-module-slot"></div>';
      } else if (subTab === 'relations') {
        var meters = [
          {
            name: 'Treinador', val: rel.coach,
            tag: statusTag(rel.coach, ['No Banco', '6.º Homem', 'Titular', 'Intocável']),
            tip: 'Define o teu papel no 5 inicial e quantas Jogadas Chave tens por partida.'
          },
          {
            name: 'Equipa', val: rel.team,
            tag: statusTag(rel.team, ['Isolado', 'Aceite', 'Respeitado', 'Líder']),
            tip: 'Colegas felizes passam-te mais a bola em situações abertas.'
          },
          {
            name: 'Adeptos', val: rel.fans,
            tag: statusTag(rel.fans, ['Desconhecido', 'Promessa', 'Favorito', 'Ídolo']),
            tip: 'Desbloqueia melhores patrocinadores na Loja.'
          },
          {
            name: p.partner && p.partner.active ? ('Cara-Metade (' + esc(p.partner.name) + ')') : 'Vida Pessoal',
            val: rel.personal,
            tag: statusTag(rel.personal, ['Crise', 'Distante', 'Estável', 'Feliz']),
            tip: p.partner && p.partner.active
              ? 'Mantém acima de 15% ou ' + esc(p.partner.name) + ' termina a relação!'
              : 'Sai para jantar/noite fora para conheceres a tua cara-metade!'
          }
        ];

        html +=
          '<div class="card">' +
            meters.map(function (m) {
              var color = m.val >= 65 ? 'var(--green)' : (m.val >= 35 ? 'var(--gold-dark)' : 'var(--red)');
              return (
                '<div class="meter-row" style="display:flex;gap:10px;align-items:flex-start;">' +
                  '<div style="padding-top:2px;">' + NSB.ui.icons.nssFace(m.val, 28) + '</div>' +
                  '<div style="flex:1;min-width:0;">' +
                    '<div class="meter-head">' +
                      '<span>' + m.name + ' <strong style="color:' + color + ';">' + m.val + '%</strong></span>' +
                      '<span class="pill ' + m.tag.cls + '">' + m.tag.text + '</span>' +
                    '</div>' +
                    '<div class="meter-track">' +
                      '<div class="meter-fill" style="width:' + m.val + '%;background:' + color + ';"></div>' +
                      '<div class="meter-ticks"></div>' +
                    '</div>' +
                    '<div style="font-size:10.5px;color:var(--text-muted);margin-top:3px;">' + m.tip + '</div>' +
                  '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>' +

          '<div class="card-dark">' +
            '<div class="flex-between">' +
              '<div>' +
                '<div style="font-family:var(--font-display);font-weight:900;font-size:16px;color:var(--gold);text-transform:uppercase;">Estilo de Vida & Recuperação</div>' +
                '<div style="font-size:11.5px;color:var(--text-light-muted);">' +
                  'Bens: ' + p.inventory.lifestyleOwned.length + '/' + NSB.data.LIFESTYLE.length +
                  ' · Recup. por intervalo: +' + passiveRec + '%⚡' + (passiveLoad > 0 ? ' / -' + passiveLoad + ' Carga' : '') +
                '</div>' +
              '</div>' +
              '<button class="btn btn-gold btn-sm" id="life-go-shop">ABRIR LOJA</button>' +
            '</div>' +
          '</div>' +

          '<div class="section-header">' +
            '<h2 class="section-title">Atividades Fora de Campo</h2>' +
            '<span class="section-tag">Livre · Usa ⚡</span>' +
          '</div><div class="grid-2-responsive">';

        NSB.systems.career.LIFE_ACTIONS.forEach(function (act) {
          var isRest = act.id === 'rest-recovery';
          var disabled = (isRest && p.restedThisRound) || p.cash < act.costCash || (act.costEnergy > 0 && p.energy < act.costEnergy + 5);
          var effTxt = act.effectText;
          if (isRest) {
            if (passiveRec > 0 || passiveLoad > 0) {
              var eGain = 32 + Math.round(passiveRec * 0.35);
              var lClear = 28 + Math.round(passiveLoad * 0.35);
              effTxt = '+' + eGain + '⚡ · -' + lClear + ' Carga · -2 Vida Pessoal (1x/jogo)';
            } else {
              effTxt = act.effectText + ' (1x/jogo)';
            }
          }
          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + act.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + act.title + '</div>' +
                  '<div class="item-desc">' + act.desc + '</div>' +
                  '<div class="item-effect">' + effTxt + '</div>' +
                '</div>' +
              '</div>' +
              '<button class="btn btn-cyan btn-sm" data-life-act="' + act.id + '"' + (disabled ? ' disabled' : '') + '>' + (isRest && p.restedThisRound ? 'FEITO' : 'FAZER') + '</button>' +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'casino') {
        var net = (state.casinoStats && state.casinoStats.netProfit) || 0;
        var hands = (state.casinoStats && state.casinoStats.handsPlayed) || 0;
        html +=
          '<div class="card-dark" style="text-align:center;">' +
            '<div style="font-family:var(--font-display);font-size:22px;font-weight:900;color:var(--gold);letter-spacing:0.6px;margin-bottom:4px;">CASINO RETRO NSS</div>' +
            '<div style="font-size:12px;color:var(--text-light-muted);margin-bottom:10px;">' +
              'O clássico vício fora de campo! Multiplica o teu salário ou perde tudo num instante.' +
            '</div>' +
            '<div class="quick-stats-grid cols-3">' +
              '<div class="stat-tile"><div class="stat-val">€' + p.cash + '</div><div class="stat-lbl">Saldo</div></div>' +
              '<div class="stat-tile"><div class="stat-val" style="color:' + (net >= 0 ? '#4ADE80' : '#FCA5A5') + ';">' + (net >= 0 ? '+' : '-') + '€' + Math.abs(net) + '</div><div class="stat-lbl">Lucro</div></div>' +
              '<div class="stat-tile"><div class="stat-val">' + hands + '</div><div class="stat-lbl">Jogadas</div></div>' +
            '</div>' +
          '</div>' +

          '<div class="item-card">' +
            '<div class="item-left">' +
              '<div class="item-emoji">🃏</div>' +
              '<div>' +
                '<div class="item-name">Blackjack (21 Clássico)</div>' +
                '<div class="item-desc">Vence a banca sem ultrapassar 21. Blackjack natural paga 2.5x!</div>' +
              '</div>' +
            '</div>' +
            '<button class="btn btn-gold btn-sm" data-open-casino="blackjack">JOGAR</button>' +
          '</div>' +

          '<div class="item-card">' +
            '<div class="item-left">' +
              '<div class="item-emoji">🎰</div>' +
              '<div>' +
                '<div class="item-name">Slots Arcade 777</div>' +
                '<div class="item-desc">Alinha 3 símbolos para jackpots até 15x a aposta!</div>' +
              '</div>' +
            '</div>' +
            '<button class="btn btn-gold btn-sm" data-open-casino="slots">JOGAR</button>' +
          '</div>' +

          '<div class="item-card">' +
            '<div class="item-left">' +
              '<div class="item-emoji">🔺</div>' +
              '<div>' +
                '<div class="item-name">Maior ou Menor (Hi-Lo)</div>' +
                '<div class="item-desc">Acerta em série para multiplicar o pote 1.6x a cada carta!</div>' +
              '</div>' +
            '</div>' +
            '<button class="btn btn-gold btn-sm" data-open-casino="hilo">JOGAR</button>' +
          '</div>';
      } else if (subTab === 'staff') {
        var curAgent = NSB.core.getActiveAgent(state);
        var curTrainer = NSB.core.getActiveTrainer(state);

        html +=
          '<div class="card-dark" style="font-size:12px;">' +
            '<strong>Agente Atual:</strong> ' + (curAgent ? esc(curAgent.name) : 'Nenhum') + '<br/>' +
            '<strong>Preparador Atual:</strong> ' + (curTrainer ? esc(curTrainer.name) : 'Nenhum') +
          '</div>' +
          '<div class="section-header"><h2 class="section-title">Agentes Desportivos</h2></div><div class="grid-2-responsive">';

        NSB.data.AGENTS.forEach(function (ag) {
          var isCur = p.staff && p.staff.agentId === ag.id;
          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + ag.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + esc(ag.name) + '</div>' +
                  '<div class="item-desc">' + ag.desc + '</div>' +
                  '<div class="item-effect">' + ag.effectText + '</div>' +
                '</div>' +
              '</div>' +
              (isCur
                ? '<button class="btn btn-red btn-sm" data-fire-staff="agent">DISPENSAR</button>'
                : '<button class="btn btn-gold btn-sm" data-hire-agent="' + ag.id + '"' + (p.cash < ag.hireFee ? ' disabled' : '') + '>€' + ag.hireFee + '</button>') +
            '</div>';
        });

        html += '</div><div class="section-header mt-8"><h2 class="section-title">Preparadores Físicos</h2></div><div class="grid-2-responsive">';
        NSB.data.TRAINERS.forEach(function (tr) {
          var isCur = p.staff && p.staff.trainerId === tr.id;
          html +=
            '<div class="item-card">' +
              '<div class="item-left">' +
                '<div class="item-emoji">' + tr.emoji + '</div>' +
                '<div>' +
                  '<div class="item-name">' + esc(tr.name) + '</div>' +
                  '<div class="item-desc">' + tr.desc + '</div>' +
                  '<div class="item-effect">' + tr.effectText + '</div>' +
                '</div>' +
              '</div>' +
              (isCur
                ? '<button class="btn btn-red btn-sm" data-fire-staff="trainer">DISPENSAR</button>'
                : '<button class="btn btn-gold btn-sm" data-hire-trainer="' + tr.id + '"' + (p.cash < tr.hireFee ? ' disabled' : '') + '>€' + tr.hireFee + '</button>') +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'club') {
        var team = NSB.data.getTeamById(p.teamId);
        var div = NSB.data.getDivision(p.divisionId);
        var contract = p.contract || { seasonsLeft: 1, winBonus: div.winBonus, pointBonus: 0 };

        html +=
          '<div class="card">' +
            '<div class="flex-gap mb-8">' +
              NSB.ui.icons.teamCrest(team, 46) +
              '<div>' +
                '<div style="font-family:var(--font-display);font-weight:900;font-size:20px;text-transform:uppercase;">' + esc(team.name) + '</div>' +
                '<div style="font-size:11.5px;color:var(--text-muted);font-weight:700;">' + esc(div.name) + ' · OVR ' + team.rating + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="flex-between" style="font-size:12.5px;margin-bottom:5px;"><span>Salário por Jogo</span><strong>€' + p.wage + '</strong></div>' +
            '<div class="flex-between" style="font-size:12.5px;margin-bottom:5px;"><span>Prémio de Vitória</span><strong>€' + contract.winBonus + '</strong></div>' +
            '<div class="flex-between" style="font-size:12.5px;margin-bottom:5px;"><span>Bónus por Ponto</span><strong>€' + contract.pointBonus + '/PT</strong></div>' +
            '<div class="flex-between" style="font-size:12.5px;"><span>Duração do Contrato</span><strong>' + contract.seasonsLeft + ' época(s)</strong></div>' +
          '</div>' +

          '<div class="card-dark">' +
            '<div style="font-family:var(--font-display);font-weight:900;font-size:17px;color:var(--gold);text-transform:uppercase;margin-bottom:4px;">' +
              (state.season.finished ? 'Contratos de Fim de Época' : 'Pedir Transferência (Clássico NSS)') +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-light-muted);margin-bottom:10px;">' +
              (state.season.finished
                ? 'A época regular terminou! Negocia a renovação ou muda de clube para a próxima época.'
                : 'Queres mudar de clube ou subir de divisão já? Explora ofertas de outros clubes e negocia o teu novo contrato! (O treinador atual não vai gostar se recusares sair.)') +
            '</div>' +
            '<button class="btn btn-primary btn-block" id="life-request-transfer">' +
              (state.season.finished ? 'NEGOCIAR CONTRATOS DA PRÓXIMA ÉPOCA' : 'EXPLORAR OFERTAS DE TRANSFERÊNCIA') +
            '</button>' +
          '</div>';
      }

      container.innerHTML = html;

      if (activeModuleTab) {
        var slot = container.querySelector('#life-module-slot');
        if (slot) activeModuleTab.renderLifeTab(slot, state);
      }

      container.querySelectorAll('[data-subtab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          subTab = btn.getAttribute('data-subtab');
          NSB.ui.screens.life.render(container, NSB.core.store.getState());
        });
      });

      var shopBtn = container.querySelector('#life-go-shop');
      if (shopBtn) {
        shopBtn.addEventListener('click', function () {
          NSB.ui.screens.shop.setSubTab('lifestyle');
          NSB.ui.router.go('shop');
        });
      }

      container.querySelectorAll('[data-life-act]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-life-act');
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.performLifeAction(st, id);
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-open-casino]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          NSB.ui.modals.casino.open(btn.getAttribute('data-open-casino'));
        });
      });

      container.querySelectorAll('[data-hire-agent]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.hireStaff(st, 'agent', btn.getAttribute('data-hire-agent'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-hire-trainer]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.hireStaff(st, 'trainer', btn.getAttribute('data-hire-trainer'));
          });
          if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
        });
      });

      container.querySelectorAll('[data-fire-staff]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res;
          NSB.core.store.update(function (st) {
            res = NSB.systems.career.fireStaff(st, btn.getAttribute('data-fire-staff'));
          });
          if (res) NSB.ui.router.toast(res.msg, 'danger');
        });
      });

      var trBtn = container.querySelector('#life-request-transfer');
      if (trBtn) {
        trBtn.addEventListener('click', function () {
          var curState = NSB.core.store.getState();
          if (curState && curState.season && curState.season.finished) {
            NSB.ui.modals.event.openSeasonEnd();
          } else {
            NSB.ui.modals.event.openTransferMarket();
          }
        });
      }
    }
  };

  function subTabBtn(id, label) {
    return '<button class="subtab-btn ' + (subTab === id ? 'active' : '') + '" data-subtab="' + id + '">' + label + '</button>';
  }
})(window.NSB);
