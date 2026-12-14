/* Hollow Vigil: touch button settings.

   A player on a phone can change how big the on-screen buttons are, how solid
   they look, and how high they sit above the bottom edge. The choice is saved
   in this browser and applied to the same buttons the game already uses.

   It changes nothing about the game itself: the buttons still press the same
   keys, and no rule reads this file. The panel lives on the CONTROLS page of
   the main menu, so it is reachable without a keyboard. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || typeof GAME === 'undefined') return;
  if (typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const ENABLED = (typeof TOUCH_UI !== 'undefined') ? TOUCH_UI : false;
  if (!ENABLED) return;

  const STORE = 'hv-touch-v1';
  const DEFAULT = { size: 1, alpha: 0.55, lift: 0 };
  const SIZE = { min: 0.8, max: 1.4, step: 0.1 };
  const ALPHA = { min: 0.35, max: 0.95, step: 0.1 };
  const LIFT = [0, 30, 60];
  const LIFT_NAME = ['LOW', 'MID', 'HIGH'];

  const state = Object.assign({}, DEFAULT);

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return;
      const o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (typeof o.size === 'number') state.size = clamp(o.size, SIZE.min, SIZE.max);
      if (typeof o.alpha === 'number') state.alpha = clamp(o.alpha, ALPHA.min, ALPHA.max);
      if (typeof o.lift === 'number') state.lift = LIFT.indexOf(o.lift) >= 0 ? o.lift : LIFT[clamp(Math.round(o.lift / 30), 0, 2)];
    } catch (e) { /* bad save: keep defaults */ }
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  function apply() {
    const root = document.documentElement;
    if (!root || !root.style) return;
    root.style.setProperty('--btn-scale', String(state.size));
    root.style.setProperty('--pad-alpha', String(state.alpha));
    root.style.setProperty('--pad-lift', state.lift + 'px');
  }

  load();
  apply();

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  // ---------------------------------------------------------------- the panel
  const PANEL = { x: 100, y: 54, w: 440, h: 252 };
  const ROWS = [
    { id: 'size', label: 'BUTTON SIZE', y: 120 },
    { id: 'alpha', label: 'BUTTON OPACITY', y: 162 },
    { id: 'lift', label: 'BUTTON HEIGHT', y: 204 }
  ];
  const STEP = 36;
  const MINUS_X = 330;
  const PLUS_X = 436;
  const RESET = { x: 150, y: 246, w: 150, h: 30 };
  const DONE = { x: 350, y: 246, w: 150, h: 30 };

  // the door on the CONTROLS page
  const OPEN_BTN = { x: 430, y: 296, w: 170, h: 26 };

  let open = false;

  function inBox(x, y, b) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  function minusBox(row) { return { x: MINUS_X, y: row.y - 7, w: STEP, h: 26 }; }
  function plusBox(row) { return { x: PLUS_X, y: row.y - 7, w: STEP, h: 26 }; }

  function valueText(id) {
    if (id === 'size') return Math.round(state.size * 100) + '%';
    if (id === 'alpha') return Math.round(state.alpha * 100) + '%';
    return LIFT_NAME[LIFT.indexOf(state.lift)] || 'LOW';
  }

  function bump(id, dir) {
    if (id === 'size') {
      state.size = clamp(Math.round((state.size + dir * SIZE.step) * 10) / 10, SIZE.min, SIZE.max);
    } else if (id === 'alpha') {
      state.alpha = clamp(Math.round((state.alpha + dir * ALPHA.step) * 100) / 100, ALPHA.min, ALPHA.max);
    } else {
      const i = Math.max(0, LIFT.indexOf(state.lift));
      state.lift = LIFT[clamp(i + dir, 0, LIFT.length - 1)];
    }
    apply();
    save();
    say('swing');
  }

  function reset() {
    state.size = DEFAULT.size;
    state.alpha = DEFAULT.alpha;
    state.lift = DEFAULT.lift;
    apply();
    save();
    say('pickup');
  }

  function onControlsPage() {
    return !!(window.__menu && window.__menu.page === 'controls');
  }

  function show() {
    open = true;
    say('cast');
  }

  function hide() {
    open = false;
    say('miss');
  }

  function tap() {
    if (typeof mouse === 'undefined' || !mouse.justDown) return false;
    const x = mouse.x, y = mouse.y;
    for (const row of ROWS) {
      if (inBox(x, y, minusBox(row))) { bump(row.id, -1); return true; }
      if (inBox(x, y, plusBox(row))) { bump(row.id, 1); return true; }
    }
    if (inBox(x, y, RESET)) { reset(); return true; }
    if (inBox(x, y, DONE)) { hide(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    if (open) {
      if (GAME.mode !== 'title') open = false;
      else {
        tap();
        if (typeof just !== 'undefined') {
          if (just.Escape || just.Enter || just.Space || just.Backspace || just.KeyK) hide();
          // the menu behind us must not take the same press
          just.Escape = false;
          just.Enter = false;
          just.Space = false;
          just.Backspace = false;
        }
        if (typeof mouse !== 'undefined') mouse.justDown = false;
      }
    } else if (onControlsPage() && typeof mouse !== 'undefined' && mouse.justDown) {
      if (inBox(mouse.x, mouse.y, OPEN_BTN)) {
        show();
        mouse.justDown = false;
      }
    }
    baseUpdate(dt);
  };

  function drawButton() {
    rect(OPEN_BTN.x, OPEN_BTN.y, OPEN_BTN.w, OPEN_BTN.h, 'rgba(143,216,255,0.12)');
    rect(OPEN_BTN.x, OPEN_BTN.y, OPEN_BTN.w, 1, 'rgba(143,216,255,0.6)');
    text('TOUCH SETTINGS', OPEN_BTN.x + OPEN_BTN.w / 2, OPEN_BTN.y + 8, 8, '#a8ecff', 'center');
  }

  function drawPanel() {
    rect(0, 0, W, H, 'rgba(3,4,7,0.72)');
    rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 'rgba(8,10,16,1)');
    rect(PANEL.x, PANEL.y, PANEL.w, 1, 'rgba(232,189,99,0.55)');
    rect(PANEL.x, PANEL.y + PANEL.h - 1, PANEL.w, 1, 'rgba(0,0,0,0.85)');
    rect(PANEL.x, PANEL.y, 1, PANEL.h, 'rgba(232,189,99,0.2)');
    rect(PANEL.x + PANEL.w - 1, PANEL.y, 1, PANEL.h, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[PANEL.x, PANEL.y], [PANEL.x + PANEL.w - 3, PANEL.y], [PANEL.x, PANEL.y + PANEL.h - 3], [PANEL.x + PANEL.w - 3, PANEL.y + PANEL.h - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text('TOUCH CONTROLS', PANEL.x + 18, PANEL.y + 12, 16, '#f0cd7c');
    text('THE SCREEN BUTTONS ONLY  ·  NO GAME RULE CHANGES', PANEL.x + 18, PANEL.y + 36, 6, '#7b8497');
    rect(PANEL.x + 16, PANEL.y + 48, PANEL.w - 32, 1, 'rgba(232,189,99,0.3)');

    for (const row of ROWS) {
      const on = (row.id === 'size' && state.size !== DEFAULT.size) ||
        (row.id === 'alpha' && state.alpha !== DEFAULT.alpha) ||
        (row.id === 'lift' && state.lift !== DEFAULT.lift);
      text(row.label, PANEL.x + 22, row.y, 9, '#e8edf7');
      if (on) text('CHANGED', PANEL.x + 172, row.y + 2, 5, '#7fd2a0');

      const m = minusBox(row), p = plusBox(row);
      const mOn = (row.id === 'size' && state.size > SIZE.min) || (row.id === 'alpha' && state.alpha > ALPHA.min) || (row.id === 'lift' && state.lift > LIFT[0]);
      const pOn = (row.id === 'size' && state.size < SIZE.max) || (row.id === 'alpha' && state.alpha < ALPHA.max) || (row.id === 'lift' && state.lift < LIFT[LIFT.length - 1]);

      rect(m.x, m.y, m.w, m.h, mOn ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
      rect(m.x, m.y, m.w, 1, mOn ? 'rgba(232,189,99,0.7)' : 'rgba(255,255,255,0.08)');
      text('−', m.x + m.w / 2, m.y + 6, 11, mOn ? '#ffe6a8' : '#5f6879', 'center');

      rect(p.x, p.y, p.w, p.h, pOn ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
      rect(p.x, p.y, p.w, 1, pOn ? 'rgba(232,189,99,0.7)' : 'rgba(255,255,255,0.08)');
      text('+', p.x + p.w / 2, p.y + 5, 11, pOn ? '#ffe6a8' : '#5f6879', 'center');

      text(valueText(row.id), m.x + m.w + (p.x - m.x - m.w) / 2, row.y + 1, 10, '#f0cd7c', 'center');
    }

    rect(RESET.x, RESET.y, RESET.w, RESET.h, 'rgba(255,154,106,0.12)');
    rect(RESET.x, RESET.y, RESET.w, 1, 'rgba(255,154,106,0.6)');
    text('RESET TO DEFAULT', RESET.x + RESET.w / 2, RESET.y + 10, 8, '#ffb79a', 'center');

    rect(DONE.x, DONE.y, DONE.w, DONE.h, 'rgba(232,189,99,0.16)');
    rect(DONE.x, DONE.y, DONE.w, 1, 'rgba(232,189,99,0.7)');
    text('DONE', DONE.x + DONE.w / 2, DONE.y + 10, 9, '#ffe6a8', 'center');

    text('TAP + OR −  ·  ESC OR DONE TO CLOSE', W / 2, PANEL.y + PANEL.h - 14, 6, '#5f6879', 'center');
  }

  const baseRender = render;
  render = function () {
    baseRender();
    if (GAME.mode !== 'title') return;
    if (open) drawPanel();
    else if (onControlsPage()) drawButton();
  };

  window.__touch = {
    get open() { return open; },
    get enabled() { return ENABLED; },
    get panel() { return open; },
    state: () => Object.assign({}, state),
    show,
    close: hide,
    set: (k, v) => {
      if (k === 'size') state.size = clamp(Number(v) || DEFAULT.size, SIZE.min, SIZE.max);
      else if (k === 'alpha') state.alpha = clamp(Number(v) || DEFAULT.alpha, ALPHA.min, ALPHA.max);
      else if (k === 'lift') state.lift = LIFT.indexOf(v) >= 0 ? v : LIFT[0];
      else return false;
      apply();
      save();
      return true;
    },
    step: bump,
    reset,
    boxes: {
      panel: PANEL,
      open: OPEN_BTN,
      reset: RESET,
      done: DONE,
      rows: ROWS.map(r => ({ id: r.id, minus: minusBox(r), plus: plusBox(r), y: r.y }))
    }
  };
})();
