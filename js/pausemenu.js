/* Hollow Vigil: the pause screen gets a way back to the title.
   It draws one extra button on the pause panel and listens for M or a tap on
   it. Nothing else on the pause screen changes. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof drawPause !== 'function') return;

  const BOX = { x: 82, y: 288, w: 150, h: 20 };

  function inBox(x, y) {
    return x >= BOX.x && x <= BOX.x + BOX.w && y >= BOX.y && y <= BOX.y + BOX.h;
  }

  function toTitle(g) {
    g.mode = 'title';
    g.level = null;
    g.boss = null;
    try { sfx('miss'); } catch (e) { /* no audio */ }
  }

  // ---------------------------------------------------------------- input
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'paused' && typeof just !== 'undefined') {
      const tap = typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y);
      if (just.KeyM || tap) {
        toTitle(g);
        endFrameInput();
        return;
      }
    }
    baseUpdate(dt);
  };

  // ---------------------------------------------------------------- draw
  const baseDraw = drawPause;
  drawPause = function (g) {
    baseDraw(g);
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      rect(BOX.x, BOX.y, BOX.w, BOX.h, 'rgba(232,189,99,0.14)');
      text('MAIN MENU', BOX.x + BOX.w / 2, BOX.y + 6, 8, '#ffe6a8', 'center');
    } else {
      rect(BOX.x, BOX.y, BOX.w, BOX.h, 'rgba(232,189,99,0.10)');
      rect(BOX.x, BOX.y, BOX.w, 1, 'rgba(232,189,99,0.45)');
      text('M  ·  MAIN MENU', BOX.x + 10, BOX.y + 6, 7, '#e8bd63');
    }
  };

  window.__pausemenu = {
    get box() { return { x: BOX.x, y: BOX.y, w: BOX.w, h: BOX.h }; },
    leave: () => toTitle(GAME)
  };
})();
