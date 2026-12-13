/* Hollow Vigil: the controller screen.
   Every Xbox pad button can be changed from the pause screen. Press P on the
   pause screen (or on the controls screen), pick a row, then press the button
   you want. The map is saved in this browser and read by js/gamepad.js. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof panel !== 'function' || typeof rect !== 'function') return;

  const STORE = 'hv-pad-v1';

  const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS'];
  const MAX_BTN = NAMES.length - 1;

  const ACTIONS = [
    { id: 'jump', label: 'JUMP' },
    { id: 'light', label: 'LIGHT ATTACK' },
    { id: 'heavy', label: 'HEAVY ATTACK' },
    { id: 'roll', label: 'DODGE ROLL' },
    { id: 'cast', label: 'CAST SPELL' },
    { id: 'flask', label: 'DRINK FLASK' },
    { id: 'interact', label: 'INTERACT' },
    { id: 'ability', label: 'WEAPON ABILITY' },
    { id: 'build', label: 'ARMAMENTS' },
    { id: 'pause', label: 'PAUSE' }
  ];

  const PX = 52, PY = 34, PW = 536, PH = 268, TOP = PY + 72, ROWH = 24;

  let sel = 0;
  let waiting = false;
  let deny = 0;
  let prevBtn = [];
  let prevDown = false, prevUp = false;

  function map() {
    return (window.__pad && window.__pad.map) ? window.__pad.map : { jump: 0 };
  }

  function btnName(i) {
    return NAMES[i] || ('BTN ' + i);
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(STORE, JSON.stringify(map())); } catch (e) { /* private mode */ }
  }

  function apply() {
    if (window.__pad && __pad.reload) __pad.reload();
  }

  function setBind(id, i) {
    const m = map();
    const old = m[id];
    for (const k in m) {
      if (k !== id && m[k] === i) m[k] = old;
    }
    m[id] = i;
    save();
    apply();
  }

  function rowAt(x, y) {
    for (let i = 0; i < ACTIONS.length; i++) {
      const col = i < 5 ? 0 : 1;
      const r = i < 5 ? i : i - 5;
      const lx = col ? PX + 284 : PX + 24;
      const ry = TOP + r * ROWH;
      if (x >= lx - 10 && x <= lx + 220 && y >= ry - 4 && y <= ry + 16) return i;
    }
    return -1;
  }

  function open() {
    GAME.mode = 'padmap';
    sel = 0;
    waiting = false;
    deny = 0;
    try { document.body.dataset.mode = 'padmap'; } catch (e) { /* ignore */ }
    try { sfx('cast'); } catch (e) { /* no audio */ }
  }

  function close() {
    GAME.mode = 'paused';
    waiting = false;
    try { document.body.dataset.mode = 'paused'; } catch (e) { /* ignore */ }
    try { sfx('miss'); } catch (e) { /* no audio */ }
  }

  function padDown(i) {
    return !!(window.__pad && __pad.btn && __pad.btn(i));
  }

  function updatePad(g) {
    if (window.__pad && __pad.poll) __pad.poll();
    if (deny > 0) deny = Math.max(0, deny - 1 / 60);

    const now = [];
    for (let i = 0; i <= MAX_BTN; i++) now.push(padDown(i));

    const tapPad = i => now[i] && !prevBtn[i];
    const pad = (window.__pad && window.__pad.state) ? window.__pad.state : null;

    if (waiting) {
      // B always cancels the pick; the other buttons are the new binding
      if (just.Escape || tapPad(1)) { waiting = false; waitingDenied(); prevBtn = now; return; }
      for (let i = 0; i <= MAX_BTN; i++) {
        if (i === 1) continue;
        if (tapPad(i)) {
          setBind(ACTIONS[sel].id, i);
          waiting = false;
          try { sfx('pickup'); } catch (e) { /* no audio */ }
          prevBtn = now;
          return;
        }
      }
      // the d-pad is movement: say no instead of taking it
      for (let i = 12; i <= 15; i++) {
        if (tapPad(i)) { deny = 1.4; try { sfx('miss'); } catch (e) { /* no audio */ } }
      }
      prevBtn = now;
      return;
    }

    if (just.ArrowUp) sel = (sel + ACTIONS.length - 1) % ACTIONS.length;
    if (just.ArrowDown) sel = (sel + 1) % ACTIONS.length;
    if (just.ArrowLeft) sel = Math.max(0, sel - 5);
    if (just.ArrowRight) sel = Math.min(ACTIONS.length - 1, sel + 5);
    if (pad) {
      if (pad.down && !prevDown) sel = (sel + 1) % ACTIONS.length;
      if (pad.up && !prevUp) sel = (sel + ACTIONS.length - 1) % ACTIONS.length;
      prevDown = pad.down;
      prevUp = pad.up;
    }

    if (mouse.justDown) {
      const i = rowAt(mouse.x, mouse.y);
      if (i >= 0) {
        if (i === sel) { waiting = true; try { sfx('cast'); } catch (e) { /* no audio */ } }
        else { sel = i; try { sfx('swing'); } catch (e) { /* no audio */ } }
        prevBtn = now;
        return;
      }
    }
    // a pad picks the row with A, then the next button becomes that action
    if (tapPad(0)) {
      waiting = true;
      try { sfx('cast'); } catch (e) { /* no audio */ }
      prevBtn = now;
      return;
    }
    if (just.Enter || just.Space) {
      waiting = true;
      try { sfx('cast'); } catch (e) { /* no audio */ }
      prevBtn = now;
      return;
    }
    if (just.KeyR) {
      const m = map();
      const d = (window.__pad && __pad.defaults) ? __pad.defaults : {};
      for (const k in d) m[k] = d[k];
      save();
      apply();
      try { sfx('flask'); } catch (e) { /* no audio */ }
    }
    if (just.Escape || just.Backspace || just.KeyP) close();
    prevBtn = now;
  }

  function waitingDenied() {
    try { sfx('miss'); } catch (e) { /* no audio */ }
  }

  function drawPad(g) {
    rect(0, 0, W, H, 'rgba(4,5,9,0.88)');
    panel(PX, PY, PW, PH);
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.55)');
    rect(PX, PY, 1, PH, 'rgba(232,189,99,0.2)');
    rect(PX + PW - 1, PY, 1, PH, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text('CONTROLLER', W / 2, PY + 10, 22, '#f0cd7c', 'center');
    rect(PX + 20, PY + 40, PW - 40, 1, 'rgba(232,189,99,0.3)');
    const live = !!(window.__pad && __pad.connected);
    text(live ? 'D-PAD PICK A ROW  ·  A  ·  THEN THE BUTTON YOU WANT' : 'NO PAD FOUND  ·  PLUG IN AN XBOX CONTROLLER',
      W / 2, PY + 46, 7, live ? '#8b93a6' : '#d38b7c', 'center');

    for (let i = 0; i < ACTIONS.length; i++) {
      const col = i < 5 ? 0 : 1;
      const r = i < 5 ? i : i - 5;
      const lx = col ? PX + 284 : PX + 24;
      const kx = col ? PX + 512 : PX + 252;
      const ry = TOP + r * ROWH;
      const on = i === sel;
      if (on) {
        rect(lx - 8, ry - 3, kx - lx + 16, 18, 'rgba(232,189,99,0.10)');
        rect(lx - 8, ry - 3, 2, 18, '#e8bd63');
      }
      text(ACTIONS[i].label, lx, ry + 1, 8, on ? '#ffe6a8' : '#9aa3b2');
      const wait = on && waiting;
      const txt = wait ? (deny > 0 ? 'NOT ALLOWED' : 'PRESS A BUTTON') : btnName(map()[ACTIONS[i].id]);
      const cw = wait ? 100 : 44;
      rect(kx - cw, ry - 3, cw, 16, wait ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.05)');
      rect(kx - cw, ry - 3, cw, 1, wait ? '#e8bd63' : 'rgba(255,255,255,0.10)');
      text(txt, kx - 5, ry + 1, wait ? 7 : 8, wait ? '#ffe6a8' : '#e8edf7', 'right');
    }

    const fy = PY + PH - 44;
    rect(PX + 20, fy - 12, PW - 40, 1, 'rgba(120,132,156,0.2)');
    text('R', PX + 24, fy, 8, '#e8bd63');
    text('RESET TO DEFAULT', PX + 42, fy + 1, 7, '#98a2b8');
    text('PAD MAP', PX + 186, fy, 8, '#e8bd63');
    text('ONLY THE PAD, KEYS STAY AS THEY ARE', PX + 262, fy + 1, 7, '#98a2b8');
    text('ESC', PX + 24, fy + 18, 8, '#e8bd63');
    text('BACK', PX + 52, fy + 19, 7, '#98a2b8');
    text('D-PAD MOVES  ·  A PICKS  ·  B BACK', PX + PW - 24, fy + 19, 7, '#6f7a90', 'right');
    text('YOUR PAD BUTTONS ARE SAVED ON THIS COMPUTER', W / 2, PY + PH - 26, 7, '#5f6879', 'center');
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g.mode === 'padmap') {
      updatePad(g);
      endFrameInput();
      return;
    }
    if ((g.mode === 'paused' && g.level) || g.mode === 'keys') {
      if (just.KeyP) { open(); endFrameInput(); return; }
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (g.mode === 'padmap' && g.level) drawPad(g);
    if (!TOUCH_UI && g.mode === 'paused' && g.level) {
      const on = !!(window.__input && window.__input.pad && window.__input.pad());
      text(on ? 'VIEW  ·  PAD BUTTONS' : 'PRESS P FOR PAD BUTTONS', W / 2, 264, 7, '#8b93a6', 'center');
    }
  };

  window.__padmap = {
    actions: ACTIONS,
    names: NAMES,
    open, close,
    bind: setBind,
    get sel() { return sel; },
    get waiting() { return waiting; },
    get map() { return map(); }
  };
})();
