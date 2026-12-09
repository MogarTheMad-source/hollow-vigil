/* Hollow Vigil: Xbox controller support.
   The pad feeds the same input helpers the keyboard uses, so every
   action keeps working when the player rebinds keys. */
(function () {
  if (TOUCH_UI) return;
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

  const DEAD = 0.4;
  const prev = {};
  const pad = {
    left: false, right: false, up: false, down: false,
    jumpHeld: false, jump: false, light: false, heavy: false, roll: false,
    cast: false, flask: false, interact: false, build: false, pause: false
  };
  let connected = false;

  function clear() {
    for (const k in pad) pad[k] = false;
  }

  function firstPad() {
    try {
      const list = navigator.getGamepads();
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].connected) return list[i];
      }
    } catch (e) { /* no gamepad api */ }
    return null;
  }

  function poll() {
    const gp = firstPad();
    connected = !!gp;
    if (!gp) { clear(); return; }

    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const edge = i => btn(i) && !prev[i];
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;

    pad.left = btn(14) || ax < -DEAD;
    pad.right = btn(15) || ax > DEAD;
    pad.up = btn(12) || ay < -DEAD;
    pad.down = btn(13) || ay > DEAD;

    pad.jumpHeld = btn(0);
    pad.jump = edge(0);
    pad.roll = edge(1);
    pad.light = edge(2) || edge(7);
    pad.heavy = edge(3);
    pad.cast = edge(4);
    pad.flask = edge(5);
    pad.interact = edge(6);
    pad.build = edge(8);
    pad.pause = edge(9);

    for (let i = 0; i < 16; i++) prev[i] = btn(i);

    // menus read these key edges directly
    const g = (typeof GAME === 'object' && GAME) ? GAME : null;
    const mode = g ? g.mode : '';
    if (pad.up) just.ArrowUp = true;
    if (pad.down) just.ArrowDown = true;
    if (pad.jump) just.Enter = true;
    if (pad.pause) just.Escape = true;
    if (pad.roll && (mode === 'keys' || mode === 'build')) just.Escape = true;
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
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (connected && g && g.mode === 'paused' && g.level) {
      text('CONTROLLER CONNECTED', W / 2, 262, 7, '#7bd88f', 'center');
    }
  };

  window.addEventListener('gamepadconnected', () => {
    try {
      if (GAME && GAME.level) {
        GAME.banner = { text: 'CONTROLLER READY', sub: 'XBOX PAD CONNECTED', t: 2.4, color: '#8fd6a0' };
      }
    } catch (e) { /* ignore */ }
  });

  // let the test harness drive a fake pad
  window.__pad = { state: pad, poll: poll };
})();
