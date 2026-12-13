/* Hollow Vigil: Xbox controller support.
   The same code runs on a computer, a phone and a tablet.
   The pad feeds the same input helpers the keyboard uses, so every
   action keeps working when the player rebinds keys.
   Every pad button can be mapped from the pause screen (js/padmap.js).

   Default Xbox map:
     A jump · X attack · B roll · Y cast · LT item · RT heavy attack
     LB interact · VIEW armaments · MENU pause
     Left stick / D-pad move · D-pad, LB, RB, A and B drive the menus.
     In play: D-pad down swaps the spell, D-pad up swaps the summon,
     Y+X together calls the summon. */
(function () {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

  const DEAD = 0.28;          // stick drift never moves the knight
  const STORE = 'hv-pad-v1';

  // button indexes on a standard Xbox pad
  // 0 A  1 B  2 X  3 Y  4 LB  5 RB  6 LT  7 RT  8 VIEW  9 MENU  10 LS  11 RS
  const DEFAULTS = {
    jump: 0, roll: 1, light: 2, heavy: 7, cast: 3,
    flask: 6, interact: 4, ability: 10, build: 8, pause: 9
  };
  const MAP = Object.assign({}, DEFAULTS);

  // the map the first controller build saved. A player who never changed it
  // gets the new Xbox layout; a custom map is kept.
  const OLD_DEFAULTS = {
    jump: 0, roll: 1, light: 2, heavy: 3, cast: 4, flask: 5, interact: 6, build: 8, pause: 9
  };

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function writeMap() {
    const s = store();
    if (!s) return;
    try { s.setItem(STORE, JSON.stringify(MAP)); } catch (e) { /* private mode */ }
  }

  function readMap() {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(STORE);
      if (!raw) return;
      const o = JSON.parse(raw);
      let old = true;
      for (const k in OLD_DEFAULTS) if (o[k] !== OLD_DEFAULTS[k]) old = false;
      if (old) {
        for (const k in DEFAULTS) MAP[k] = DEFAULTS[k];
        writeMap();
        return;
      }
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
    dpadLeft: false, dpadRight: false,
    jumpHeld: false, jump: false, light: false, heavy: false, roll: false,
    cast: false, flask: false, interact: false, ability: false, build: false, pause: false,
    prevTab: false, nextTab: false, axisX: 0, axisY: 0
  };
  let connected = false;
  let polled = false;         // did this frame already read the pad?
  let swapped = readSwap();   // which pad belongs to Player 1
  const padB = {
    left: false, right: false, up: false, down: false,
    jumpHeld: false, jump: false, light: false, heavy: false, roll: false,
    cast: false, flask: false, interact: false, ability: false, build: false, pause: false,
    axisX: 0, axisY: 0
  };
  const prevB = {};
  let connectedB = false;
  let lastGpB = null;
  let buildSel = -1;          // armaments row picked with the pad; -1 = not used
  let pauseSel = 0;           // pause screen: index into __pausemenu.options()
  let lastGp = null;          // the pad read this frame, for the mapping screen

  // ---------------------------------------------------------------- device
  // The last device the player touched. Prompts and the on-screen keyboard
  // read it, so a pad in hand never sees "PRESS ENTER" on the screen.
  let lastDevice = 'key';
  const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', e => {
      if (e && NAV_KEYS.indexOf(e.code) >= 0) lastDevice = 'key';
    });
  }

  function navState() {
    return {
      up: tap.up, down: tap.down, left: tap.left, right: tap.right,
      a: pad.jump, b: pad.roll, x: pad.light, y: pad.cast,
      lb: pad.prevTab, rb: pad.nextTab, start: pad.pause, view: pad.build,
      connected: !!connected
    };
  }
  let navUsed = false;
  function padActive() { return !!connected && lastDevice === 'pad'; }
  let bothHeld = false;       // Y+X together: call the summon

  function clear() {
    for (const k in pad) {
      if (k === 'axisX' || k === 'axisY') pad[k] = 0;
      else pad[k] = false;
    }
  }

  function clearB() {
    for (const k in padB) {
      if (k === 'axisX' || k === 'axisY') padB[k] = 0;
      else padB[k] = false;
    }
    lastGpB = null;
  }

  function readSwap() {
    try { return localStorage.getItem('hv-coop-pads') === '1'; } catch (e) { return false; }
  }

  function writeSwap() {
    try { localStorage.setItem('hv-coop-pads', swapped ? '1' : '0'); } catch (e) { /* private mode */ }
  }

  // two pads, two knights: the first connected pad is Player 1, the next is
  // Player 2. Swapping hands the two pads over without unplugging anything.
  function padList() {
    try {
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      const out = [];
      for (let i = 0; i < list.length; i++) {
        const gp = list[i];
        if (gp && (gp.connected === undefined || gp.connected !== false)) out.push(gp);
      }
      return out;
    } catch (e) { return []; }
  }

  function firstPad() {
    const list = padList();
    if (!list.length) return null;
    return list[swapped && list.length > 1 ? 1 : 0];
  }

  function secondPad() {
    const list = padList();
    if (list.length < 2) return null;
    return list[swapped ? 0 : 1];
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

  // the keyboard wins when a key is held, then the D-pad, then the stick
  function keyboardX() {
    const b = (window.__keys && window.__keys.binds) ? window.__keys.binds : null;
    const l = (b && keys[b.left]) || keys.ArrowLeft || keys.KeyA;
    const r = (b && keys[b.right]) || keys.ArrowRight || keys.KeyD;
    return (r ? 1 : 0) - (l ? 1 : 0);
  }

  function poll() {
    const g0 = (typeof GAME === 'object' && GAME) ? GAME : null;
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

    // smooth stick: nothing inside the deadzone, a gentle ramp after it
    const mag = Math.abs(ax);
    pad.axisX = mag <= DEAD ? 0 : (ax < 0 ? -1 : 1) * Math.min(1, (mag - DEAD) / (1 - DEAD));
    const magY = Math.abs(ay);
    pad.axisY = magY <= DEAD ? 0 : (ay < 0 ? -1 : 1) * Math.min(1, (magY - DEAD) / (1 - DEAD));

    const dUp = btn(12), dDown = btn(13), dLeft = btn(14), dRight = btn(15);
    pad.dpadLeft = dLeft;
    pad.dpadRight = dRight;
    pad.left = dLeft || ax < -DEAD;
    pad.right = dRight || ax > DEAD;
    pad.up = dUp || ay < -DEAD;
    pad.down = dDown || ay > DEAD;

    // menus move one row per press, not one row per frame. The stick is left
    // out of this on purpose, so drift cannot walk through a menu.
    tap.left = dLeft && !was.left;
    tap.right = dRight && !was.right;
    tap.up = dUp && !was.up;
    tap.down = dDown && !was.down;
    was.left = dLeft;
    was.right = dRight;
    was.up = dUp;
    was.down = dDown;

    pad.jumpHeld = btn(MAP.jump);
    pad.jump = edge(MAP.jump);
    pad.roll = edge(MAP.roll);
    pad.light = edge(MAP.light);
    pad.heavy = edge(MAP.heavy);
    pad.cast = edge(MAP.cast);
    pad.ability = edge(MAP.ability);
    pad.flask = edge(MAP.flask);
    pad.interact = edge(MAP.interact);
    pad.build = edge(MAP.build);
    pad.pause = edge(MAP.pause);
    // View + Menu is the event testing hold. While both are down the two
    // normal menu presses stay out of the game.
    if (btn(8) && btn(9)) { pad.build = false; pad.pause = false; }
    pad.prevTab = edge(4);
    pad.nextTab = edge(5);

    // in play: D-pad down swaps the spell, D-pad up opens the summon panel,
    // RB calls the chosen summon, and Y+X together still calls it
    const inPlay = !!(g0 && g0.mode === 'play');
    const both = btn(MAP.cast) && btn(MAP.light);
    if (inPlay && tap.down && typeof mouse !== 'undefined') mouse.wheel = 1;
    if (inPlay && tap.up && window.__summon) window.__summon.padUp(1);
    if (inPlay && pad.nextTab && window.__summon) window.__summon.padSummon(1);
    if (inPlay && both && !bothHeld && window.__summon) {
      pad.cast = false;
      window.__summon.call();
    }
    bothHeld = both;

    // any pad activity hands the prompts over to the pad
    if (btn(0) || btn(1) || btn(2) || btn(3) || btn(8) || btn(9) || btn(12) || btn(13) || btn(14) || btn(15) ||
        Math.abs(ax) > 0.35 || Math.abs(ay) > 0.35) lastDevice = 'pad';

    for (let i = 0; i < 16; i++) prev[i] = btn(i);

    // menus read these key edges directly
    const g = g0;
    const mode = g ? g.mode : '';
    const playing = mode === 'play';
    const padmap = mode === 'padmap';
    // the dev menu reads the pad itself, as edges: writing key edges as well
    // would deliver every D-pad press twice
    const dev = mode === 'dev' && !!(window.__dev && window.__dev.isOpen);
    // the summon panel is a menu of its own: D-pad steps, A picks, RB calls, B closes
    let handedOver = false;
    if (mode === 'summon' && window.__summon) {
      if (tap.up) window.__summon.padUp(1);
      if (tap.down) window.__summon.padDown(1);
      if (pad.jump) { window.__summon.confirm(1); handedOver = true; }
      if (pad.roll) { window.__summon.closePanel(); handedOver = true; }
      if (pad.nextTab) window.__summon.padSummon(1);
    }
    // the on-screen keyboard reads the pad itself: no menu key may leak behind it
    const typing = !!(window.__padtype && window.__padtype.open);
    if (!typing && !playing && !padmap && !dev && !handedOver) {
      // the armaments screen picks rows in buildPad, so it gets no up/down here
      if (mode !== 'build') {
        if (tap.up) just.ArrowUp = true;
        if (tap.down) just.ArrowDown = true;
      }
      if (tap.left) just.ArrowLeft = true;
      if (tap.right) just.ArrowRight = true;
      if (pad.prevTab) just.ArrowLeft = true;
      if (pad.nextTab) just.ArrowRight = true;
    }
    if (!typing && !playing && !padmap && !dev && !handedOver && mode !== 'paused') {
      // A picks, B backs out of the open menu
      if (pad.jump) just.Enter = true;
      if (pad.roll) just.Escape = true;
    }
    if (mode === 'paused' && g && g.level) {
      const pm = window.__pausemenu;
      const n = (pm && pm.options) ? Math.max(1, pm.options().length) : 2;
      if (pauseSel >= n) pauseSel = 0;
      if (tap.up || tap.down) pauseSel = (pauseSel + 1) % n;
      // Y opens the five save files, the same door the L key opens
      if (pad.cast && window.__save && window.__save.openSlots) window.__save.openSlots();
      // VIEW opens the controller map, the same door the P key opens. The
      // screen loads after this file, so open it here instead of leaving a
      // key edge for a wrapper that has already run this frame.
      if (pad.build && window.__padmap) {
        if (window.__padmap.open) window.__padmap.open();
        just.KeyP = true;
      }
    }
    if (mode === 'padmap') {
      // B cancels a pending binding inside the screen; otherwise it leaves
      const pm = window.__padmap;
      if (pad.pause || (pad.roll && pm && !pm.waiting)) { if (pm && pm.close) pm.close(); }
      if (pad.roll) just.Escape = true;
    }
    if (mode === 'slots') {
      // X starts a new run in the slot, Y asks to delete it
      if (pad.light) just.KeyN = true;
      if (pad.cast) just.KeyD = true;
    }
    if (mode === 'keep' && pad.cast) just.KeyN = true;   // Y renames the knight
  }

  // ---- armaments screen: pick a row and equip it without a mouse
  function buildPad(g) {
    if (!g || g.mode !== 'build' || !g.run) {
      if (buildSel !== -1) buildSel = -1;
      return;
    }
    // another knight's armaments screen belongs to that knight's pad
    if (g.menuWho && g.menuWho !== 1) { if (buildSel !== -1) buildSel = -1; return; }
    if (!connected) return;
    if (tap.up || tap.down) {
      const dir = tap.down ? 1 : -1;
      if (buildSel < 0) {
        buildSel = 0;
      } else if (buildSel + dir >= 0 && buildSel + dir < 10) {
        buildSel += dir;
      } else if (typeof hvBuildScroll === 'function') {
        // at the edge of the screen, keep the cursor and move the list
        hvBuildScroll(g, dir);
      }
      try { sfx('swing'); } catch (e) { /* no audio */ }
      return;
    }
    if (pad.jump && buildSel >= 0) {
      // the open tab decides which rows the pad can pick
      const rows = typeof hvBuildList === 'function' ? hvBuildList(g) : g.run.inventory.slice(0, 10);
      const it = rows[buildSel];
      if (it && it.kind === 'key') {
        // A picks a key item first, a second A uses it on purpose
        if (g.buildKeySel === it.uid && window.__packs && window.__packs.useKey) {
          if (window.__packs.useKey(g)) return;
        }
        g.buildKeySel = it.uid;
        return;
      }
      if (it && typeof equipItem === 'function') equipItem(g, it);
    }
  }

  // ---- the second pad: Player 2 only, never the menus, never Player 1
  function pollB() {
    const gp = secondPad();
    lastGpB = gp;
    if (!!gp !== connectedB) {
      connectedB = !!gp;
      if (connectedB) {
        try {
          if (GAME && GAME.level) GAME.banner = { text: 'PLAYER 2 PAD READY', sub: 'PAD 2 CONTROLS PLAYER 2', t: 2.4, color: '#a8ecff' };
        } catch (e) { /* ignore */ }
      }
    }
    if (!gp) { clearB(); return; }

    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const edge = i => btn(i) && !prevB[i];
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    const mag = Math.abs(ax);
    padB.axisX = mag <= DEAD ? 0 : (ax < 0 ? -1 : 1) * Math.min(1, (mag - DEAD) / (1 - DEAD));
    padB.axisY = ay <= DEAD && ay >= -DEAD ? 0 : (ay < 0 ? -1 : 1) * Math.min(1, (Math.abs(ay) - DEAD) / (1 - DEAD));
    padB.left = btn(14) || ax < -DEAD;
    padB.right = btn(15) || ax > DEAD;
    padB.up = btn(12);
    padB.down = btn(13);
    padB.jumpHeld = btn(MAP.jump);
    padB.jump = edge(MAP.jump);
    padB.roll = edge(MAP.roll);
    padB.light = edge(MAP.light);
    padB.heavy = edge(MAP.heavy);
    padB.cast = edge(MAP.cast);
    padB.ability = edge(MAP.ability);
    padB.flask = edge(MAP.flask);
    padB.interact = edge(MAP.interact);
    padB.build = edge(MAP.build);
    padB.pause = edge(MAP.pause);
    // Player 2's own summon controls: D-pad up opens and steps, RB calls
    const upEdge = btn(12) && !prevB[12];
    const downEdge = btn(13) && !prevB[13];
    const rbEdge = btn(5) && !prevB[5];
    const aEdge = btn(MAP.jump) && !prevB[MAP.jump];
    const bEdge = btn(MAP.roll) && !prevB[MAP.roll];
    for (let i = 0; i < 16; i++) prevB[i] = btn(i);
    if (window.__summon && GAME && (GAME.mode === 'play' || GAME.mode === 'summon')) {
      if (upEdge) window.__summon.padUp(2);
      if (downEdge) window.__summon.padDown(2);
      if (rbEdge) window.__summon.padSummon(2);
      if (GAME.mode === 'summon') {
        if (aEdge) window.__summon.confirm(2);
        if (bEdge) window.__summon.closePanel();
      }
    }
  }

  // add the pad to whatever the keyboard already does
  function wrap(name, fn) {
    const base = K[name];
    K[name] = () => (typeof base === 'function' ? base() : false) || fn();
  }
  // the keyboard wins: an opposite stick must not cancel a held key
  const baseLeft = K.left, baseRight = K.right;
  K.left = () => baseLeft() || (keyboardX() === 0 && pad.left);
  K.right = () => baseRight() || (keyboardX() === 0 && pad.right);
  wrap('jumpHeld', () => pad.jumpHeld);
  wrap('jump', () => pad.jump);
  wrap('light', () => pad.light);
  wrap('heavy', () => pad.heavy);
  wrap('roll', () => pad.roll);
  wrap('cast', () => pad.cast);
  wrap('ability', () => pad.ability);
  wrap('flask', () => pad.flask);
  wrap('interact', () => pad.interact);
  // LB at a burnt ember buys a flask. It is pad only, so the keys keep K.buy
  K.padBuy = () => !!pad.interact;
  wrap('build', () => pad.build);
  wrap('pause', () => pad.pause);

  // one movement value: keyboard, then D-pad, then the analog stick
  K.moveX = () => {
    const k = keyboardX();
    if (k !== 0) return k;
    if (pad.dpadLeft) return -1;
    if (pad.dpadRight) return 1;
    return pad.axisX;
  };

  // The shipped player code has one walking speed. Keep its acceleration and
  // cap the speed to how far the stick is pushed, so half a stick is half speed.
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    const p = who || (g && g.player);
    baseUpdatePlayer(g, dt, who);
    // the analog cap is Player 1's pad only; Player 2 uses its own state
    if (who && who !== g.player) return;
    if (!p || !connected || p.dead) return;
    if (keyboardX() !== 0) return;              // a key always wins
    if (p.state !== 'move' && p.state !== 'idle') return;
    const a = pad.axisX;
    if (a === 0) return;
    const top = Math.abs(a) * 124 * (g.stats.moveSpd || 1);
    p.vx = (a > 0 ? 1 : -1) * Math.min(Math.abs(p.vx), top);
  };

  let resumeNow = false;
  let leaveNow = false;
  let gbNow = false;
  let keepNow = false;

  const baseUpdate = update;
  update = function (dt) {
    poll();
    pollB();
    polled = true;
    const g = GAME;
    if (g && g.mode === 'paused' && g.level) {
      if (pad.jump) {
        const pm = window.__pausemenu;
        const ids = (pm && pm.options) ? pm.options() : ['resume', 'menu'];
        const pickId = ids[pauseSel] || 'resume';
        if (pickId === 'menu') leaveNow = true;
        else if (pickId === 'gb') gbNow = true;
        else if (pickId === 'keep') keepNow = true;
        else resumeNow = true;
      }
      if (pad.roll) resumeNow = true;
    }
    buildPad(g);
    baseUpdate(dt);
    if (gbNow) {
      gbNow = false;
      if (window.__pausemenu && window.__pausemenu.gameboy) window.__pausemenu.gameboy();
    } else if (keepNow) {
      keepNow = false;
      if (window.__pausemenu && window.__pausemenu.keep) window.__pausemenu.keep();
      pauseSel = 0;
    } else if (leaveNow) {
      leaveNow = false;
      if (window.__pausemenu) window.__pausemenu.leave();
      else if (GAME) GAME.mode = 'title';
    } else if (resumeNow) {
      resumeNow = false;
      if (GAME && GAME.mode === 'paused') GAME.mode = 'play';
      pauseSel = 0;
    }
  };

  const baseRender = render;
  render = function () {
    // a co-op guest sends input from render time: read the pad there too
    if (!polled) poll();
    pollB();
    polled = false;
    baseRender();
    const g = (typeof GAME === 'object' && GAME) ? GAME : null;
    if (!connected || !g) return;
    if (g.mode === 'build' && g.run && buildSel >= 0) {
      const y = 78 + buildSel * 20;
      rect(312, y - 4, 288, 19, 'rgba(232,189,99,0.16)');
      rect(312, y - 4, 2, 19, '#e8bd63');
      text('A EQUIP · LB / RB TAB', 596, 306, 7, '#e8bd63', 'right');
    }
    if (g.mode === 'paused' && g.level) {
      const pm = window.__pausemenu;
      const ids = (pm && pm.options) ? pm.options() : ['resume', 'menu'];
      const id = ids[pauseSel] || 'resume';
      const hi = id === 'menu' ? (pm && pm.box) || { x: 82, y: 288, w: 150, h: 20 }
        : id === 'gb' ? (pm && pm.gbBox)
          : id === 'keep' ? (pm && pm.keepBox)
            : { x: 236, y: 287, w: 168, h: 18 };
      if (!hi) return;
      rect(hi.x, hi.y, hi.w, hi.h, 'rgba(232,189,99,0.14)');
      rect(hi.x, hi.y, hi.w, 1, 'rgba(232,189,99,0.5)');
      text('PAD  A PICK  ·  B BACK', W - 66, 306, 6, '#7bd88f', 'right');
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
    // a pad that leaves only takes its own knight's input with it
    const list = padList();
    connected = list.length > 1 || list.length === 1;
    if (!list.length) { connected = false; lastGp = null; markPad(false); clear(); }
    connectedB = padList().length > 1;
    if (!connectedB) clearB();
  });

  // let the test harness drive a fake pad
  window.__pad2 = {
    state: padB,
    get connected() { return connectedB; },
    btn: i => { const gp = lastGpB; if (!gp) return false; const b = gp.buttons[i]; return !!(b && (b.pressed || b.value > 0.5)); }
  };

  // ---------------------------------------------------------------- pad UI
  // One place for the pad's menu edges and for the words on the screen, so a
  // pad in hand never reads "PRESS ENTER".
  window.__input = {
    pad: padActive,
    device: () => lastDevice,
    connected: () => !!connected,
    nav: navState,
    // the label for an action, in the language of the device in hand
    key: (id) => {
      const on = padActive();
      switch (id) {
        case 'enter': case 'confirm': case 'a': return on ? 'A' : 'ENTER';
        case 'back': case 'cancel': case 'b': return on ? 'B' : 'ESC';
        case 'updown': return on ? 'D-PAD' : 'UP / DOWN';
        case 'leftright': return on ? 'D-PAD' : 'LEFT / RIGHT';
        case 'tabs': return on ? 'LB / RB' : 'LEFT / RIGHT';
        case 'x': return on ? 'X' : 'DEL';
        case 'y': return on ? 'Y' : 'ENTER';
        case 'lb': return on ? 'LB' : '[';
        case 'rb': return on ? 'RB' : ']';
        case 'lt': return on ? 'LT' : 'Q';
        case 'rt': return on ? 'RT' : 'SHIFT';
        case 'start': return on ? 'MENU' : 'ESC';
        case 'view': return on ? 'VIEW' : 'TAB';
        case 'interact': return on ? 'LB' : ((window.__keys && window.__keys.name) ? window.__keys.name(window.__keys.binds.interact) : 'E');
        case 'build': return on ? 'VIEW' : ((window.__keys && window.__keys.name) ? window.__keys.name(window.__keys.binds.build) : 'TAB');
        case 'pause': return on ? 'MENU' : ((window.__keys && window.__keys.name) ? window.__keys.name(window.__keys.binds.pause) : 'ESC');
        default: return on ? 'A' : 'ENTER';
      }
    }
  };

  window.__pad = {
    state: pad,
    get swapped() { return swapped; },
    swap: () => { swapped = !swapped; writeSwap(); return swapped; },
    info: () => {
      const list = padList();
      if (!list.length) return 'NO PADS  ·  PLAYER 2 USES THE SECOND KEYS';
      if (list.length < 2) return 'ONE PAD  ·  PLAYER 2 USES THE SECOND KEYS';
      return 'P1 = PAD ' + (swapped ? 2 : 1) + '  ·  P2 = PAD ' + (swapped ? 1 : 2);
    },
    poll: poll,
    map: MAP,
    defaults: DEFAULTS,
    oldDefaults: OLD_DEFAULTS,
    btn: held,
    reload: readMap,
    get connected() { return connected; },
    get buildSel() { return buildSel; },
    set buildSel(v) { buildSel = v; },
    get pauseSel() { return pauseSel; },
    set pauseSel(v) { pauseSel = v; }
  };
})();
