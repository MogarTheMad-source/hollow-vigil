'use strict';

// Cache-first service worker: the game opens with no network once cached.
const VERSION = 'hv-v33';
const CACHE = 'hollow-vigil-' + VERSION;

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/game.css',
  './js/audio.js',
  './js/input.js',
  './js/util.js',
  './js/world.js',
  './js/terrain.js',
  './js/entities.js',
  './js/bosses.js',
  './js/items.js',
  './js/art.js',
  './js/ui.js',
  './js/main.js',
  './js/rift.js',
  './js/past.js',
  './js/terminator.js',
  './js/valhalla.js',
  './js/helmets.js',
  './js/shop.js',
  './js/quips.js',
  './js/pit.js',
  './js/save.js',
  './js/pirates.js',
  './js/hell.js',
  './js/chest.js',
  './js/west.js',
  './js/ufo.js',
  './js/sea.js',
  './js/coop.js',
  './js/weaponskin.js',
  './icon.svg'
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
