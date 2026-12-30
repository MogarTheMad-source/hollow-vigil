/* Hollow Vigil: the top of the game's own screen on a phone.

   The SPELL, MENU and II buttons, and the Keep's own bar, are fixed pixel
   sizes, so on a narrow picture they reach further down into the game than
   the fixed gap the game reserves for them. In portrait they covered the
   spell chip and the level text.

   This module measures the real button rows and moves the game's HUD down by
   the small extra amount it needs. Nothing changes on a keyboard, a pad or a
   wide screen: the extra amount is zero there.

   It also publishes where the thumb buttons start, so the speech bubble can
   stay above them and the Keep's prompts can sit just above the pad. */
(function () {
  'use strict';
  if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return;
  if (typeof drawHUD !== 'function' || typeof hudShift !== 'function') return;
  if (typeof document === 'undefined' || typeof W === 'undefined') return;

  // the game already moves its HUD down by this much on a touch screen
  const BASE = 34;
  // the HUD's own top margin inside drawHUD
  const HUD_TOP = 10;
  const SCREEN_H = (typeof H === 'number') ? H : 360;

  let extra = 0;
  let leftTop = 0;
  let rightTop = 0;
  let gapLeft = 0;
  let gapRight = 0;

  function frameBox() {
    const f = document.getElementById('frame');
    return (f && f.getBoundingClientRect) ? f.getBoundingClientRect() : null;
  }

  function shown(el) {
    if (!el || !el.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    return (r.width > 0 && r.height > 0) ? r : null;
  }

  function measure() {
    leftTop = 0; rightTop = 0;
    const fr = frameBox();
    if (!fr || !fr.width) return;
    const scale = fr.width / W;                       // screen pixels per game pixel

    // the lowest edge of any button row that sits over the frame
    let rowBottom = 0;
    for (const id of ['btn-spell', 'btn-menu', 'btn-pause', 'keepmenu', 'keeptop']) {
      const r = shown(document.getElementById(id));
      if (!r) continue;
      rowBottom = Math.max(rowBottom, Math.ceil((r.bottom - fr.top) / scale));
    }
    extra = Math.max(0, rowBottom + 2 - (HUD_TOP + BASE));

    // where the thumb pads start, in game pixels, and the free strip between them
    const lc = shown(document.querySelector('.cluster.left'));
    if (lc) {
      leftTop = Math.round((lc.top - fr.top) / scale);
      gapLeft = Math.round((lc.right - fr.left) / scale);
    }
    const rc = shown(document.querySelector('.cluster.right'));
    if (rc) {
      rightTop = Math.round((rc.top - fr.top) / scale);
      gapRight = Math.round((rc.left - fr.left) / scale);
    }
    // Player 2's pad stacks above Player 1's pads in landscape co-op: prompts
    // must clear it as well. In portrait it sits below the frame and is left
    // out, so the prompts there still measure against Player 1's pads.
    if (shown(document.getElementById('p2pad'))) {
      const pl = shown(document.querySelector('#p2pad .p2left'));
      if (pl) {
        const top = Math.round((pl.top - fr.top) / scale);
        if (top >= 0 && top < SCREEN_H) {
          leftTop = leftTop > 0 ? Math.min(leftTop, top) : top;
          gapLeft = Math.max(gapLeft, Math.round((pl.right - fr.left) / scale));
        }
      }
      const pr = shown(document.querySelector('#p2pad .p2right'));
      if (pr) {
        const top = Math.round((pr.top - fr.top) / scale);
        if (top >= 0 && top < SCREEN_H) {
          rightTop = rightTop > 0 ? Math.min(rightTop, top) : top;
          const gl = Math.round((pr.left - fr.left) / scale);
          gapRight = gapRight > 0 ? Math.min(gapRight, gl) : gl;
        }
      }
    }
    window.__padTop = rightTop;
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
    get padTop() { return window.__padTop || 0; },
    get gapLeft() { return gapLeft; },
    get gapRight() { return gapRight; },
    // the bottom-left prompt sits just above the left thumb pad
    get promptY() {
      const top = leftTop > 0 ? leftTop : rightTop;
      return top > 0 ? Math.max(120, top - 26) : SCREEN_H - 50;
    },
    // a wide prompt must clear both thumb pads: it sits above the higher one
    get promptTop() {
      const tops = [];
      if (leftTop > 0) tops.push(leftTop);
      if (rightTop > 0) tops.push(rightTop);
      if (!tops.length) return SCREEN_H - 50;
      return Math.max(110, Math.min.apply(null, tops) - 40);
    }
  };
})();
