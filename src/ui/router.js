(function (NSB) {
  'use strict';

  var currentRoute = 'onboarding';
  var viewportEl = null;
  var activeModalClose = null;
  var modalObserver = null;
  var modalOpener = null;

  var CHROME_ROUTES = ['hub', 'life', 'skills', 'shop', 'league', 'postMatch'];
  var TAB_ROUTES = ['hub', 'life', 'skills', 'shop', 'league'];

  function escapeHtml(value) {
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  NSB.ui.escapeHtml = escapeHtml;

  function cleanupCurrentScreen() {
    var prev = NSB.ui.screens[currentRoute];
    if (prev && typeof prev.cleanup === 'function') {
      prev.cleanup();
    }
  }

  function bindTopBarActions(root) {
    if (!root) return;
    root.querySelectorAll('[data-action="go-cover"]').forEach(function (el) {
      el.addEventListener('click', function () {
        if (NSB.core.audio) NSB.core.audio.click();
        if (NSB.ui.screens.onboarding && NSB.ui.screens.onboarding.setView) {
          NSB.ui.screens.onboarding.setView('cover');
        }
        NSB.ui.router.go('onboarding');
      });
    });

    root.querySelectorAll('[data-action="drink-energy-stock"]').forEach(function (el) {
      el.addEventListener('click', function () {
        var st = NSB.core.store.getState();
        if (!st) return;
        var inv = (st.player.inventory && st.player.inventory.consumables) || {};
        var totalDrinks = (inv['nrg-can'] || 0) + (inv['recovery-massage'] || 0) + (inv['protein-shake'] || 0);
        if (totalDrinks <= 0) {
          NSB.ui.router.toast('Sem bebidas em stock! Compra mais na Loja.', 'danger');
          return;
        }
        if (st.player.energy >= 100) {
          NSB.ui.router.toast('Energia já está no máximo (100%)!');
          return;
        }
        var res;
        NSB.core.store.update(function (draft) {
          res = NSB.systems.career.drinkQuickEnergy(draft);
        });
        if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
      });
    });

    root.querySelectorAll('[data-action="open-energy-shop"]').forEach(function (el) {
      el.addEventListener('click', function () {
        if (NSB.core.audio) NSB.core.audio.click();
        NSB.ui.screens.shop.setSubTab('energy');
        NSB.ui.router.go('shop');
      });
    });

    root.querySelectorAll('[data-action="open-shop"]').forEach(function (el) {
      el.addEventListener('click', function () {
        if (NSB.core.audio) NSB.core.audio.click();
        NSB.ui.router.go('shop');
      });
    });
  }

  function refreshTopBarOnly(shellRoot) {
    if (!shellRoot) return;
    var state = NSB.core.store.getState();
    if (!state) return;
    var oldTopBar = shellRoot.querySelector('.top-bar');
    if (!oldTopBar) return;
    var wrapper = document.createElement('div');
    wrapper.innerHTML = NSB.ui.components.topBar.render(state);
    var newTopBar = wrapper.firstElementChild;
    if (!newTopBar) return;
    oldTopBar.parentNode.replaceChild(newTopBar, oldTopBar);
    bindTopBarActions(newTopBar);
  }

  NSB.ui.router = {
    init: function (el) {
      viewportEl = el;
      viewportEl.innerHTML =
        '<div id="shell-root" style="width:100%;height:100%;"></div>' +
        '<div id="modal-root"></div>' +
        '<div class="toast-stack" id="toast-stack"></div>';

      var shellRoot = viewportEl.querySelector('#shell-root');
      shellRoot.addEventListener('click', function (event) {
        if (!event.target.closest('[data-action="open-settings"]')) return;
        if (NSB.core.audio) NSB.core.audio.click();
        NSB.ui.modals.event.openSettings();
      });

      NSB.core.store.subscribe(function () {
        if (currentRoute !== 'match' && currentRoute !== 'onboarding') {
          if (currentRoute === 'skills' &&
              NSB.ui.screens.skills &&
              typeof NSB.ui.screens.skills.isDrillActive === 'function' &&
              NSB.ui.screens.skills.isDrillActive()) {
            refreshTopBarOnly(shellRoot);
            return;
          }
          var screen = shellRoot.querySelector('.screen-content');
          var scrollTop = screen ? screen.scrollTop : 0;
          NSB.ui.router.render();
          screen = shellRoot.querySelector('.screen-content');
          if (screen) screen.scrollTop = scrollTop;
        }
      });
    },

    go: function (route) {
      if (route !== currentRoute) {
        cleanupCurrentScreen();
      }
      currentRoute = route;
      this.render();
    },

    getRoute: function () {
      return currentRoute;
    },

    render: function () {
      if (!viewportEl) return;
      var shellRoot = viewportEl.querySelector('#shell-root');
      if (!shellRoot) return;
      var state = NSB.core.store.getState();

      if (!state && currentRoute !== 'onboarding') {
        currentRoute = 'onboarding';
      }

      if (currentRoute === 'onboarding') {
        shellRoot.innerHTML = '<div id="screen-root" style="height:100%;"></div>';
        NSB.ui.screens.onboarding.render(shellRoot.querySelector('#screen-root'));
        return;
      }

      var showTopBar = CHROME_ROUTES.indexOf(currentRoute) !== -1;
      var showBottomNav = TAB_ROUTES.indexOf(currentRoute) !== -1;
      var flushClass = currentRoute === 'preMatch' ? ' screen-content--flush' : '';

      shellRoot.innerHTML =
        '<div class="app-shell">' +
          (showTopBar ? NSB.ui.components.topBar.render(state) : '') +
          '<main class="screen-content' + flushClass + '" id="screen-root"></main>' +
          (showBottomNav ? NSB.ui.components.bottomNav.render(currentRoute, state) : '') +
        '</div>';

      // Bind TopBar shortcuts: cover/save menu, energy stock drink, and shop
      bindTopBarActions(shellRoot);

      // Bind BottomNav (including Center Orange JOGAR CTA!)
      shellRoot.querySelectorAll('[data-nav]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-nav');
          if (NSB.core.audio) NSB.core.audio.click();
          if (target === 'play') {
            var st = NSB.core.store.getState();
            if (st && st.season && st.season.finished) {
              NSB.ui.modals.event.openSeasonEnd();
            } else {
              NSB.ui.router.go('preMatch');
            }
            return;
          }
          NSB.ui.router.go(target);
        });
      });

      var screen = NSB.ui.screens[currentRoute];
      var screenRoot = shellRoot.querySelector('#screen-root');
      if (screen && typeof screen.render === 'function' && screenRoot) {
        try {
          screen.render(screenRoot, state);
        } catch (err) {
          console.error('Screen render error (' + currentRoute + '):', err);
          screenRoot.innerHTML =
            '<div class="card" style="border-color:var(--red);">' +
              '<h3 class="card-title mb-8" style="color:var(--red);">⚠️ Erro ao carregar ecrã (' + escapeHtml(currentRoute) + ')</h3>' +
              '<p style="font-size:12px;margin:0 0 10px;">' + escapeHtml(err && err.message ? err.message : 'Erro inesperado.') + '</p>' +
              '<button class="btn btn-primary btn-block" id="err-back-hub">VOLTAR AO HUB</button>' +
            '</div>';
          var backBtn = screenRoot.querySelector('#err-back-hub');
          if (backBtn) {
            backBtn.addEventListener('click', function () {
              NSB.ui.router.go('hub');
            });
          }
        }
      }
    },

    showModal: function (builderFn) {
      var root = viewportEl && viewportEl.querySelector('#modal-root');
      if (!root) return;
      var shell = viewportEl.querySelector('#shell-root');
      var toolbar = document.querySelector('.stage-toolbar');

      function close() {
        if (activeModalClose !== close) return;
        if (modalObserver) {
          modalObserver.disconnect();
          modalObserver = null;
        }
        root.innerHTML = '';
        activeModalClose = null;
        shell.inert = false;
        if (toolbar) toolbar.inert = false;
        if (modalOpener && modalOpener.isConnected) modalOpener.focus();
        modalOpener = null;
      }

      if (!activeModalClose) modalOpener = document.activeElement;
      if (modalObserver) modalObserver.disconnect();
      activeModalClose = close;
      root.innerHTML = '<div class="modal-backdrop"><div class="modal-card" id="modal-card" role="dialog" aria-modal="true" tabindex="-1"></div></div>';
      var card = root.querySelector('#modal-card');
      try {
        builderFn(card, close);
      } catch (err) {
        close();
        throw err;
      }

      function refreshDialog() {
        var banner = card.querySelector('.modal-banner');
        if (banner) card.setAttribute('aria-label', banner.textContent);
        if (!card.contains(document.activeElement)) card.focus();
      }

      shell.inert = true;
      if (toolbar) toolbar.inert = true;
      refreshDialog();
      modalObserver = new MutationObserver(refreshDialog);
      modalObserver.observe(card, { childList: true });

      card.addEventListener('keydown', function (event) {
        event.stopPropagation();
        if (event.key !== 'Tab') return;
        var controls = Array.from(card.querySelectorAll('button, a[href], input, select, textarea')).filter(function (element) {
          return element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length;
        });
        var first = controls[0];
        var last = controls[controls.length - 1];
        var focused = document.activeElement;
        if (!first || (event.shiftKey && (focused === first || focused === card))) {
          event.preventDefault();
          if (last) last.focus();
        } else if (!event.shiftKey && focused === last) {
          event.preventDefault();
          first.focus();
        }
      });
    },

    closeModal: function () {
      if (activeModalClose) activeModalClose();
    },

    toast: function (message, kind) {
      var stack = viewportEl && viewportEl.querySelector('#toast-stack');
      if (!stack) return;
      var el = document.createElement('div');
      el.className = 'toast ' + (kind || '');
      el.textContent = message;
      stack.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 2600);
    }
  };
})(window.NSB);
