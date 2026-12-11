/* Hollow Vigil: the pause screen gets a way back to the title.
   It draws one extra button on the pause panel and listens for M or a tap on
   it. Nothing else on the pause screen changes. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof drawPause !== 'function') return;

  const BOX = { x: 82, y: 288, w: 150, h: 20 };
  const GB = { x: 240, y: 288, w: 170, h: 20 };

  function inBox(x, y, b) {
    const r = b || BOX;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // the permanent door only exists after the first Game Boy boss falls
  function gbOpen() {
    const gb = window.__gb;
    return !!(gb && gb.travel);
  }

  function toGameBoy(g) {
    const gb = window.__gb;
    if (!gb || !gb.travel || !gb.enterMenu()) return false;
    try { sfx('level'); } catch (e) { /* no audio */ }
    return true;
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
      const tapGb = gbOpen() && typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y, GB);
      if (just.KeyM || tap) {
        toTitle(g);
        endFrameInput();
        return;
      }
      if ((just.KeyG || tapGb) && toGameBoy(g)) {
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
    if (gbOpen()) {
      const on = TOUCH_UI;
      rect(GB.x, GB.y, GB.w, GB.h, 'rgba(159,232,106,0.12)');
      rect(GB.x, GB.y, GB.w, 1, 'rgba(159,232,106,0.55)');
      text(on ? 'GAME BOY WORLD' : 'G  ·  GAME BOY WORLD',
        on ? GB.x + GB.w / 2 : GB.x + 10, GB.y + 6, 7, '#9fe86a', on ? 'center' : 'left');
    }
  };

  window.__pausemenu = {
    get box() { return { x: BOX.x, y: BOX.y, w: BOX.w, h: BOX.h }; },
    get gbBox() { return gbOpen() ? { x: GB.x, y: GB.y, w: GB.w, h: GB.h } : null; },
    get canGameBoy() { return gbOpen(); },
    gameboy: () => toGameBoy(GAME),
    leave: () => toTitle(GAME)
  };
})();
