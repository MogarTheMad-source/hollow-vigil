/* Hollow Vigil: the event testing menu.

   A developer screen. It reads the real event registry that js/devmenu.js
   keeps: every event, optional boss, alternate world and hidden room that is
   registered there, plus the event diagnostic catalogue, so a newly registered
   event appears here without a second list to edit.

   Open it with View + Menu held for three seconds on a pad, or F8 + F9 held
   for three seconds on a keyboard. A launches the selected event through the
   dev menu, so the real event code runs, with its real dialogue, fights and
   rewards. Testing turns on GAME.devTest: the game then writes to a separate
   test save, and RETURN puts the knight back where they stood.

   NORMAL ODDS ARE NEVER CHANGED. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const HOLD = 3;                       // seconds, pad or keyboard
  const CATS = ['ALL', 'RANDOM', 'ROOMS', 'BOSS', 'WORLDS', 'SPECIAL', 'LEGENDS', 'OTHER'];
  const URBAN = ['lunar', 'godzilla', 'krakenboss', 'kingclover', 'rancor', 'bard', 'glimmerbug', 'hoarddragon'];

  let open = false;
  let returnMode = 'play';
  let events = [];
  let view = [];
  let sel = 0;
  let top = 0;
  let cat = 'ALL';
  let q = '';
  let searching = false;
  let notice = '';
  let noticeT = 0;
  let holdT = 0;
  let armed = false;
  let keyHold = { f8: false, f9: false };
  let realRewards = false;   // explicit opt-in: let a test keep its rewards
  const hist = {};

  function ls() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function pct(c) {
    if (typeof c !== 'number' || !isFinite(c)) return '—';
    const p = c * 100;
    if (p >= 1) return (Math.round(p * 10) / 10) + '%';
    if (p >= 0.01) return (Math.round(p * 100) / 100) + '%';
    return (Math.round(p * 100000) / 100000) + '%';
  }

  function triggerFor(kind) {
    if (kind === 'BOSS') return 'BOSS ENCOUNTER';
    if (kind === 'WORLD') return 'RUN START / LEVEL LOAD';
    if (kind === 'QUEST') return 'QUEST MEETING';
    return 'RANDOM EVENT';
  }

  function categoryOf(id, kind, group) {
    if (group === 'room') return 'ROOMS';
    if (kind === 'BOSS') return 'BOSS';
    if (id === 'kidnap') return 'SPECIAL';
    if (URBAN.indexOf(id) >= 0) return 'LEGENDS';
    if (kind === 'WORLD') return 'WORLDS';
    if (group === 'death' || group === 'pit' || group === 'chest') return 'SPECIAL';
    if (kind === 'QUEST') return 'SPECIAL';
    if (group === 'run' || group === 'level') return 'RANDOM';
    return 'OTHER';
  }

  // ---------------------------------------------------------------- the list
  function build() {
    const dev = (window.__dev && window.__dev.catalog) ? window.__dev.catalog : [];
    const diag = (window.__evd && window.__evd.list) ? window.__evd.list : [];
    const meta = {};
    for (const d of diag) meta[d.id] = d;
    const out = [];
    const seen = {};
    for (const d of dev) {
      if (!d || !d.id || seen[d.id]) continue;
      if (d.kind === 'SYSTEM') continue;      // hazards and co-op are systems, not events
      seen[d.id] = 1;
      const m = meta[d.id] || {};
      out.push({
        id: d.id,
        name: d.name || d.id.toUpperCase(),
        kind: d.kind || 'EVENT',
        desc: d.desc || m.trigger || '',
        chance: (d.chance && d.chance !== '—') ? d.chance : (m.chance !== undefined ? pct(m.chance) : '—'),
        trigger: m.trigger || triggerFor(d.kind),
        status: d.status || 'idle',
        can: !!d.can,
        category: categoryOf(d.id, d.kind, m.group)
      });
    }
    // a catalogue entry with no dev handle still has to be visible, never silent
    for (const m of diag) {
      if (!m || !m.id || seen[m.id]) continue;
      seen[m.id] = 1;
      out.push({
        id: m.id, name: m.name || m.id.toUpperCase(), kind: 'EVENT',
        desc: '', chance: pct(m.chance), trigger: m.trigger || 'RANDOM EVENT',
        status: 'idle', can: false, category: categoryOf(m.id, 'EVENT', m.group)
      });
    }
    out.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
    events = out;
    refresh();
  }

  function refresh() {
    const term = q.trim().toLowerCase();
    view = events.filter(function (e) {
      if (cat !== 'ALL' && e.category !== cat) return false;
      if (!term) return true;
      return (e.name + ' ' + e.id + ' ' + e.desc + ' ' + e.trigger).toLowerCase().indexOf(term) >= 0;
    });
    if (sel >= view.length) sel = Math.max(0, view.length - 1);
    const rows = visibleRows();
    if (sel < top) top = sel;
    if (sel >= top + rows) top = sel - rows + 1;
    if (top > Math.max(0, view.length - rows)) top = Math.max(0, view.length - rows);
  }

  function layout() {
    const pad = 8;
    const searchY = 27, searchH = 13;
    const tabsY = 43, tabsH = 12;
    const listY = 59;
    const btnY = H - 36, btnH = 18;
    const listH = Math.max(60, btnY - 6 - listY);
    const listW = Math.max(170, Math.floor((W - pad * 2) * 0.55));
    const detX = pad + listW + 8;
    const detW = Math.max(120, W - detX - pad);
    const tabW = (W - pad * 2) / CATS.length;
    const rowH = 13;
    const rows = Math.max(5, Math.floor((listH - 14) / rowH));
    return { pad, searchY, searchH, tabsY, tabsH, listY, listH, listW, detX, detW, tabW, rowH, rows, btnY, btnH };
  }

  function visibleRows() { return layout().rows; }

  function current() { return view[sel] || null; }

  function byId(id) {
    for (const e of events) if (e.id === id) return e;
    return null;
  }

  function statusNow(e) {
    if (!e) return '—';
    try {
      const dev = window.__dev && window.__dev.catalog;
      if (dev) for (const d of dev) if (d.id === e.id) return d.status || 'idle';
    } catch (err) { /* no panel */ }
    return e.status || 'idle';
  }

  function busyOther(id) {
    try {
      const list = (window.__dev && window.__dev.busy) ? window.__dev.busy : [];
      return list.filter(function (x) { return x !== id; });
    } catch (err) { return []; }
  }

  // ---------------------------------------------------------------- HUD
  // The touch buttons and the co-op button are DOM elements over the canvas,
  // and the game rewrites their style every frame. A body class with
  // !important is the only way to keep them off the menu.
  let hudStyle = null;
  function hideHud(on) {
    try {
      if (typeof document === 'undefined' || !document.body) return;
      if (!hudStyle && document.createElement && document.head) {
        hudStyle = document.createElement('style');
        hudStyle.textContent = 'body.etest-open #frame > *:not(#game){visibility:hidden !important;} body.etest-open #rotate{display:none !important;}';
        document.head.appendChild(hudStyle);
      }
      if (document.body.classList) {
        if (on) document.body.classList.add('etest-open');
        else document.body.classList.remove('etest-open');
      }
    } catch (err) { /* no DOM */ }
  }

  // ---------------------------------------------------------------- actions
  function bang(s) { notice = s; noticeT = 4; }

  function openMenu() {
    if (open) return false;
    if (window.__dev && window.__dev.isOpen) window.__dev.close();
    build();
    returnMode = (GAME.mode && GAME.mode !== 'dev') ? GAME.mode : (GAME.level ? 'play' : 'title');
    open = true;
    searching = false;
    notice = '';
    GAME.mode = 'dev';
    sel = 0;
    top = 0;
    q = '';
    cat = 'ALL';
    resetNav();
    refresh();
    hideHud(true);
    return true;
  }

  function closeMenu() {
    if (!open) return false;
    open = false;
    searching = false;
    hideHud(false);
    if (GAME.mode === 'dev') GAME.mode = returnMode || (GAME.level ? 'play' : 'title');
    return true;
  }

  function toggle() { return open ? closeMenu() : openMenu(); }

  function setCategory(name) {
    const up = String(name || '').toUpperCase();
    if (CATS.indexOf(up) < 0) return false;
    cat = up;
    sel = 0;
    top = 0;
    refresh();
    return true;
  }

  function search(v) {
    q = String(v === undefined ? '' : v);
    searching = true;
    sel = 0;
    top = 0;
    refresh();
    return q;
  }

  function trigger(id) {
    const e = byId(id) || current();
    if (!e) { bang('THAT EVENT IS NOT IN THE REGISTRY.'); return false; }
    if (!e.can && !(window.__dev && window.__dev.trigger)) { bang('THIS EVENT HAS NO LAUNCH HANDLE.'); return false; }
    const busy = busyOther(e.id);
    if (busy.length) {
      bang('ANOTHER EVENT IS ACTIVE: ' + busy[0].toUpperCase() + '. RETURN FIRST.');
      return false;
    }
    let ok = false;
    try { ok = !!(window.__dev && window.__dev.trigger && window.__dev.trigger(e.id)); } catch (err) { ok = false; }
    if (!ok) {
      hist[e.id] = { tried: true, ok: false };
      bang('THE EVENT DID NOT START. THE RUN IS UNCHANGED.');
      return false;
    }
    hist[e.id] = { tried: true, ok: true };
    GAME.devTest = !realRewards;   // safe by default; the toggle is explicit
    open = false;
    searching = false;
    hideHud(false);
    return true;
  }

  function returnToRun() {
    let ok = false;
    try { ok = !!(window.__dev && window.__dev.exit && window.__dev.exit()); } catch (err) { ok = false; }
    open = false;
    hideHud(false);
    if (GAME.mode === 'dev') GAME.mode = 'play';
    build();
    return ok;
  }

  function resetTest() {
    try { if (window.__dev && window.__dev.reset) return !!window.__dev.reset(); } catch (err) { /* ignore */ }
    return false;
  }

  // ---------------------------------------------------------------- combo
  function padRaw() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
      const list = navigator.getGamepads();
      for (let i = 0; i < list.length; i++) if (list[i]) return list[i];
    } catch (err) { /* no pad */ }
    return null;
  }

  function pressed(p, i) {
    if (!p || !p.buttons || !p.buttons[i]) return false;
    const b = p.buttons[i];
    return b === true || !!b.pressed;
  }

  function tickCombo(dt) {
    const p = padRaw();
    const padBoth = !!(p && pressed(p, 8) && pressed(p, 9));
    const keyBoth = !!(keyHold.f8 && keyHold.f9);
    if (padBoth || keyBoth) {
      holdT += dt;
      if (holdT >= HOLD && !armed) {
        armed = true;
        openMenu();
      }
    } else {
      holdT = 0;
      armed = false;
    }
  }

  function holdKey(name, on) {
    const k = String(name || '').toLowerCase();
    if (k !== 'f8' && k !== 'f9') return false;
    keyHold[k] = !!on;
    return true;
  }

  // ---------------------------------------------------------------- input
  // One list step per press. A held direction waits, then repeats at a steady
  // rate, so the list never jumps past an event. The keyboard, the D-pad and
  // the stick all feed this one state, and the pad does not also write key
  // edges, so one physical press can never move the selection twice.
  const NAV_DELAY = 0.36;              // seconds before a held key starts to repeat
  const NAV_RATE = 0.09;               // one step this often while it stays held
  const navWas = { up: false, down: false, left: false, right: false };
  const stickWas = { up: false, down: false };
  let navDir = null;
  let navT = 0;

  function padHeld(p, i) {
    if (!p || !p.buttons || !p.buttons[i]) return false;
    const b = p.buttons[i];
    return b === true || !!b.pressed;
  }

  function readNav() {
    const k = (typeof keys !== 'undefined') ? keys : {};
    const p = padRaw();
    const ay = (p && p.axes) ? p.axes[1] : 0;
    return {
      up: !!(k.ArrowUp || k.KeyW) || padHeld(p, 12),
      down: !!(k.ArrowDown || k.KeyS) || padHeld(p, 13),
      left: !!(k.ArrowLeft || k.KeyA) || padHeld(p, 14),
      right: !!(k.ArrowRight || k.KeyD) || padHeld(p, 15),
      stickUp: typeof ay === 'number' && ay < -0.6,
      stickDown: typeof ay === 'number' && ay > 0.6
    };
  }

  function resetNav() {
    const n = readNav();
    navWas.up = n.up; navWas.down = n.down; navWas.left = n.left; navWas.right = n.right;
    stickWas.up = n.stickUp; stickWas.down = n.stickDown;
    navDir = null;
    navT = 0;
  }

  function moveSel(dir) {
    const n = Math.max(1, view.length);
    if (dir === 'left') { setCategory(CATS[(CATS.indexOf(cat) + CATS.length - 1) % CATS.length]); return; }
    if (dir === 'right') { setCategory(CATS[(CATS.indexOf(cat) + 1) % CATS.length]); return; }
    if (dir === 'up') sel = (sel - 1 + n) % n;
    else if (dir === 'down') sel = (sel + 1) % n;
    else return;
    refresh();
  }

  function stepNav(dt) {
    const n = readNav();
    const vertical = (n.up && !n.down) ? 'up' : ((n.down && !n.up) ? 'down' : null);
    if (vertical !== navDir) {
      navDir = vertical;
      navT = -NAV_DELAY;
      if (vertical) moveSel(vertical);
    } else if (vertical) {
      navT += dt;
      if (navT >= 0) {
        navT -= NAV_RATE;
        moveSel(vertical);
      }
    }
    // a tab is one step per press; a held tab key must not flick through them
    if (n.left && !navWas.left) moveSel('left');
    if (n.right && !navWas.right) moveSel('right');
    // the stick keeps one step per crossing, so drift never scrolls the list
    if (n.stickUp && !stickWas.up) moveSel('up');
    if (n.stickDown && !stickWas.down) moveSel('down');
    navWas.up = n.up; navWas.down = n.down; navWas.left = n.left; navWas.right = n.right;
    stickWas.up = n.stickUp; stickWas.down = n.stickDown;
  }

  function handleInput(dt) {
    if (typeof just === 'undefined') return;
    const L = layout();
    stepNav(dt === undefined ? 1 / 60 : dt);
    const run = just.Enter || just.Space;
    const back = just.Escape || just.Backspace;

    if (run) trigger(current() && current().id);
    if (back) {
      if (searching) { searching = false; if (q) { q = ''; refresh(); } }
      else closeMenu();
    }
    if (just.KeyR && !searching) returnToRun();
    if (just.KeyT && !searching) { realRewards = !realRewards; bang(realRewards ? 'REWARDS: REAL. THIS TEST CAN CHANGE THE SAVE.' : 'REWARDS: SAFE. THE SAVE IS KEPT.'); }

    if (typeof mouse !== 'undefined' && mouse.justDown) {
      const mx = mouse.x, my = mouse.y;
      if (mx >= L.pad && mx <= L.pad + 300 && my >= L.searchY && my <= L.searchY + L.searchH) {
        searching = true;
      } else if (my >= L.tabsY && my <= L.tabsY + L.tabsH) {
        const t = Math.floor((mx - L.pad) / L.tabW);
        if (t >= 0 && t < CATS.length) setCategory(CATS[t]);
      } else if (mx >= L.pad && mx <= L.pad + L.listW && my >= L.listY && my <= L.listY + L.listH) {
        const row = Math.floor((my - L.listY) / L.rowH) + top;
        if (row >= 0 && row < view.length) { sel = row; refresh(); }
      } else if (mx >= L.detX && mx <= L.detX + L.detW && my >= L.listY + L.listH - 18 && my <= L.listY + L.listH - 4) {
        realRewards = !realRewards;
        bang(realRewards ? 'REWARDS: REAL. THIS TEST CAN CHANGE THE SAVE.' : 'REWARDS: SAFE. THE SAVE IS KEPT.');
      } else if (my >= L.btnY && my <= L.btnY + L.btnH) {
        if (mx >= L.pad && mx <= L.pad + 150) trigger(current() && current().id);
        else if (mx >= L.pad + 158 && mx <= L.pad + 238) returnToRun();
        else if (mx >= L.pad + 246 && mx <= L.pad + 316) closeMenu();
      }
    }
    if (noticeT > 0) noticeT -= 1 / 60;
    for (const k of Object.keys(just)) just[k] = false;
    if (typeof mouse !== 'undefined') mouse.justDown = false;
  }

  // real typing goes to the search box, so a name can be found quickly
  try {
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', function (e) {
        if (!e) return;
        if (e.key === 'F8' || e.code === 'F8') { holdKey('f8', true); e.preventDefault(); return; }
        if (e.key === 'F9' || e.code === 'F9') { holdKey('f9', true); e.preventDefault(); return; }
        if (!open || !searching) return;
        if (e.key === 'Backspace') { e.preventDefault(); q = q.slice(0, -1); refresh(); return; }
        if (e.key === 'Enter') { e.preventDefault(); searching = false; return; }
        if (e.key === 'Escape') { e.preventDefault(); searching = false; q = ''; refresh(); return; }
        if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          if (q.length < 28) { q += e.key; refresh(); }
        }
      });
      window.addEventListener('keyup', function (e) {
        if (!e) return;
        if (e.key === 'F8' || e.code === 'F8') holdKey('f8', false);
        if (e.key === 'F9' || e.code === 'F9') holdKey('f9', false);
      });
    }
  } catch (e) { /* no window */ }

  // ---------------------------------------------------------------- drawing
  function wrapLine(s, n) {
    const out = [];
    let line = '';
    for (const w of String(s || '').split(' ')) {
      if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; }
      else line += ' ' + w;
    }
    if (line.trim()) out.push(line.trim());
    return out;
  }

  function fit(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '.' : s;
  }

  function draw() {
    if (!open) return;
    const L = layout();
    rect(0, 0, W, H, '#05070b');
    text('HOLLOW VIGIL — EVENT TESTING', L.pad, 2, 14, '#e8bd63');
    text('TEST MODE', W - L.pad, 4, 7, '#ff6a6a', 'right');
    text(events.length + ' EVENTS  ·  ' + view.length + ' SHOWN', W - L.pad, 18, 7, '#8b93a6', 'right');

    // search
    rect(L.pad, L.searchY, 300, L.searchH, searching ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.06)');
    if (searching) rect(L.pad, L.searchY, 2, L.searchH, '#e8bd63');
    text('SEARCH  ' + (q || (searching ? '_' : 'CLICK OR TAB')), L.pad + 6, L.searchY + 3, 7, q ? '#fff2c8' : '#7b8496');

    // category tabs
    for (let i = 0; i < CATS.length; i++) {
      const x = L.pad + i * L.tabW;
      const on = CATS[i] === cat;
      rect(x, L.tabsY, L.tabW - 2, L.tabsH, on ? 'rgba(232,189,99,0.3)' : 'rgba(255,255,255,0.05)');
      text(CATS[i], x + (L.tabW - 2) / 2, L.tabsY + 3, 7, on ? '#fff2c8' : '#8b93a6', 'center');
    }

    // list
    rect(L.pad, L.listY, L.listW, L.listH, 'rgba(255,255,255,0.03)');
    if (sel < top) top = sel;
    if (sel >= top + L.rows) top = sel - L.rows + 1;
    const nameChars = Math.max(10, Math.floor((L.listW - 60) / 6));
    for (let i = 0; i < L.rows; i++) {
      const idx = top + i;
      if (idx >= view.length) break;
      const e = view[idx];
      const y = L.listY + 2 + i * L.rowH;
      if (idx === sel) { rect(L.pad, y - 1, L.listW, L.rowH, 'rgba(232,189,99,0.2)'); rect(L.pad, y - 1, 2, L.rowH, '#e8bd63'); }
      const h = hist[e.id];
      const col = e.category === 'BOSS' ? '#ff9a8a' : e.category === 'ROOMS' ? '#c9b6ff' : e.category === 'WORLDS' ? '#7fd2ff' : e.category === 'LEGENDS' ? '#ffd76a' : e.category === 'SPECIAL' ? '#7fd2a0' : '#c3cad8';
      text((h ? (h.ok ? '+ ' : 'x ') : '  ') + fit(e.name, nameChars), L.pad + 6, y, 7, idx === sel ? '#fff2c8' : col);
      text(e.category, L.pad + L.listW - 4, y, 7, '#5f6879', 'right');
    }
    text(view.length ? (sel + 1) + ' / ' + view.length : 'NOTHING MATCHES', L.pad + 4, L.listY + L.listH - 10, 7, '#5f6879');

    // details
    rect(L.detX, L.listY, L.detW, L.listH, 'rgba(255,255,255,0.03)');
    const e = current();
    const tx = L.detX + 6;
    const chars = Math.max(12, Math.floor((L.detW - 12) / 6));
    if (e) {
      text(fit(e.name, chars), tx, L.listY + 4, 7, '#fff2c8');
      text(fit(e.id.toUpperCase() + '  ·  ' + e.kind, chars), tx, L.listY + 15, 7, '#8b93a6');
      text('CATEGORY  ' + e.category, tx, L.listY + 30, 7, '#c3cad8');
      text('TRIGGER   ' + fit(e.trigger, chars - 10), tx, L.listY + 41, 7, '#c3cad8');
      text('CHANCE    ' + e.chance, tx, L.listY + 52, 7, '#7fd2a0');
      const st = statusNow(e);
      const live = st && st !== 'idle' && st !== '—' ? st : 'IDLE';
      text('STATUS    ' + fit(live, chars - 10), tx, L.listY + 63, 7, live === 'IDLE' ? '#8b93a6' : '#ffd76a');
      const h = hist[e.id];
      text('TESTED    ' + (h ? (h.ok ? 'LAUNCHED' : 'FAILED') : 'NOT YET'), tx, L.listY + 74, 7, h ? (h.ok ? '#7fd2a0' : '#ff8a7a') : '#8b93a6');
      const lines = wrapLine(e.desc, chars);
      for (let i = 0; i < lines.length && i < 5; i++) text(lines[i], tx, L.listY + 90 + i * 10, 7, '#9aa3b5');
      text('THE REAL EVENT RUNS.', tx, L.listY + 146, 7, '#ff9a6a');
      text('CHANCES ARE NOT CHANGED.', tx, L.listY + 157, 7, '#ff9a6a');
      text('TESTING USES THE DEV SAVE.', tx, L.listY + 168, 7, '#ff9a6a');
      text('THE NORMAL SAVE IS KEPT.', tx, L.listY + 179, 7, '#ff9a6a');
      if (!e.can) text('NO LAUNCH HANDLE.', tx, L.listY + 194, 7, '#ff8a7a');
      rect(L.detX + 4, L.listY + L.listH - 18, L.detW - 8, 14, realRewards ? 'rgba(255,106,106,0.22)' : 'rgba(127,210,160,0.16)');
      text('REWARDS: ' + (realRewards ? 'REAL (T)' : 'SAFE (T)'), tx, L.listY + L.listH - 15, 7, realRewards ? '#ff9a8a' : '#7fd2a0');
    } else {
      text('NO EVENT SELECTED.', tx, L.listY + 8, 7, '#8b93a6');
      text('CHANGE THE SEARCH', tx, L.listY + 20, 7, '#8b93a6');
      text('OR THE FILTER.', tx, L.listY + 31, 7, '#8b93a6');
    }

    // buttons
    rect(L.pad, L.btnY, 150, L.btnH, 'rgba(232,189,99,0.3)');
    rect(L.pad, L.btnY, 150, 2, '#e8bd63');
    text('TEST EVENT  (A)', L.pad + 75, L.btnY + 5, 7, '#fff2c8', 'center');
    rect(L.pad + 158, L.btnY, 80, L.btnH, GAME.devTest ? 'rgba(127,210,160,0.26)' : 'rgba(255,255,255,0.05)');
    text('RETURN', L.pad + 198, L.btnY + 5, 7, GAME.devTest ? '#c8f0d8' : '#6f7888', 'center');
    rect(L.pad + 246, L.btnY, 70, L.btnH, 'rgba(255,255,255,0.06)');
    text('CLOSE', L.pad + 281, L.btnY + 5, 7, '#c3cad8', 'center');

    if (notice) text(fit(notice, Math.floor(W / 6)), W / 2, L.btnY - 12, 7, '#ff8a7a', 'center');
    text('VIEW+MENU 3s  OR  F8+F9 3s  ·  UP/DOWN PICK  ·  B CLOSE', W / 2, H - 12, 7, '#5f6879', 'center');
    if (GAME.devTest) text('TEST MODE ON  ·  R RETURNS TO THE RUN', W / 2, L.btnY - 24, 7, '#c8a45a', 'center');
  }

  function drawTimer() {
    if (open || holdT <= 0) return;
    const w = 120, x = (W - w) / 2, y = H - 22;
    rect(x, y, w, 4, 'rgba(0,0,0,0.5)');
    rect(x, y, Math.round(w * Math.min(1, holdT / HOLD)), 4, '#e8bd63');
    text('EVENT MENU ' + Math.max(0, HOLD - holdT).toFixed(1), W / 2, y - 10, 7, '#e8bd63', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    tickCombo(dt);
    if (open) { handleInput(dt); return; }
    if (noticeT > 0) noticeT -= dt;
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    if (open) draw();
    else drawTimer();
  };

  // ---------------------------------------------------------------- export
  window.__etest = {
    get open() { return open; },
    get count() { return events.length; },
    get shown() { return view.length; },
    get sel() { return sel; },
    get top() { return top; },
    get rows() { return visibleRows(); },
    get timer() { return holdT; },
    get armed() { return armed; },
    get category() { return cat; },
    get searching() { return searching; },
    get query() { return q; },
    get notice() { return notice; },
    get test() { return !!(GAME && GAME.devTest); },
    get realRewards() { return realRewards; },
    rewards: function (on) { realRewards = on !== false; return realRewards; },
    get list() {
      return view.map(function (e) {
        const h = hist[e.id];
        return { id: e.id, name: e.name, category: e.category, chance: e.chance, trigger: e.trigger, status: statusNow(e), can: e.can, tried: !!(h && h.tried), ok: !!(h && h.ok) };
      });
    },
    get all() { return events.map(function (e) { return e.id; }); },
    history: id => hist[id] ? { tried: true, ok: !!hist[id].ok } : { tried: false, ok: false },
    openMenu: openMenu,
    close: closeMenu,
    toggle: toggle,
    refresh: function () { build(); return events.length; },
    setCategory: setCategory,
    search: search,
    focus: function (on) { searching = on !== false; return searching; },
    move: function (d) { if (!view.length) return sel; sel = (sel + (d | 0) + view.length) % view.length; refresh(); return sel; },
    pick: function (i) { sel = Math.max(0, Math.min(view.length - 1, i | 0)); refresh(); return sel; },
    trigger: trigger,
    returnToRun: returnToRun,
    resetTest: resetTest,
    holdKey: holdKey,
    hold: function (f8, f9) { keyHold.f8 = !!f8; keyHold.f9 = !!f9; return true; }
  };
})();
