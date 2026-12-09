/* Hollow Vigil: Xbox controller support.
   The same code runs on a computer, a phone and a tablet.
   The pad feeds the same input helpers the keyboard uses, so every
   action keeps working when the player rebinds keys.
   Every pad button can be mapped from the pause screen (js/padmap.js). */
(function () {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

  const DEAD = 0.35;
  const STORE = 'hv-pad-v1';

  // button indexes on a standard Xbox pad
  // 0 A  1 B  2 X  3 Y  4 LB  5 RB  6 LT  7 RT  8 VIEW  9 MENU  10 LS  11 RS
  const DEFAULTS = {
    jump: 0, roll: 1, light: 2, heavy: 3, cast: 4, flask: 5, interact: 6, build: 8, pause: 9
  };
  const MAP = Object.assign({}, DEFAULTS);

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function readMap() {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(STORE);
      if (!raw) return;
      const o = JSON.parse(raw);
      for (const k in DEFAULTS) {
        const v = o[k];
        if (typeof v === 'number' && v >= 0 && v <= 15) MAP[k] = v;
      }
    } catch (e) { /* keep defaults */ }
  }
  readMap();

  const prev = {};
  const was = { up: false, down: false, left: false, right: false };
  const tap = { up: false, down: false, left: false, right: false };
  const pad = {
    left: false, right: false, up: false, down: false,
    jumpHeld: false, jump: false, light: false, heavy: false, roll: false,
    cast: false, flask: false, interact: false, build: false, pause: false
  };
  let connected = false;
  let polled = false;         // did this frame already read the pad?
  let buildSel = -1;          // armaments row picked with the pad; -1 = not used
  let lastGp = null;          // the pad read this frame, for the mapping screen

  function clear() {
    for (const k in pad) pad[k] = false;
  }

  function firstPad() {
    try {
      const list = navigator.getGamepads();
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].connected !== false) return list[i];
      }
    } catch (e) { /* no gamepad api */ }
    return null;
  }

  // a pad in hand means the screen buttons are in the way
  function markPad(on) {
    try {
      const b = typeof document !== 'undefined' ? document.body : null;
      if (!b || !b.classList) return;
      if (on) b.classList.add('pad-on');
      else b.classList.remove('pad-on');
    } catch (e) { /* ignore */ }
  }

  if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI &&
      typeof document !== 'undefined' && document.head && document.head.appendChild) {
    const style = document.createElement('style');
    style.textContent = 'body.pad-on .pad{display:none!important}';
    document.head.appendChild(style);
  }

  function held(i) {
    const gp = lastGp;
    if (!gp || !gp.buttons) return false;
    const b = gp.buttons[i];
    return !!(b && (b.pressed || b.value > 0.5));
  }

  function poll() {
    const gp = firstPad();
    lastGp = gp;
    if (!!gp !== connected) {
      connected = !!gp;
      markPad(connected);
    }
    if (!gp) {
      clear();
      was.up = was.down = was.left = was.right = false;
      tap.up = tap.down = tap.left = tap.right = false;
      return;
    }

    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const edge = i => btn(i) && !prev[i];
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;

    pad.left = btn(14) || ax < -DEAD;
    pad.right = btn(15) || ax > DEAD;
    pad.up = btn(12) || ay < -DEAD;
    pad.down = btn(13) || ay > DEAD;

    // menus move one row per press, not one row per frame
    tap.left = pad.left && !was.left;
    tap.right = pad.right && !was.right;
    tap.up = pad.up && !was.up;
    tap.down = pad.down && !was.down;
    was.left = pad.left;
    was.right = pad.right;
    was.up = pad.up;
    was.down = pad.down;

    pad.jumpHeld = btn(MAP.jump);
    pad.jump = edge(MAP.jump);
    pad.roll = edge(MAP.roll);
    pad.light = edge(MAP.light);
    pad.heavy = edge(MAP.heavy);
    pad.cast = edge(MAP.cast);
    pad.flask = edge(MAP.flask);
    pad.interact = edge(MAP.interact);
    pad.build = edge(MAP.build);
    pad.pause = edge(MAP.pause);

    for (let i = 0; i < 16; i++) prev[i] = btn(i);

    // menus read these key edges directly
    const g = (typeof GAME === 'object' && GAME) ? GAME : null;
    const mode = g ? g.mode : '';
    if (mode !== 'play' && mode !== 'build' && mode !== 'padmap') {
      if (tap.up) just.ArrowUp = true;
      if (tap.down) just.ArrowDown = true;
      if (tap.left) just.ArrowLeft = true;
      if (tap.right) just.ArrowRight = true;
    }
    if (pad.jump && mode !== 'padmap') just.Enter = true;
    if (pad.pause) just.Escape = true;
    if (pad.roll && (mode === 'keys' || mode === 'build')) just.Escape = true;
  }

  // ---- armaments screen: pick a row and equip it without a mouse
  function buildPad(g) {
    if (!g || g.mode !== 'build' || !g.run) {
      if (buildSel !== -1) buildSel = -1;
      return;
    }
    if (!connected) return;
    const list = g.run.inventory;
    const pages = Math.max(1, Math.ceil(list.length / 10));
    if (g.buildPage >= pages) g.buildPage = pages - 1;
    if (tap.up || tap.down) {
      buildSel = buildSel < 0 ? 0 : (buildSel + (tap.down ? 1 : 9)) % 10;
      try { sfx('swing'); } catch (e) { /* no audio */ }
      return;
    }
    if (pad.cast) { g.buildPage = Math.max(0, g.buildPage - 1); return; }
    if (pad.flask) { g.buildPage = Math.min(pages - 1, g.buildPage + 1); return; }
    if (pad.jump && buildSel >= 0) {
      // the open tab decides which rows the pad can pick
      const rows = typeof hvBuildList === 'function' ? hvBuildList(g) : list.slice(0, 10);
      const it = rows[buildSel];
      if (it && typeof equipItem === 'function') equipItem(g, it);
    }
  }

  // add the pad to whatever the keyboard already does
  function wrap(name, fn) {
    const base = K[name];
    K[name] = () => base() || fn();
  }
  wrap('left', () => pad.left);
  wrap('right', () => pad.right);
  wrap('jumpHeld', () => pad.jumpHeld);
  wrap('jump', () => pad.jump);
  wrap('light', () => pad.light);
  wrap('heavy', () => pad.heavy);
  wrap('roll', () => pad.roll);
  wrap('cast', () => pad.cast);
  wrap('flask', () => pad.flask);
  wrap('interact', () => pad.interact);
  wrap('build', () => pad.build);
  wrap('pause', () => pad.pause);

  const baseUpdate = update;
  update = function (dt) {
    poll();
    polled = true;
    buildPad(GAME);
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    // a co-op guest sends input from render time: read the pad there too
    if (!polled) poll();
    polled = false;
    baseRender();
    const g = (typeof GAME === 'object' && GAME) ? GAME : null;
    if (!connected || !g) return;
    if (g.mode === 'build' && g.run && buildSel >= 0) {
      const y = 78 + buildSel * 20;
      rect(312, y - 4, 288, 19, 'rgba(232,189,99,0.16)');
      rect(312, y - 4, 2, 19, '#e8bd63');
      text('A EQUIP · LB / RB PAGE', 596, 306, 7, '#e8bd63', 'right');
    }
    if (g.mode === 'paused' && g.level) {
      text('CONTROLLER CONNECTED', W / 2, 300, 7, '#7bd88f', 'center');
      text(TOUCH_UI ? 'START RESUME · A CONFIRM' : 'START / A TO RESUME', W / 2, 311, 7, '#7bd88f', 'center');
    }
  };

  window.addEventListener('gamepadconnected', () => {
    try {
      if (GAME && GAME.level) {
        GAME.banner = { text: 'CONTROLLER READY', sub: 'XBOX PAD CONNECTED', t: 2.4, color: '#8fd6a0' };
      }
    } catch (e) { /* ignore */ }
  });

  window.addEventListener('gamepaddisconnected', () => {
    connected = false;
    lastGp = null;
    markPad(false);
    clear();
  });

  // let the test harness drive a fake pad
  window.__pad = {
    state: pad,
    poll: poll,
    map: MAP,
    defaults: DEFAULTS,
    btn: held,
    reload: readMap,
    get connected() { return connected; },
    get buildSel() { return buildSel; },
    set buildSel(v) { buildSel = v; }
  };
})();
