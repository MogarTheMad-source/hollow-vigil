/* Hollow Vigil: the knight's name.
   The player types a name when a character is made, and can change it in the
   Keep at any time. The name lives on the run (so it travels in the save) and
   in the profile key hv-knight-name-v1 (so it comes back with its slot). An
   old save without a name gets the default, The Tarnished, and keeps
   everything else. Nothing here touches the level, the gear or the odds. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const KEY = 'hv-knight-name-v1';
  const DEFAULT = 'The Tarnished';
  const MAX = 18;

  let open = false;            // the naming screen is up
  let fresh = false;           // a new character: Esc takes the default
  let back = 'play';           // the mode to return to
  let buf = '';                // what the player has typed
  let input = undefined;       // the real field, for a phone keyboard
  let told = false;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  // ---------------------------------------------------------------- the name
  function stored() {
    try {
      const v = localStorage.getItem(KEY);
      return v === null ? '' : String(v);
    } catch (e) { return ''; }
  }

  // while typing: keep a space the player just pressed
  function sanitize(raw) {
    let s = String(raw == null ? '' : raw);
    s = s.replace(/[\u0000-\u001f\u007f]/g, '');      // no control characters
    s = s.replace(/[^\p{L}\p{N} '\u2019.\-]/gu, '');   // letters, numbers, spaces, a few marks
    s = s.replace(/\s+/g, ' ');
    if (s.length > MAX) s = s.slice(0, MAX);
    return s;
  }

  // when it is stored: no loose spaces on the ends
  function clean(raw) {
    return sanitize(raw).trim();
  }

  function current(g) {
    const game = g || GAME;
    if (game && game.run && game.run.name) return game.run.name;
    return stored() || DEFAULT;
  }

  function saveName(g, v) {
    const game = g || GAME;
    if (game && game.run) game.run.name = v;
    try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ }
    const sv = window.__save;
    if (sv && sv.setName) {
      try { sv.setName(v); } catch (e) { /* the book is optional */ }
    }
  }

  // an old save, or a slot with no name yet, gets the default
  function ensure(g) {
    const game = g || GAME;
    if (!game || !game.run) return;
    if (game.run.name) {
      if (stored() !== game.run.name) { try { localStorage.setItem(KEY, game.run.name); } catch (e) { /* ignore */ } }
      return;
    }
    game.run.name = stored() || DEFAULT;
  }

  function setName(g, raw, opts) {
    const c = clean(raw);
    const v = c || ((opts && opts.allowDefault === false) ? '' : DEFAULT);
    if (!v) return '';
    saveName(g || GAME, v);
    return v;
  }

  // ---------------------------------------------------------------- the field
  function ensureInput() {
    if (input !== undefined) return input;
    input = null;
    try {
      const d = typeof document !== 'undefined' ? document : null;
      if (!d || !d.createElement || !d.body || !d.body.appendChild) return input;
      const el = d.createElement('input');
      el.type = 'text';
      el.maxLength = MAX;
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('autocorrect', 'off');
      el.setAttribute('spellcheck', 'false');
      el.setAttribute('aria-label', 'knight name');
      el.style.position = 'fixed';
      el.style.left = '50%';
      el.style.top = '50%';
      el.style.transform = 'translate(-50%, -50%)';
      el.style.width = '230px';
      el.style.height = '26px';
      el.style.padding = '2px 8px';
      el.style.zIndex = '9';
      el.style.display = 'none';
      el.style.background = 'rgba(8,10,15,0.96)';
      el.style.color = '#ffe6a8';
      el.style.border = '1px solid rgba(232,189,99,0.7)';
      el.style.outline = 'none';
      el.style.textAlign = 'center';
      el.style.font = 'bold 17px "Courier New", monospace';
      el.style.letterSpacing = '2px';
      el.addEventListener('input', () => { buf = sanitize(el.value); if (el.value !== buf) el.value = buf; });
      el.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); confirm(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      });
      d.body.appendChild(el);
      input = el;
    } catch (e) { input = null; }
    return input;
  }

  // the field sits on the panel, whatever the page scales the canvas to
  function placeInput() {
    const el = input;
    if (!el) return;
    try {
      const d = typeof document !== 'undefined' ? document : null;
      const c = (d && d.querySelector) ? d.querySelector('canvas') : null;
      if (!c || !c.getBoundingClientRect) return;
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const k = r.height / 360;
      el.style.left = Math.round(r.left + r.width / 2) + 'px';
      el.style.top = Math.round(r.top + 165 * k) + 'px';
      el.style.width = Math.round(Math.min(260, 240 * k)) + 'px';
      el.style.height = Math.round(Math.max(20, 26 * k)) + 'px';
      el.style.font = 'bold ' + Math.max(11, Math.round(17 * k)) + 'px "Courier New", monospace';
    } catch (e) { /* the page is a plain canvas */ }
  }

  function showInput(on) {
    const el = ensureInput();
    if (!el) return;
    try {
      if (on) placeInput();
      el.style.display = on ? 'block' : 'none';
      if (on) { el.value = buf; el.focus(); }
      else el.blur();
    } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- the screen
  function openScreen(g, opts) {
    if (open) return false;
    const game = g || GAME;
    if (!game || !game.run) return false;
    bindRender();
    open = true;
    fresh = !!(opts && opts.fresh);
    back = (opts && opts.from) || (game.mode === 'name' ? 'play' : game.mode) || 'play';
    buf = fresh ? '' : current(game);
    if (!fresh) buf = buf === DEFAULT ? '' : buf;
    game.mode = 'name';
    try { if (typeof document !== 'undefined' && document.body && document.body.dataset) document.body.dataset.mode = 'name'; } catch (e) { /* ignore */ }
    showInput(true);
    say('cast');
    return true;
  }

  function closeScreen(keepIt) {
    if (!open) return false;
    const g = GAME;
    open = false;
    showInput(false);
    if (g) {
      g.mode = back || 'play';
      try { if (typeof document !== 'undefined' && document.body && document.body.dataset) document.body.dataset.mode = g.mode; } catch (e) { /* ignore */ }
      if (keepIt) {
        const v = clean(buf);
        const name = setName(g, v);
        try {
          if (typeof banner === 'function') {
            banner(name.toUpperCase(), fresh ? 'THE VIGIL KNOWS YOU NOW' : 'THE NAME IS YOURS AGAIN', '#ffe6a8');
          }
        } catch (e) { /* the banner is a nicety */ }
      } else if (fresh) {
        // no name given: keep the default rather than an empty one
        setName(g, '', {});
      }
    }
    buf = '';
    fresh = false;
    say(keepIt ? 'pickup' : 'miss');
    return true;
  }

  function confirm() { return closeScreen(true); }
  function cancel() { return closeScreen(false); }

  // ---------------------------------------------------------------- pad typing
  // A pad cannot type on a real keyboard, so the same panel opens an on-screen
  // keyboard: D-pad moves, A types, X deletes, Y accepts, B keeps the old name.
  function padOpen() {
    return !!(window.__padtype && window.__padtype.open);
  }

  function openPadType() {
    if (!open || !window.__padtype || padOpen()) return false;
    return window.__padtype.start({
      title: fresh ? 'NAME YOUR KNIGHT' : 'CHANGE YOUR NAME',
      value: buf, max: MAX, allow: 'text',
      done: (v) => { buf = v; closeScreen(true); },
      cancel: () => { /* the name screen stays open */ }
    });
  }

  // ---------------------------------------------------------------- typing
  function addChar(ch) {
    if (!ch) return false;
    const next = sanitize(buf + ch);
    if (next === buf) return false;
    buf = next;
    say('swing');
    return true;
  }

  function type(str) {
    let out = false;
    for (const ch of String(str || '')) out = addChar(ch) || out;
    return out;
  }

  function key(k) {
    if (!open) return false;
    if (k === 'Enter') { confirm(); return true; }
    if (k === 'Escape') { cancel(); return true; }
    if (k === 'Backspace') {
      if (!buf.length) return false;
      buf = buf.slice(0, -1);
      say('miss');
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- input hook
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', function (e) {
      if (!open || !e) return;
      if (padOpen()) return;                 // the on-screen keyboard has the keys
      const el = input;
      if (el && (document.activeElement === el || e.target === el)) return;   // the field has it
      const k = e.key;
      if (k === 'Enter') { e.preventDefault(); confirm(); return; }
      if (k === 'Escape') { e.preventDefault(); cancel(); return; }
      if (k === 'Backspace') { e.preventDefault(); key('Backspace'); return; }
      if (k === 'Tab') return;
      if (!k || k.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      if (addChar(k)) e.preventDefault();
    });
  }

  // ---------------------------------------------------------------- drawing
  function drawName() {
    const g = GAME;
    if (input && input.style && input.style.display !== 'none') placeInput();
    const px = 90, py = 92, pw = W - 180, ph = 176;
    rect(0, 0, W, H, 'rgba(3,4,7,0.86)');
    rect(px, py, pw, ph, 'rgba(9,11,17,1)');
    rect(px, py, pw, 1, 'rgba(232,189,99,0.6)');
    rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
    rect(px, py, 1, ph, 'rgba(232,189,99,0.22)');
    rect(px + pw - 1, py, 1, ph, 'rgba(232,189,99,0.22)');
    for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text(fresh ? 'NAME YOUR KNIGHT' : 'CHANGE YOUR NAME', W / 2, py + 14, 14, '#f0cd7c', 'center');
    text(fresh ? 'THE VIGIL HAS A PLACE FOR A NAME' : 'THE SAME KNIGHT. A NEW NAME.',
      W / 2, py + 36, 6, '#8b93a6', 'center');

    // the field
    const fx = px + 40, fy = py + 56, fw = pw - 80, fh = 34;
    rect(fx, fy, fw, fh, '#12151c');
    rect(fx, fy, fw, 1, 'rgba(232,189,99,0.45)');
    rect(fx, fy + fh - 1, fw, 1, 'rgba(0,0,0,0.7)');
    const shown = buf;
    const el = input;
    const native = !!(el && el.style && el.style.display !== 'none');
    if (!native) {
      if (shown) {
        text(shown.toUpperCase(), fx + fw / 2, fy + 9, 12, '#ffe6a8', 'center');
        if (Math.floor((g.time || 0) * 2) % 2 === 0) {
          const w = textWidth(shown.toUpperCase(), 12);
          rect(fx + fw / 2 + w / 2 + 3, fy + 8, 2, 16, '#e8bd63');
        }
      } else if (Math.floor((g.time || 0) * 2) % 2 === 0) {
        rect(fx + fw / 2 - 1, fy + 8, 2, 16, '#e8bd63');
      }
      if (!shown) text('TYPE A NAME', fx + 10, fy + 11, 7, '#4a5266');
    }

    // the preview
    const use = clean(shown) || DEFAULT;
    text('FROM NOW ON THE VIGIL CALLS YOU', W / 2, py + 100, 6, '#6f7a90', 'center');
    text(use.toUpperCase(), W / 2, py + 110, 12, shown ? '#ffe6a8' : '#9aa3b2', 'center');
    if (!shown) text('(NO NAME GIVEN · THE DEFAULT IS KEPT)', W / 2, py + 126, 6, '#5f6879', 'center');

    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const onPad = !!(window.__input && window.__input.pad && window.__input.pad());
    text(touch ? 'TYPE IN THE BOX  ·  USE ENTER TO ACCEPT'
      : onPad ? 'D-PAD AND A OPEN A LETTER GRID'
        : 'A TO Z, NUMBERS AND SPACES  ·  ' + MAX + ' LETTERS AT MOST',
      W / 2, py + ph - 36, 6, '#5f6879', 'center');
    text(onPad ? (fresh ? 'A  TYPE   ·   B  TAKE THE DEFAULT' : 'A  TYPE   ·   B  KEEP THE OLD NAME')
      : fresh ? 'ENTER  ACCEPT   ·   ESC  TAKE THE DEFAULT'
        : 'ENTER  ACCEPT   ·   ESC  KEEP THE OLD NAME',
      W / 2, py + ph - 22, 7, '#9aa3b2', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, f) {
    open = false;
    showInput(false);
    baseLoadLevel(i, f);
    ensure(GAME);
  };

  // a real page can show a field and a phone keyboard; a bare test cannot
  function canType() {
    try {
      return !!(typeof document !== 'undefined' && document.createElement &&
        document.body && document.body.appendChild);
    } catch (e) { return false; }
  }

  const baseStartNewGame = (typeof startNewGame === 'function') ? startNewGame : null;
  if (baseStartNewGame) {
    startNewGame = function () {
      baseStartNewGame.apply(this, arguments);
      const g = GAME;
      if (!g || !g.run) return;
      const had = stored();
      ensure(g);
      const ask = !(window.__name && window.__name.ask === false);
      // a brand new character: ask for the name once
      if (!had && !g.devTest && ask && canType()) openScreen(g, { fresh: true });
    };
  }

  const baseUpdate = (typeof update === 'function') ? update : null;
  if (baseUpdate) {
    update = function (dt) {
      if (open && GAME && GAME.mode !== 'name') { open = false; showInput(false); buf = ''; fresh = false; }
      if (open && !padOpen() && window.__input && __input.pad && __input.pad()) {
        const nav = __input.nav();
        if (nav.a || nav.y || nav.start) openPadType();
        else if (nav.b) cancel();
        else if (nav.x) key('Backspace');
      }
      baseUpdate(dt);
    };
  }

  // the panel must be the last thing drawn, whatever wrapped render before us
  let token = 0;
  function bindRender() {
    const prev = render;
    const mine = ++token;
    render = function () {
      prev();
      if (open && GAME && mine === token) drawName();
    };
  }
  bindRender();

  // the dev menu can open the field from anywhere
  window.__name = {
    get text() { return current(GAME); },
    get name() { return current(GAME); },
    get draft() { return buf; },
    get default() { return DEFAULT; },
    get max() { return MAX; },
    get editing() { return open; },
    ask: true,
    get back() { return back; },
    clean: raw => clean(raw),
    valid: raw => clean(raw).length > 0,
    set: (raw, opts) => setName(GAME, raw, opts),
    setFor: (g, raw) => setName(g, raw),
    ensure: g => ensure(g || GAME),
    stored: () => stored(),
    open: (opts) => openScreen(GAME, opts),
    from: (mode, opts) => openScreen(GAME, Object.assign({ from: mode }, opts || {})),
    confirm: () => confirm(),
    cancel: () => cancel(),
    type: str => type(str),
    key: k => key(k),
    get slotName() {
      const sv = window.__save;
      if (!sv || !sv.active) return null;
      const n = sv.active();
      const slot = n && sv.slot ? sv.slot(n) : null;
      return slot ? slot.name : null;
    }
  };
})();
