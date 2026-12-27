(function (NSB) {
  'use strict';

  function bootstrap() {
    var viewport = document.getElementById('app-viewport');
    var stage = document.getElementById('stage');
    var frameBtn = document.getElementById('btn-toggle-frame');
    var audioBtn = document.getElementById('btn-toggle-audio');
    var settingsBtn = document.getElementById('btn-open-settings');

    if (audioBtn && NSB.core.audio) {
      audioBtn.textContent = NSB.core.audio.isMuted() ? '🔇 Som' : '🔊 Som';
      audioBtn.addEventListener('click', function () {
        var muted = NSB.core.audio.toggleMute();
        audioBtn.textContent = muted ? '🔇 Som' : '🔊 Som';
      });
    }

    if (frameBtn && stage) {
      frameBtn.addEventListener('click', function () {
        stage.classList.toggle('phone-mode');
        frameBtn.textContent = stage.classList.contains('phone-mode') ? '🖥️ Modo Amplo' : '📱 Telemóvel';
      });
    }

    if (settingsBtn) {
      settingsBtn.addEventListener('click', function () {
        NSB.ui.modals.event.openSettings();
      });
    }

    NSB.ui.router.init(viewport);
    var saved = NSB.core.store.init();
    if (saved && saved.player) {
      NSB.ui.router.go('hub');
    } else {
      NSB.ui.router.go('onboarding');
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.protocol !== 'http:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (err) {
        console.warn('NSB Service Worker registration skipped:', err);
      });
    });
  }

  registerServiceWorker();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window.NSB);
