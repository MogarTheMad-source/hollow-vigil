/* Hollow Vigil service worker: makes the game installable and playable offline. */
const VERSION = 'hv-v230';
const CACHE = 'hollow-vigil-' + VERSION;

const ASSETS = [
  './',
  './index.html',
  './js/viewfit.js',
  './manifest.webmanifest',
  './js/core.js',
  './js/items.js',
  './js/world.js',
  './js/entities.js',
  './js/pit.js',
  './js/main.js',
  './js/terrain.js',
  './js/packs.js',
  './js/art.js',
  './js/art2.js',
  './js/weaponskin.js',
  './js/art3.js',
  './js/itemart.js',
  './js/shop.js',
  './js/bosshud.js',
  './js/touch.js',
  './js/touchsettings.js',
  './js/touchhud.js',
  './js/touchkeep.js',
  './js/keymap.js',
  './js/menu.js',
  './js/runs.js',
  './js/theme.js',
  './js/pc.js',
  './js/gamepad.js',
  './js/rift.js',
  './js/past.js',
  './js/firearms.js',
  './js/terminator.js',
  './js/backdrops.js',
  './js/spells.js',
  './js/heaven.js',
  './js/valhalla.js',
  './js/quips.js',
  './js/helmets.js',
  './js/save.js',
  './js/pirates.js',
  './js/hell.js',
  './js/chest.js',
  './js/west.js',
  './js/ufo.js',
  './js/sea.js',
  './js/padmap.js',
  './js/gbinput.js',
  './js/gbdex.js',
  './js/gbinteriors.js',
  './js/gameboy.js',
  './js/mimic.js',
  './js/giant.js',
  './js/kraken.js',
  './js/pelican.js',
  './js/concert.js',
  './js/fnaf.js',
  './js/lunar.js',
  './js/secret.js',
  './js/poker.js',
  './js/devroom.js',
  './js/aquarium.js',
  './js/disco.js',
  './js/fortune.js',
  './js/mirror.js',
  './js/ghost.js',
  './js/bard.js',
  './js/dragonball.js',
  './js/kidnap.js',
  './js/ngplus.js',
  './js/ngrewards.js',
  './js/gatheringhall.js',
  './js/hawaiian.js',
  './js/bossevolution.js',
  './js/bossscale.js',
  './js/hitcontext.js',
  './js/journal.js',
  './js/leprechaun.js',
  './js/pizza.js',
  './js/rancor.js',
  './js/godzilla.js',
  './js/temple.js',
  './js/smithweapons.js',
  './js/bride.js',
  './js/pausemenu.js',
  './js/tuning.js',
  './js/campaignboss.js',
  './js/keep.js',
  './js/fish.js',
  './js/wasteland.js',
  './js/name.js',
  './js/coop.js',
  './js/party4.js',
  './js/hazards.js',
  './js/level1.js',
  './js/level2.js',
  './js/level3.js',
  './js/devmenu.js',
  './js/devlevels.js',
  './js/eventdiag.js',
  './js/eventtest.js',
  './js/padtype.js',
  './js/cooprepair.js',
  './js/summon.js',
  './js/companionhp.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // reload: take the fresh build, not a stale copy from the browser cache
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: prefer the network so a new build shows up, fall back to cache offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Game files: instant from cache, refreshed quietly in the background.
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
