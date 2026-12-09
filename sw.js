/* Hollow Vigil: service worker.
   Caches the shell so the game opens offline. Bump VERSION to push a new
   build to players who already installed it. */
const VERSION = 'hv-v52';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './js/core.js',
  './js/input.js',
  './js/keymap.js',
  './js/audio.js',
  './js/art.js',
  './js/weaponskin.js',
  './js/items.js',
  './js/entities.js',
  './js/hazards.js',
  './js/spells.js',
  './js/summon.js',
  './js/firearms.js',
  './js/hell.js',
  './js/pirates.js',
  './js/rift.js',
  './js/past.js',
  './js/hunter.js',
  './js/valhalla.js',
  './js/bride.js',
  './js/dragon.js',
  './js/leprechaun.js',
  './js/hazardzone.js',
  './js/gamepad.js',
  './js/bosshud.js',
  './js/journal.js',
  './js/save.js',
  './js/main.js'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      fetch(req).then(r => { if (r && r.ok) cache.put(req, r.clone()); }).catch(() => {});
      return hit;
    }
    try {
      const r = await fetch(req);
      if (r && r.ok) cache.put(req, r.clone());
      return r;
    } catch (err) {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
      throw err;
    }
  })());
});
