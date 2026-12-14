/* Hollow Vigil: the top of the game's own screen on a phone.

   The SPELL, MENU and II buttons are a fixed pixel size, so on a narrow
   picture they reach further down into the game than the fixed gap the game
   reserves for them. In portrait they covered the spell chip and the level
   text.

   This module measures the real button row and moves the game's HUD down by
   the small extra amount it needs. Nothing changes on a keyboard, a pad or a
   wide screen: the extra amount is zero there.

   It also publishes where the thumb buttons start, so the speech bubble can
   stay above them. */
(function () {
  'use strict';
  if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return;
  if (typeof drawHUD !== 'function' || typeof hudShift !== 'function') return;
  if (typeof document === 'undefined' || typeof W === 'undefined') return;

  // the button row in index.html: 8px from the top, 38px tall
  const ROW_TOP = 8, ROW_H = 38;
  // the game already moves its HUD down by this much on a touch screen
  const BASE = 34;
  // the HUD's own top margin inside drawHUD
  const HUD_TOP = 10;

  let extra = 0;
  let lastWidth = -1;

  function frameBox() {
    const f = document.getElementById('frame');
    return (f && f.getBoundingClientRect) ? f.getBoundingClientRect() : null;
  }

  function measure() {
    const fr = frameBox();
    if (!fr || !fr.width) return;
    if (Math.abs(fr.width - lastWidth) < 0.5) return;
    lastWidth = fr.width;

    const scale = fr.width / W;                       // screen pixels per game pixel
    const rowBottom = Math.ceil((ROW_TOP + ROW_H) / scale);  // in game pixels
    extra = Math.max(0, rowBottom + 2 - (HUD_TOP + BASE));

    // where the thumb pad starts, in game pixels
    const cluster = document.querySelector('.cluster.right');
    if (cluster && cluster.getBoundingClientRect) {
      const cr = cluster.getBoundingClientRect();
      window.__padTop = Math.round((cr.top - fr.top) / scale);
    }
  }

  measure();
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
  }

  const baseHUD = drawHUD;
  drawHUD = function (g) {
    measure();
    if (!extra) return baseHUD(g);
    ctx.save();
    ctx.translate(0, extra);
    try {
      baseHUD(g);
    } finally {
      ctx.restore();
    }
  };

  // banners sit under the same row, so they move with it
  const baseShift = hudShift;
  hudShift = function () {
    measure();
    return baseShift() + extra;
  };

  window.__hudShift = {
    get extra() { return extra; },
    measure: measure,
    get padTop() { return window.__padTop || 0; }
  };
})();
