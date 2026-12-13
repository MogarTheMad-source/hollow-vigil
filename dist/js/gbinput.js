/* Hollow Vigil: input for the Game Boy world.
   The handheld game reads one small api, so the same code answers a keyboard,
   an Xbox pad and the on-screen buttons. Nothing here touches the main game's
   keys: it only reads them. A held button fires once, a held direction in a
   menu steps after a short wait, and a pad that is unplugged simply goes quiet
   until it comes back. */
(function () {
  'use strict';

  const DEAD = 0.45;        // stick deadzone
  const FIRST_WAIT = 13;    // frames a menu waits before it repeats
  const REPEAT = 5;         // frames between repeats after that

  const PAD = {
    a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7,
    select: 8, start: 9, lstick: 10, rstick: 11,
    up: 12, down: 13, left: 14, right: 15
  };

  let frame = 0;
  let prevBtn = [];              // last frame's pad buttons
  let prevPad = false;           // was a pad present last frame
  let justA = false, justB = false, justStart = false, justSelect = false;
  const dirs = { left: false, right: false, up: false, down: false };
  const rep = {};                // per direction: { held, t }

  function pads() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
      return navigator.getGamepads();
    } catch (e) { return null; }
  }

  function padOf() {
    const list = pads();
    if (!list) return null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p && p.connected !== false) return p;
    }
    return null;
  }

  function btn(p, i) {
    if (!p || !p.buttons || !p.buttons[i]) return false;
    const b = p.buttons[i];
    if (typeof b === 'number') return b > 0.5;
    return !!(b.pressed || b.value > 0.5);
  }

  function axis(p, i) {
    if (!p || !p.axes || typeof p.axes[i] !== 'number') return 0;
    return p.axes[i];
  }

  // keyboard is optional: the test harness has none, and neither has a phone
  function key(code) {
    try {
      if (typeof keys === 'undefined' || !keys) return false;
      return !!keys[code];
    } catch (e) { return false; }
  }

  function pressed(code) {
    try {
      if (typeof just === 'undefined' || !just) return false;
      return !!just[code];
    } catch (e) { return false; }
  }

  function readPadDirs(p) {
    const out = { left: false, right: false, up: false, down: false };
    if (!p) return out;
    if (btn(p, PAD.left)) out.left = true;
    if (btn(p, PAD.right)) out.right = true;
    if (btn(p, PAD.up)) out.up = true;
    if (btn(p, PAD.down)) out.down = true;
    const ax = axis(p, 0), ay = axis(p, 1);
    if (Math.abs(ax) > DEAD) {
      if (ax < 0) out.left = true; else out.right = true;
    }
    if (Math.abs(ay) > DEAD) {
      if (ay < 0) out.up = true; else out.down = true;
    }
    return out;
  }

  // one direction at a time: a stick held diagonally still walks straight
  function oneDir(d) {
    if (d.left) return 'left';
    if (d.right) return 'right';
    if (d.up) return 'up';
    if (d.down) return 'down';
    return null;
  }

  function poll() {
    frame++;
    const p = padOf();
    const padDirs = readPadDirs(p);
    const kbDirs = {
      left: key('KeyA') || key('ArrowLeft'),
      right: key('KeyD') || key('ArrowRight'),
      up: key('KeyW') || key('ArrowUp'),
      down: key('KeyS') || key('ArrowDown')
    };
    const merged = {
      left: padDirs.left || kbDirs.left,
      right: padDirs.right || kbDirs.right,
      up: padDirs.up || kbDirs.up,
      down: padDirs.down || kbDirs.down
    };
    const nowDir = oneDir(merged);
    dirs.left = nowDir === 'left';
    dirs.right = nowDir === 'right';
    dirs.up = nowDir === 'up';
    dirs.down = nowDir === 'down';

    // menu repeat: one step at once, then a wait, then a steady walk
    for (const k in rep) rep[k].fresh = false;
    if (nowDir) {
      if (!rep[nowDir]) rep[nowDir] = { held: false, t: 0, fresh: false };
      const r = rep[nowDir];
      if (!r.held) { r.held = true; r.t = 0; r.fresh = true; }
      else {
        r.t++;
        if (r.t === FIRST_WAIT + 1) r.fresh = true;
        else if (r.t > FIRST_WAIT + 1 && (r.t - (FIRST_WAIT + 1)) % REPEAT === 0) r.fresh = true;
      }
    }
    for (const k in rep) if (!dirs[k]) { rep[k].held = false; rep[k].t = 0; }

    const wasPad = prevPad;
    prevPad = !!p;
    if (!p) {
      prevBtn = [];
      justA = justB = justStart = justSelect = false;
      return;
    }
    const cur = [];
    for (let i = 0; i < 18; i++) cur[i] = btn(p, i);
    // a pad that just arrived must not fire its held button on the first frame
    const fresh = !wasPad;
    const edge = function (i) { return !!cur[i] && !fresh && !prevBtn[i]; };
    justA = edge(PAD.a);
    justB = edge(PAD.b);
    justStart = edge(PAD.start);
    justSelect = edge(PAD.select);
    prevBtn = cur;
  }

  function down(dir) {
    return !!dirs[dir];
  }

  function repeat(dir) {
    return !!(rep[dir] && rep[dir].fresh);
  }

  function just_(name) {
    if (name === 'a') return justA || pressed('Enter') || pressed('KeyE') || pressed('Space') || pressed('KeyZ');
    if (name === 'b') return justB || pressed('Escape') || pressed('Backspace') || pressed('KeyX');
    if (name === 'start') return justStart;
    if (name === 'select') return justSelect;
    return false;
  }

  function connected() {
    return !!padOf();
  }

  function label() {
    return connected() ? 'PAD' : 'KEYS';
  }

  // called when the world opens: a button already held must not count as a press
  function reset() {
    const p = padOf();
    const cur = [];
    for (let i = 0; i < 18; i++) cur[i] = btn(p, i);
    prevBtn = cur;
    prevPad = !!p;
    justA = justB = justStart = justSelect = false;
    for (const k in rep) { rep[k].held = false; rep[k].t = 0; rep[k].fresh = false; }
    dirs.left = dirs.right = dirs.up = dirs.down = false;
  }

  function clearKeys() {
    for (const k in rep) rep[k].fresh = false;
    return true;
  }

  window.__GBIN = {
    poll: poll,
    down: down,
    repeat: repeat,
    just: just_,
    connected: connected,
    label: label,
    reset: reset,
    clearKeys: clearKeys,
    get frame() { return frame; }
  };
})();
