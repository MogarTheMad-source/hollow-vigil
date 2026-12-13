/* Hollow Vigil: typing with an Xbox pad.

   A short on-screen keyboard for the two places that ask for letters: the
   knight's name and the co-op password. The D-pad moves, A types, X deletes,
   Y accepts, B cancels. The real keyboard works in the same panel, so a
   player can type a letter and then pick up the pad again.

   Nothing here changes a game rule. It only writes text into the screen that
   asked for it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const ROWS = ['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ0123', "456789 .,'"];
  const ACTIONS = ['DEL', 'CLEAR', 'OK', 'CANCEL'];
  const COLS = 10;
  const CW = 48, CH = 30;
  const GX = 100, GY = 120;
  const AW = 116, AH = 26;
  const AY = GY + ROWS.length * CH + 12;

  let open = false;
  let opts = null;
  let value = '';
  let row = 0, col = 0;
  let padPrev = [];
  let typedAt = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function limit(v) {
    const max = (opts && opts.max) || 18;
    return String(v == null ? '' : v).slice(0, max);
  }

  function allowed(ch) {
    if (!opts || !ch) return false;
    if (opts.allow === 'digits') return /[0-9]/.test(ch);
    return /[A-Za-z0-9 .,'\-]/.test(ch);
  }

  function cleanIn(v) {
    let out = '';
    for (const ch of String(v == null ? '' : v)) if (allowed(ch)) out += ch;
    return limit(out);
  }

  function start(o) {
    if (open) return false;
    opts = Object.assign({ title: 'TYPE', max: 18, allow: 'text', value: '' }, o || {});
    value = cleanIn(opts.value);
    row = 0;
    col = 0;
    // the press that opened the panel must not also type a letter
    padPrev = padNow() || [];
    open = true;
    bindRender();
    // a real page may have a focused field: the pad keyboard takes the focus
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) { /* ignore */ }
    say('cast');
    return true;
  }

  function close(v) {
    if (!open) return false;
    const o = opts;
    open = false;
    opts = null;
    say(v === null ? 'miss' : 'pickup');
    if (typeof (o && o.done) === 'function' && v !== null) o.done(v);
    if (typeof (o && o.cancel) === 'function' && v === null) o.cancel();
    return true;
  }

  function accept() { return close(value); }
  function cancel() { return close(null); }

  function add(ch) {
    if (!open || !allowed(ch)) return false;
    const next = limit(value + ch);
    if (next === value) { say('miss'); return false; }
    value = next;
    typedAt = 0.18;
    say('swing');
    return true;
  }

  function back() {
    if (!open || !value.length) return false;
    value = value.slice(0, -1);
    say('miss');
    return true;
  }

  function rowLen(r) { return r < ROWS.length ? ROWS[r].length : ACTIONS.length; }

  function move(dr, dc) {
    if (!open) return;
    const rows = ROWS.length + 1;
    if (dr) row = (row + dr + rows) % rows;
    if (dc) {
      const n = rowLen(row);
      if (col >= n) col = n - 1;
      col = (col + dc + n) % n;
    }
    if (col >= rowLen(row)) col = rowLen(row) - 1;
    say('swing');
  }

  function pick() {
    if (!open) return false;
    if (row < ROWS.length) return add(ROWS[row][col]);
    const a = ACTIONS[col];
    if (a === 'DEL') return back();
    if (a === 'CLEAR') { value = ''; say('miss'); return true; }
    if (a === 'OK') return accept();
    if (a === 'CANCEL') return cancel();
    return false;
  }

  // ---- the pad: its own edges, so the frame's menu keys stay untouched
  function padNow() {
    const p = window.__pad;
    if (!p || !p.connected || !p.btn) return null;
    const out = [];
    for (let i = 0; i < 16; i++) out.push(!!p.btn(i));
    return out;
  }

  function readPad() {
    if (!window.__input || !__input.pad()) return;     // a key is in hand: keys only
    const now = padNow();
    if (!now) return;
    const tap = i => now[i] && !padPrev[i];
    if (tap(12)) move(-1, 0);
    if (tap(13)) move(1, 0);
    if (tap(14)) move(0, -1);
    if (tap(15)) move(0, 1);
    if (tap(4)) move(0, -5);
    if (tap(5)) move(0, 5);
    if (tap(0)) pick();
    if (tap(2)) back();
    if (tap(3) || tap(9)) accept();
    if (tap(1)) cancel();
    padPrev = now;
  }

  // ---- the real keyboard types here too, whatever the screen behind does
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', function (e) {
      if (!open || !e) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === 'Enter') { e.preventDefault(); e.stopPropagation(); just.Enter = false; accept(); return; }
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); just.Escape = false; cancel(); return; }
      if (k === 'Backspace') { e.preventDefault(); e.stopPropagation(); back(); return; }
      if (k === 'ArrowUp') { move(-1, 0); e.preventDefault(); just.ArrowUp = false; return; }
      if (k === 'ArrowDown') { move(1, 0); e.preventDefault(); just.ArrowDown = false; return; }
      if (k === 'ArrowLeft') { move(0, -1); e.preventDefault(); just.ArrowLeft = false; return; }
      if (k === 'ArrowRight') { move(0, 1); e.preventDefault(); just.ArrowRight = false; return; }
      if (k && k.length === 1 && add(k)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  const baseUpdate = update;
  update = function (dt) {
    if (open) {
      readPad();
      // the menu keys must not reach the title or the name screen behind us
      for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Space']) just[k] = false;
      mouse.justDown = false;
      if (typedAt > 0) typedAt = Math.max(0, typedAt - dt);
    }
    baseUpdate(dt);
  };

  function draw() {
    const px = GX - 28, py = 74, pw = COLS * CW + 56, ph = 258;
    rect(0, 0, W, H, 'rgba(3,4,7,0.86)');
    rect(px, py, pw, ph, 'rgba(10,12,18,1)');
    rect(px, py, pw, 1, 'rgba(232,189,99,0.6)');
    rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
    rect(px, py, 1, ph, 'rgba(232,189,99,0.22)');
    rect(px + pw - 1, py, 1, ph, 'rgba(232,189,99,0.22)');
    for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text((opts && opts.title) || 'TYPE', W / 2, py + 10, 13, '#f0cd7c', 'center');
    const shown = (opts && opts.mask) ? '*'.repeat(value.length) : value;
    rect(px + 24, py + 32, pw - 48, 26, '#12151c');
    rect(px + 24, py + 32, pw - 48, 1, 'rgba(232,189,99,0.45)');
    text(shown ? shown.toUpperCase() : 'TYPE HERE', px + 34, py + 41, 10, shown ? '#ffe6a8' : '#4a5266');

    for (let r = 0; r < ROWS.length; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = ROWS[r][c];
        if (!ch) continue;
        const on = row === r && col === c;
        const ok = allowed(ch);
        const x = GX + c * CW, y = GY + r * CH;
        rect(x, y, CW - 4, CH - 4, on ? 'rgba(232,189,99,0.24)' : 'rgba(255,255,255,0.04)');
        if (on) rect(x, y, 2, CH - 4, '#e8bd63');
        text(ch, x + (CW - 4) / 2, y + 7, 11, ok ? (on ? '#ffe6a8' : '#d7dfef') : '#3b4152', 'center');
      }
    }
    for (let i = 0; i < ACTIONS.length; i++) {
      const on = row === ROWS.length && col === i;
      const x = GX + i * (AW + 8);
      rect(x, AY, AW, AH, on ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.05)');
      rect(x, AY, AW, 1, on ? '#e8bd63' : 'rgba(255,255,255,0.10)');
      text(ACTIONS[i], x + AW / 2, AY + 9, 8, on ? '#ffe6a8' : '#9aa3b2', 'center');
    }

    const on = window.__input && __input.pad ? __input.pad() : false;
    text(on ? 'A TYPE  ·  X DELETE  ·  Y OK  ·  B BACK'
      : 'TYPE ON THE KEYBOARD  ·  ENTER OK  ·  ESC BACK',
      W / 2, AY + AH + 8, 7, '#8b93a6', 'center');
  }

  let token = 0;
  function bindRender() {
    const prev = render;
    const mine = ++token;
    render = function () {
      prev();
      if (open && mine === token) draw();
    };
  }
  bindRender();

  window.__padtype = {
    get open() { return open; },
    get value() { return value; },
    get max() { return (opts && opts.max) || 18; },
    get cursor() { return { row, col }; },
    start,
    close: () => cancel(),
    accept,
    cancel,
    move,
    pick,
    add,
    back,
    type: (s) => { let any = false; for (const ch of String(s || '')) any = add(ch) || any; return any; },
    key: (k) => {
      if (k === 'Enter') return accept();
      if (k === 'Escape') return cancel();
      if (k === 'Backspace') return back();
      if (k === 'ArrowUp') { move(-1, 0); return true; }
      if (k === 'ArrowDown') { move(1, 0); return true; }
      if (k === 'ArrowLeft') { move(0, -1); return true; }
      if (k === 'ArrowRight') { move(0, 1); return true; }
      return false;
    }
  };
})();
