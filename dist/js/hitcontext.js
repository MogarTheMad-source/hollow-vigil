/* Hollow Vigil: keep the attacking knight attached to a hit.
   Event modules wrap damageBoss and damageEnemy and many of their wrappers
   predate the source argument. This last wrapper records the source for the
   whole call, so Odin's gift and every other per-knight modifier can read it
   without changing any event's damage code. */
(function () {
  'use strict';
  if (typeof damageBoss !== 'function' || typeof damageEnemy !== 'function') return;

  const baseBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit, src) {
    const prev = window.__hitSource;
    if (src) window.__hitSource = src;
    try { return baseBoss.apply(this, arguments); }
    finally { window.__hitSource = prev; }
  };

  const baseEnemy = damageEnemy;
  damageEnemy = function (g, e, dmg, srcX, crit, src) {
    const prev = window.__hitSource;
    if (src) window.__hitSource = src;
    try { return baseEnemy.apply(this, arguments); }
    finally { window.__hitSource = prev; }
  };
})();
