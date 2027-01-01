/* ==========================================================================
   New Star Basket — Service Worker (Offline PWA Support)
   ========================================================================== */

var CACHE_VERSION = 'nsb-pwa-v12';
var FONT_CACHE = 'nsb-fonts-v1';

var APP_ASSETS = [
  './',
  './manifest.json',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './src/styles/tokens.css',
  './src/styles/phone-frame.css',
  './src/styles/base.css',
  './src/styles/screens.css',
  './src/styles/match-and-minigames.css',
  './src/data/namepacks.js',
  './src/data/leagues.js',
  './src/data/clubs.js',
  './src/data/namepack_real.js',
  './src/data/items.js',
  './src/data/sponsors.js',
  './src/data/events.js',
  './src/core/audio.js',
  './src/core/storage.js',
  './src/core/gamestate.js',
  './src/core/statestore.js',
  './src/match/matchmodel.js',
  './src/systems/playoffsystem.js',
  './src/systems/europesystem.js',
  './src/systems/leaguesystem.js',
  './src/systems/calendarsystem.js',
  './src/systems/careersystem.js',
  './src/systems/quicksim.js',
  './src/systems/trainingsystem.js',
  './src/systems/eventsystem.js',
  './src/match/courtrenderer.js',
  './src/match/defense/courtgeometry.js',
  './src/match/defense/steering.js',
  './src/match/defense/behaviors.js',
  './src/match/defense/coordinator.js',
  './src/match/passhelper.js',
  './src/match/dunkhelper.js',
  './src/match/looseballhelper.js',
  './src/match/matchradar.js',
  './src/match/modes/shootingmode.js',
  './src/match/modes/fastbreakmode.js',
  './src/match/modes/mixedattackmode.js',
  './src/match/modes/passingmode.js',
  './src/match/modes/drivingmode.js',
  './src/match/modes/defensemode.js',
  './src/match/trainingdrill.js',
  './src/match/playcatalog.js',
  './src/match/playdirector.js',
  './src/match/keymomentadapter.js',
  './src/match/matchengine.js',
  './src/ui/icons.js',
  './src/ui/components/topbar.js',
  './src/ui/components/bottomnav.js',
  './src/ui/screens/onboardingscreen.js',
  './src/ui/screens/hubscreen.js',
  './src/ui/screens/lifescreen.js',
  './src/ui/screens/skillsscreen.js',
  './src/ui/screens/shopscreen.js',
  './src/ui/screens/leaguescreen.js',
  './src/ui/screens/prematchscreen.js',
  './src/ui/screens/matchscreen.js',
  './src/ui/screens/postmatchscreen.js',
  './src/ui/modals/casinomodal.js',
  './src/ui/modals/contractmodal.js',
  './src/ui/modals/eventmodal.js',
  './src/modules/romance/romancedata.js',
  './src/modules/romance/romancemodule.js',
  './src/modules/romance/romanceui.js',
  './src/ui/router.js',
  './src/main.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(APP_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_VERSION && key !== FONT_CACHE) {
            return caches.delete(key);
          }
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // Runtime cache for Google Fonts so typography works offline after first load
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(function (cache) {
        return cache.match(req).then(function (cached) {
          if (cached) return cached;
          return fetch(req).then(function (resp) {
            if (resp && (resp.ok || resp.type === 'opaque')) {
              cache.put(req, resp.clone());
            }
            return resp;
          }).catch(function () {
            return cached || Response.error();
          });
        });
      })
    );
    return;
  }

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Cache-first for static icons (rarely change)
  if (url.pathname.indexOf('/assets/icons/') !== -1) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(function (cache) {
        return cache.match(req).then(function (cached) {
          if (cached) return cached;
          return fetch(req).then(function (resp) {
            if (resp && resp.ok) cache.put(req, resp.clone());
            return resp;
          });
        });
      })
    );
    return;
  }

  // Network-first for HTML, JS, CSS, and manifest so updates appear immediately when online,
  // with automatic fallback to cache when offline.
  event.respondWith(
    caches.open(CACHE_VERSION).then(function (cache) {
      return fetch(req).then(function (resp) {
        if (resp && resp.ok) {
          cache.put(req, resp.clone());
        }
        return resp;
      }).catch(function () {
        return cache.match(req).then(function (cached) {
          return cached || (req.mode === 'navigate' ? cache.match('./') : Response.error());
        });
      });
    })
  );
});
