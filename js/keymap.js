/* Hollow Vigil: computer controls.
   Players can map their own keys from the pause screen.
   Bindings are saved in this browser. */
(function () {
  const STORE = 'hv-keys-v1';
  const STORE2 = 'hv-keys-p2-v1';

  // Q opens the summon panel and R calls it, so casting and the flask moved
  // to the two free keys beside them.
  const DEFAULTS = {
    left: 'KeyA', right: 'KeyD', jump: 'Space', light: 'KeyJ', heavy: 'KeyK',
    roll: 'ShiftLeft', cast: 'KeyC', flask: 'KeyX', interact: 'KeyE',
    ability: 'KeyB', build: 'Tab', pause: 'Escape'
  };

  // Player 2's own keys. The arrows are free for Player 2 during local co-op,
  // and the punctuation row sits next to them.
  const DEFAULTS2 = {
    left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', light: 'Period',
    heavy: 'Slash', roll: 'Comma', cast: 'Semicolon', flask: 'Quote',
    interact: 'Backslash', ability: 'NumpadDecimal', build: 'Numpad0', pause: 'NumpadEnter'
  };

  const ACTIONS = [
    { id: 'left', label: 'MOVE LEFT' },
    { id: 'right', label: 'MOVE RIGHT' },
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

  const LABELS = {};
  for (const a of ACTIONS) LABELS[a.id] = a.label;

  const NAMES = {
    Space: 'SPACE', Escape: 'ESC', Enter: 'ENTER', Tab: 'TAB', Backspace: 'BKSP',
    ShiftLeft: 'SHIFT', ShiftRight: 'RSHIFT', ControlLeft: 'CTRL', ControlRight: 'RCTRL',
    AltLeft: 'ALT', AltRight: 'RALT', CapsLock: 'CAPS',
    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/'
  };

  // keys the browser or Windows keeps for itself
  const BLOCKED = ['F1', 'F3', 'F5', 'F11', 'F12', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'ContextMenu'];

  function keyName(code) {
    if (!code) return '—';
    if (NAMES[code]) return NAMES[code];
    if (code.indexOf('Key') === 0) return code.slice(3);
    if (code.indexOf('Digit') === 0) return code.slice(5);
    if (code.indexOf('Numpad') === 0) return 'NUM ' + code.slice(6);
    return code.toUpperCase();
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  const BINDS = Object.assign({}, DEFAULTS);
  const BINDS2 = Object.assign({}, DEFAULTS2);
  function loadMap(table, defaults, key) {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(key);
      if (!raw) return;
      const o = JSON.parse(raw);
      for (const k in defaults) if (typeof o[k] === 'string' && o[k]) table[k] = o[k];
    } catch (e) { /* bad save: keep defaults */ }
  }
  loadMap(BINDS, DEFAULTS, STORE);
  loadMap(BINDS2, DEFAULTS2, STORE2);

  // A save that still holds the old default keys moves them once. A key the
  // player chose for himself is left where he put it.
  (function migrate() {
    let moved = false;
    if (BINDS.flask === 'KeyQ') { BINDS.flask = 'KeyX'; moved = true; }
    if (BINDS.cast === 'KeyF') { BINDS.cast = 'KeyC'; moved = true; }
    if (moved) save(BINDS, STORE);
  })();

  function save(map, key) {
    const s = store();
    if (!s) return;
    try { s.setItem(key || STORE, JSON.stringify(map || BINDS)); } catch (e) { /* private mode */ }
  }

  // ---- bind the game's input helpers to the saved keys
  const pressed = code => !!code && !!just[code];
  const held = code => !!code && !!keys[code];

  // In local co-op the arrows belong to Player 2, so Player 1 must not read
  // them. Outside co-op they keep working for the single knight.
  function twoKnights() {
    const c = window.__coop;
    if (c && (c.local || c.p2)) return true;
    if (c && c.role === 'guest') return false;
    // PLAY HERE adds Player 2 through js/party4.js without opening a co-op
    // room, so the second knight is the sign that the arrows are theirs.
    return !!(typeof GAME !== 'undefined' && GAME && GAME.p2);
  }

  K.left = () => held(BINDS.left) || (!twoKnights() && held('ArrowLeft'));
  K.right = () => held(BINDS.right) || (!twoKnights() && held('ArrowRight'));
  K.jumpHeld = () => held(BINDS.jump);
  K.jump = () => pressed(BINDS.jump);
  K.light = () => pressed(BINDS.light) || !!just.MouseLeft;
  K.heavy = () => pressed(BINDS.heavy);
  K.roll = () => pressed(BINDS.roll);
  K.cast = () => pressed(BINDS.cast);
  K.ability = () => pressed(BINDS.ability);
  K.flask = () => pressed(BINDS.flask);
  K.interact = () => pressed(BINDS.interact);
  K.build = () => pressed(BINDS.build);
  K.pause = () => pressed(BINDS.pause);

  // ---- pause screen: live key list and hints
  function drawPauseKeys(g) {
    rect(74, 94, 492, 74, 'rgba(9,11,17,1)');
    const order = ['left', 'right', 'jump', 'light', 'heavy', 'roll', 'cast', 'flask', 'interact', 'build'];
    for (let i = 0; i < 5; i++) {
      const ry = 100 + i * 15;
      const a = order[i * 2], b = order[i * 2 + 1];
      text(keyName(BINDS[a]), 86, ry, 7, '#e8bd63');
      text(LABELS[a], 140, ry, 7, '#98a2b8');
      text(keyName(BINDS[b]), 284, ry, 7, '#e8bd63');
      text(LABELS[b], 338, ry, 7, '#98a2b8');
    }
    text('PRESS C FOR CONTROLS', W / 2, 276, 8, '#8b93a6', 'center');
    rect(W / 2 - 110, 286, 220, 18, 'rgba(9,11,17,1)');
    if (Math.floor(g.time * 2) % 2 === 0) {
      text('PRESS ' + keyName(BINDS.pause) + ' TO RESUME', W / 2, 293, 7, '#e8bd63', 'center');
    }
  }

  // ---- title screen: live keys on the controls tablet
  function drawTitleKeys() {
    const px = 54, py = 170, rowH = 20, pw = 286;
    rect(50, 160, 140, 146, 'rgba(5,7,12,1)');
    const keys = [
      keyName(BINDS.left) + ' / ' + keyName(BINDS.right),
      keyName(BINDS.jump),
      keyName(BINDS.roll),
      keyName(BINDS.light) + ' / ' + keyName(BINDS.heavy),
      keyName(BINDS.cast),
      keyName(BINDS.flask) + ' / ' + keyName(BINDS.interact),
      keyName(BINDS.build) + ' / ' + keyName(BINDS.pause)
    ];
    for (let i = 0; i < 7; i++) {
      const ry = py + i * rowH;
      text(keys[i], px + 2, ry, 14, '#e8bd63');
      if (i < 6) rect(px + 2, ry + 17, pw - 4, 1, 'rgba(255,255,255,0.05)');
    }
  }

  // ---- controls screen
  let sel = 0, waiting = false, deny = 0;
  let who = 0;                  // 0 = Player 1, 1 = Player 2
  const PX = 52, PY = 34, PW = 536, PH = 268, TOP = PY + 72, ROWH = 24;

  function mapFor(w) { return w ? BINDS2 : BINDS; }
  function storeFor(w) { return w ? STORE2 : STORE; }
  function defaultsFor(w) { return w ? DEFAULTS2 : DEFAULTS; }

  function rowAt(x, y) {
    for (let i = 0; i < ACTIONS.length; i++) {
      const col = i < 6 ? 0 : 1;
      const r = i < 6 ? i : i - 6;
      const lx = col ? PX + 284 : PX + 24;
      const ry = TOP + r * ROWH;
      if (x >= lx - 10 && x <= lx + 220 && y >= ry - 4 && y <= ry + 16) return i;
    }
    return -1;
  }

  function bind(id, code) {
    const map = mapFor(who);
    const old = map[id] || null;
    for (const k in map) {
      if (k !== id && map[k] === code) map[k] = old;
    }
    map[id] = code;
    save(map, storeFor(who));
  }

  function drawKeys(g) {
    rect(0, 0, W, H, 'rgba(4,5,9,0.86)');
    panel(PX, PY, PW, PH);
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.55)');
    rect(PX, PY, 1, PH, 'rgba(232,189,99,0.2)');
    rect(PX + PW - 1, PY, 1, PH, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text('CONTROLS', W / 2, PY + 10, 22, '#f0cd7c', 'center');
    rect(PX + 20, PY + 40, PW - 40, 1, 'rgba(232,189,99,0.3)');
    text('CLICK A CONTROL, THEN PRESS A KEY', W / 2, PY + 46, 7, '#8b93a6', 'center');
    text(who ? 'PLAYER 2 KEYS' : 'PLAYER 1 KEYS', PX + 24, PY + 30, 8, who ? '#a8ecff' : '#e8bd63');
    text('[1] PLAYER 1   [2] PLAYER 2', PX + PW - 24, PY + 30, 7, '#8b93a6', 'right');

    for (let i = 0; i < ACTIONS.length; i++) {
      const col = i < 6 ? 0 : 1;
      const r = i < 6 ? i : i - 6;
      const lx = col ? PX + 284 : PX + 24;
      const kx = col ? PX + 512 : PX + 252;
      const ry = TOP + r * ROWH;
      const on = i === sel;
      if (on) {
        rect(lx - 8, ry - 3, kx - lx + 16, 18, 'rgba(232,189,99,0.10)');
        rect(lx - 8, ry - 3, 2, 18, '#e8bd63');
      }
      text(ACTIONS[i].label, lx, ry + 1, 8, on ? '#ffe6a8' : '#9aa3b2');
      const live = on && waiting;
      const txt = live ? (deny > 0 ? 'NOT ALLOWED' : 'PRESS A KEY') : keyName(mapFor(who)[ACTIONS[i].id]);
      const cw = live ? 98 : 66;
      rect(kx - cw, ry - 3, cw, 16, live ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.05)');
      rect(kx - cw, ry - 3, cw, 1, live ? '#e8bd63' : 'rgba(255,255,255,0.10)');
      text(txt, kx - 5, ry + 1, live ? 7 : 8, live ? '#ffe6a8' : '#e8edf7', 'right');
    }

    const fy = PY + PH - 44;
    rect(PX + 20, fy - 12, PW - 40, 1, 'rgba(120,132,156,0.2)');
    text('R', PX + 24, fy, 8, '#e8bd63');
    text('RESET TO DEFAULT', PX + 42, fy + 1, 7, '#98a2b8');
    text('ESC', PX + 186, fy, 8, '#e8bd63');
    text('BACK', PX + 214, fy + 1, 7, '#98a2b8');
    text('ARROW KEYS ALSO MOVE', PX + PW - 24, fy + 1, 7, '#6f7a90', 'right');
    text('YOUR KEYS ARE SAVED ON THIS COMPUTER', W / 2, PY + PH - 26, 7, '#5f6879', 'center');
  }

  function updateKeys(g) {
    const n = ACTIONS.length;
    if (deny > 0) deny = Math.max(0, deny - 1 / 60);
    if (!waiting && just.Digit1) { who = 0; sel = 0; sfx('swing'); return; }
    if (!waiting && just.Digit2) { who = 1; sel = 0; sfx('swing'); return; }
    if (waiting) {
      if (just.Escape) { waiting = false; sfx('miss'); return; }
      const code = Object.keys(just).filter(c => c !== 'MouseLeft')[0];
      if (code) {
        if (BLOCKED.indexOf(code) >= 0) { deny = 1.4; sfx('miss'); return; }
        bind(ACTIONS[sel].id, code);
        waiting = false;
        sfx('pickup');
      }
      return;
    }
    if (just.ArrowUp) sel = (sel + n - 1) % n;
    if (just.ArrowDown) sel = (sel + 1) % n;
    if (just.ArrowLeft) sel = Math.max(0, sel - 6);
    if (just.ArrowRight) sel = Math.min(n - 1, sel + 6);
    if (mouse.justDown) {
      const i = rowAt(mouse.x, mouse.y);
      if (i >= 0) {
        if (i === sel) { waiting = true; sfx('cast'); }
        else { sel = i; sfx('swing'); }
        return;
      }
    }
    if (just.Enter || just.Space) { waiting = true; sfx('cast'); return; }
    if (just.KeyR) {
      Object.assign(mapFor(who), defaultsFor(who));
      save(mapFor(who), storeFor(who));
      sfx('flask');
      return;
    }
    if (just.Escape || just.Backspace) {
      g.mode = 'paused';
      sfx('miss');
    }
  }

  // ---- hook the game loop
  const baseUpdate = update;
  const baseRender = render;

  // the game loop only syncs the page mode while it updates, so do it here too
  function syncMode(g) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = g.mode;
      }
    } catch (e) { /* ignore */ }
  }

  update = function (dt) {
    const g = GAME;
    if (g.mode === 'keys') {
      syncMode(g);
      if (!TOUCH_UI) updateKeys(g);
      endFrameInput();
      return;
    }
    if (g.mode === 'paused' && !TOUCH_UI && just.KeyC) {
      g.mode = 'keys';
      sel = 0;
      waiting = false;
      syncMode(g);
      endFrameInput();
      return;
    }
    baseUpdate(dt);
  };

  render = function () {
    baseRender();
    const g = GAME;
    if (!TOUCH_UI && g.mode === 'title') drawTitleKeys();
    if (!TOUCH_UI && g.mode === 'paused' && g.level) drawPauseKeys(g);
    if (g.mode === 'keys' && g.level) drawKeys(g);
    // bottom hint: show the keys the player picked, not the old defaults
    if (!TOUCH_UI && g.mode === 'play' && g.level && !(g.boss && !g.boss.dead)) {
      const s = '[' + keyName(BINDS.build) + '] ARMAMENTS   [' + keyName(BINDS.pause) + '] PAUSE';
      const tw = textWidth(s, 7);
      rect(W - 19 - tw, H - 15, tw + 9, 14, 'rgba(7,9,14,0.9)');
      text(s, W - 14, H - 12, 7, 'rgba(190,202,224,0.7)', 'right');
    }
  };

  // ---- Player 2's key set, read only by Player 2's input object
  function p2held(id) { return held(BINDS2[id]); }
  function p2pressed(id) { return pressed(BINDS2[id]); }

  // let the test harness reach the bindings
  window.__keys = {
    binds: BINDS,
    binds2: BINDS2,
    defaults: DEFAULTS,
    defaults2: DEFAULTS2,
    name: keyName,
    p2: {
      left: () => p2held('left'),
      right: () => p2held('right'),
      jumpHeld: () => p2held('jump'),
      jump: () => p2pressed('jump'),
      light: () => p2pressed('light'),
      lightHeld: () => p2held('light'),
      castHeld: () => p2held('cast'),
      heavy: () => p2pressed('heavy'),
      roll: () => p2pressed('roll'),
      cast: () => p2pressed('cast'),
      ability: () => p2pressed('ability'),
      flask: () => p2pressed('flask'),
      interact: () => p2pressed('interact'),
      build: () => p2pressed('build'),
      pause: () => p2pressed('pause')
    }
  };
})();
