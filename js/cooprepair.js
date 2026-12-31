/* Hollow Vigil: co-op repair.
   One layer that keeps a party of knights on the same page:
   - every knight has an armaments menu of its own. Opening one never pauses
     the other knight and never touches the other knight's pack. The world
     only waits when every living knight is in a menu at once.
   - an event brings the whole party in. The campaign enemies wait outside
     and cannot run, hit or leak into the event; when the party comes back
     the same campaign enemies stand exactly where they were, without
     duplicates, without the dead coming back, and without event leftovers.
   - any knight's interact key works on exits, portals, room doors, chests
     and NPCs: the press is lent to the game for one frame, standing where
     that knight stands.
   - a party wipe is one shared rise, confirmed by any knight, even when
     both deaths land in the same frame.
   - the host stays the only hand on the shared world; the guest only mirrors.
*/
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof ctx === 'undefined' || typeof W === 'undefined' || typeof H === 'undefined') return;

  const SLOT = { 1: 'player', 2: 'p2', 3: 'p3', 4: 'p4' };
  const TABS = ['weapon', 'armor', 'relic', 'key'];
  const TAB_LABEL = { weapon: 'WEAPONS', armor: 'ARMOR', relic: 'RELICS', key: 'KEYS' };
  const COLOR = { 1: '#e8bd63', 2: '#a8ecff', 3: '#8fe0a8', 4: '#ff9a6a' };
  const ROWS = 10;
  // the armaments panel drawn on the canvas: one geometry shared by the
  // drawing and the click hit test, so a click always lands on what is shown
  const PANEL_W = 310, PANEL_H = 232;
  const PANEL_PAD_X = 8, TAB_Y = 30, TAB_W = 70, TAB_STEP = 74, TAB_H = 16;
  const ROWS_Y = 70, ROW_H = 15, HIT_ROWS_Y = 68;
  function panelBox(w) {
    return { x: (w === 2 || w === 4) ? W - PANEL_W - 6 : 6, y: (w <= 2) ? 112 : 124, w: PANEL_W, h: PANEL_H };
  }

  const errs = [];
  function fail(where, e) {
    if (errs.length < 24) errs.push(where + ': ' + (e && e.message ? e.message : String(e)));
    try { if (window.console && console.warn) console.warn('[co-op repair] ' + where, e); } catch (_) {}
  }

  function Party() { return (window.__party && window.__party.all) ? window.__party : null; }
  function isGuest() { return !!(window.__coop && window.__coop.role === 'guest'); }
  function isNetHost() { return !!(window.__coop && window.__coop.role === 'host'); }
  function knights(g) {
    const game = g || GAME;
    const p = Party();
    if (p) return p.all(game);
    const out = [];
    for (const w of [1, 2, 3, 4]) if (game && game[SLOT[w]]) out.push(game[SLOT[w]]);
    return out;
  }
  function whoOf(g, q) {
    const p = Party();
    if (p) return p.whoOf(g, q);
    for (const w of [1, 2, 3, 4]) if (g && g[SLOT[w]] === q) return w;
    return 0;
  }
  function runOf(g, q) { const p = Party(); return p ? p.runOf(g, q) : g.run; }
  function statsOf(g, q) { const p = Party(); return p ? p.statsOf(g, q) : g.stats; }
  function living(g) { return knights(g).filter(q => q && !q.dead); }
  function coop(g) {
    if (isGuest() || !g || !g.player || !g.level) return false;
    return knights(g).length > 1;
  }
  function localWho(g) {
    if (isNetHost()) return [1];              // a hosted knight 2+ belongs to the guest's hands
    const out = [];
    for (const w of [1, 2, 3, 4]) if (g[SLOT[w]]) out.push(w);
    return out;
  }
  function centreOn(g) {
    try {
      if (g.cam && typeof cameraX === 'function') g.cam.x = clamp(cameraX(g), 0, Math.max(0, g.level.width - W));
    } catch (_) {}
  }
  function say(s) { try { sfx(s); } catch (_) {} }

  // ================================================================ the world
  // Which level is the campaign level, and which enemies belong to it.
  let main = null;       // { level, index, live: [enemy], last: [enemy] }
  let sess = { kind: 'none', level: null, ev: 0, back: null };

  function tagMain(g, index) {
    if (!g || !g.level) return;
    g.level.__hvMain = true;
    main = { level: g.level, index: typeof index === 'number' ? index : (g.levelIndex | 0), live: (g.enemies || []).slice(), last: (g.enemies || []).slice(), p1x: g.player ? g.player.x : undefined, p1y: g.player ? g.player.y : undefined };
    sess = { kind: 'main', level: g.level, ev: sess.ev || 0, back: null };
    g.__hold = false;
    try { delete g.__p1; delete g.__act; } catch (_) { g.__p1 = undefined; g.__act = undefined; }
  }

  const baseLoadLevel = loadLevel;
  loadLevel = function (index, fresh) {
    baseLoadLevel(index, fresh);
    try {
      const g = GAME;
      if (!g || !g.level) return;
      tagMain(g, typeof index === 'number' ? index : g.levelIndex);
    } catch (e) { fail('loadLevel', e); }
  };

  // enemies built during an event belong to that event and never to the level
  const baseCreateEnemy = createEnemy;
  createEnemy = function (type, x, y, level) {
    const e = baseCreateEnemy(type, x, y, level);
    try { if (e && sess.kind === 'event') e.__hvEv = sess.ev; } catch (_) {}
    return e;
  };

  function reviveAt(q, frac) {
    if (!q || !q.dead) return;
    const g = GAME;
    const P = Party();
    if (g && g.corpses) g.corpses = g.corpses.filter(c => (c.owner || 1) !== whoOf(g, q));
    q.revT = 0;
    if (P && P.revive && !q.menu) { try { P.revive(q); return; } catch (_) {} }
    q.dead = false;
    q.hp = Math.max(1, Math.round((q.maxHp || 10) * (frac || 0.5)));
    q.iframes = 1.6;
    q.state = 'idle';
    q.t = 0;
  }

  function placeParty(g, quiet) {
    // the whole party stands beside Player 1, who the event has just placed
    const lv = g.level || {};
    const lead = g.player || {};
    const sp = lv.spawn || { x: 54, y: 200 };
    const ax = (typeof lead.x === 'number') ? lead.x : sp.x;
    const ay = (typeof lead.y === 'number') ? lead.y : sp.y;
    const wall = Math.max(6, (lv.width || W) - 30);
    const floor = (typeof lv.groundY === 'number') ? lv.groundY : 9999;
    let i = 0;
    for (const q of knights(g)) {
      if (!q || q === g.player) continue;
      i++;
      q.x = clamp(ax + 24 * i, 6, wall);
      q.y = Math.min(ay, floor - (q.h || 26) - 2);
      q.vx = 0; q.vy = 0; q.state = 'idle'; q.t = 0;
      q.iframes = Math.max(q.iframes || 0, 1.4);
      q.safeX = q.x; q.safeY = q.y;
      q.farT = 0;
      if (q.dead) reviveAt(q, 0.4);
    }
    if (!quiet) centreOn(g);
  }

  function enterEvent(g) {
    sess.ev++;
    const back = { who: [], level: main.level, p1: { x: main.p1x, y: main.p1y } };
    for (const q of knights(g)) {
      if (!q || q === g.player) continue;
      back.who.push({ p: q, x: q.x, y: q.y });
    }
    sess.back = back;
    main.live = (main.last || []).filter(e => e && !e.dead);
    g.projectiles = [];                       // campaign bolts stay out of the event
    for (const q of knights(g)) closeMenuOf(g, q);
    placeParty(g, false);
  }

  function leaveEvent(g) {
    const back = sess.back;
    sess.back = null;
    // the event instance is done: its enemies, bolts and leftovers go with it
    g.projectiles = [];
    restoreMain(g);
    // back on the same level the party left from: every knight stands where
    // the event took them. A fresh campaign level (hell wakes you on level 3)
    // keeps the level's own spawn instead.
    const same = !!(back && back.level === g.level);
    if (same) {
      // a fog wall belongs to a live boss fight only: an event that opened its
      // own arena must not seal the campaign level on the way out
      if (!g.boss || g.boss.dead) { g.fogActive = false; g.bossIntro = 0; }
      const wall = Math.max(6, (g.level.width || W) - 30);
      if (back.p1 && g.player && typeof back.p1.x === 'number') {
        // Player 1 comes home to the spot the event took him from, whoever
        // took the exit (an exit closes the event for the whole party)
        g.player.x = clamp(back.p1.x, 6, wall);
        g.player.y = back.p1.y;
        g.player.vx = 0; g.player.vy = 0; g.player.state = 'idle'; g.player.t = 0;
        g.player.safeX = g.player.x; g.player.safeY = g.player.y;
        g.player.iframes = Math.max(g.player.iframes || 0, 1.4);
        if (g.player.dead) reviveAt(g.player, 0.4);
      }
      if (back.who) {
        for (const rec of back.who) {
          const q = rec.p;
          if (!q) continue;
          q.x = clamp(rec.x, 6, wall);
          q.y = rec.y;
          q.vx = 0; q.vy = 0; q.state = 'idle'; q.t = 0;
          q.iframes = Math.max(q.iframes || 0, 1.4);
          q.safeX = q.x; q.safeY = q.y;
          q.farT = 0;
          if (q.dead) reviveAt(q, 0.4);
        }
      }
    }
    for (const q of knights(g)) if (q && q !== g.player && q.dead) reviveAt(q, 0.4);
    for (const q of knights(g)) closeMenuOf(g, q);
    centreOn(g);
  }

  // the campaign enemies come back exactly as they were left: same bodies,
  // same places, same health; the dead stay dead; no event body survives
  function restoreMain(g) {
    if (!main || !main.level || g.level !== main.level) return;
    const keep = [];
    for (const e of (main.live || [])) {
      if (!e || e.dead) continue;
      if (keep.indexOf(e) < 0) keep.push(e);
    }
    g.enemies = keep;
    for (const e of keep) { try { delete e.__hvEv; } catch (_) { e.__hvEv = undefined; } }
  }

  function sessionFrame(g) {
    if (isGuest() || !g || !g.level || !g.player) return;
    if (!main) tagMain(g, g.levelIndex | 0);
    const level = g.level;
    if (level !== sess.level || (sess.kind === 'none')) {
      const isMain = (level === main.level);
      if (!isMain) {
        if (sess.kind !== 'event') enterEvent(g);
        else { sess.ev++; placeParty(g, false); }   // event to event
        // the event room is a room of its own: a hosted guest draws this copy
        try { level.__hvEvent = sess.ev; } catch (_) {}
      } else if (sess.kind === 'event') {
        leaveEvent(g);
      }
      sess.level = level;
      sess.kind = isMain ? 'main' : 'event';
      if (isMain) { g.__hold = false; }
    }
    if (sess.kind === 'main') {
      // remember the living campaign enemies and the place Player 1 stood,
      // frame by frame, until an event takes the party away
      if (Array.isArray(g.enemies)) main.last = g.enemies.filter(e => e && !e.dead);
      if (g.player && typeof g.player.x === 'number') { main.p1x = g.player.x; main.p1y = g.player.y; }
      return;
    }
    // inside an event: no campaign enemy may stay in the active list
    const banned = main.live;
    if (banned && banned.length && Array.isArray(g.enemies) && g.enemies.length) {
      let hit = false;
      for (const e of g.enemies) if (banned.indexOf(e) >= 0) { hit = true; break; }
      if (hit) g.enemies = g.enemies.filter(e => banned.indexOf(e) < 0);
    }
  }

  // ================================================================ the menus
  const padPrev = { 1: {}, 2: {}, 3: {}, 4: {} };
  function padBtn(w, idx) {
    try {
      if (w === 1) return !!(window.__pad && window.__pad.connected && window.__pad.btn(idx));
      if (w === 2) return !!(window.__pad2 && window.__pad2.connected && window.__pad2.btn(idx));
      const P = Party();
      const info = P && P.pads ? P.pads()[w] : null;
      const gp = info && info.gp;
      if (!gp || !gp.buttons) return false;
      const b = gp.buttons[idx];
      return !!(b && (b.pressed || b.value > 0.5));
    } catch (_) { return false; }
  }
  function padMap() {
    return (window.__pad && window.__pad.map) || { jump: 0, roll: 1, light: 2, heavy: 7, cast: 3, flask: 6, interact: 4, ability: 10, build: 8, pause: 9 };
  }
  function padEdge(w, id) {
    const map = padMap();
    const idx = { up: 12, down: 13, left: 14, right: 15, jump: map.jump, roll: map.roll, build: map.build, pause: map.pause }[id];
    if (typeof idx !== 'number') return false;
    const key = id + idx;
    const now = padBtn(w, idx);
    const pv = padPrev[w] || (padPrev[w] = {});
    const was = !!pv[key];
    pv[key] = now;
    return now && !was;
  }

  // Player 2's second key set reports held keys for left/right; a menu needs
  // one step per press, so those become edges here
  const kbPrev = { 1: {}, 2: {} };
  function edgeHeld(w, id, now) {
    const pv = kbPrev[w] || (kbPrev[w] = {});
    const was = !!pv[id];
    pv[id] = !!now;
    return !!now && !was;
  }

  function readInput(g, w) {
    const out = { build: false, pause: false, up: false, down: false, left: false, right: false, a: false, use: false, roll: false, digits: null, click: null, wheel: 0 };
    if (w === 1) {
      out.build = !!(typeof K !== 'undefined' && K.build && K.build());
      out.pause = !!(typeof K !== 'undefined' && K.pause && K.pause());
      out.up = !!(just.ArrowUp || just.KeyW) || padEdge(1, 'up');
      out.down = !!(just.ArrowDown || just.KeyS) || padEdge(1, 'down');
      out.left = !!just.ArrowLeft || padEdge(1, 'left');
      out.right = !!just.ArrowRight || padEdge(1, 'right');
      out.a = !!just.Enter || padEdge(1, 'jump');
      out.use = !!just.KeyU;
      out.roll = padEdge(1, 'roll');
      out.wheel = (typeof mouse !== 'undefined' && mouse.wheel) || 0;
      if (typeof mouse !== 'undefined' && mouse.justDown) out.click = { x: mouse.x, y: mouse.y };
      const d = {};
      for (let i = 1; i <= 9; i++) if (just['Digit' + i]) d[i] = true;
      out.digits = d;
    } else if (w === 2) {
      const k2 = (window.__keys && window.__keys.p2) || {};
      const f = n => !!(k2[n] && k2[n]());
      out.build = f('build') || padEdge(2, 'build');
      out.pause = f('pause') || padEdge(2, 'pause');
      out.left = edgeHeld(2, 'left', f('left')) || padEdge(2, 'left');
      out.right = edgeHeld(2, 'right', f('right')) || padEdge(2, 'right');
      out.down = f('light') || padEdge(2, 'down');
      out.up = f('heavy') || padEdge(2, 'up');
      out.a = f('interact') || f('jump') || padEdge(2, 'jump');
      out.roll = f('roll') || padEdge(2, 'roll');
    } else {
      out.build = padEdge(w, 'build');
      out.pause = padEdge(w, 'pause');
      out.left = padEdge(w, 'left'); out.right = padEdge(w, 'right');
      out.up = padEdge(w, 'up'); out.down = padEdge(w, 'down');
      out.a = padEdge(w, 'jump'); out.roll = padEdge(w, 'roll');
    }
    return out;
  }

  // the edge that opened a menu must not reach the classic screens too
  function eatKey1(g, which) {
    try {
      const binds = window.__keys && window.__keys.binds;
      if (binds && binds[which]) just[binds[which]] = false;
    } catch (_) {}
    try { if (window.__pad && window.__pad.state) window.__pad.state[which] = false; } catch (_) {}
  }

  function anyMenu(g) { return knights(g).some(q => q && q.menu); }
  function closeMenuOf(g, q) {
    if (!q || !q.menu) return false;
    q.menu = null;
    const P = Party();
    if (P && P.setMenuWho && !anyMenu(g)) P.setMenuWho(0);
    return true;
  }
  function openMenuOf(g, q, w) {
    if (!q || q.dead || q.menu) return false;
    if (!q.ui) q.ui = { tab: 'weapon', scroll: {}, keySel: 0, keyConfirm: 0, idx: 0 };
    q.menu = 'build';
    const P = Party();
    if (P && P.setMenuWho) P.setMenuWho(w);
    say('build');
    return true;
  }

  function packList(g, q, kind) {
    const run = runOf(g, q);
    if (run && typeof normalizeKeyItems === 'function') { try { normalizeKeyItems(run); } catch (_) {} }
    const inv = (run && run.inventory) || [];
    return inv.filter(it => it && (it.kind === kind || (kind === 'relic' && it.kind === 'special')));
  }
  function isEquipped(run, it) {
    const eq = (run && run.equipped) || {};
    for (const k in eq) if (eq[k] === it) return true;
    return false;
  }
  function applyRow(g, q, kind, it) {
    if (!it) return false;
    if (kind === 'key') {
      q.ui.keySel = it.uid || 0;
      g.buildKeySel = q.ui.keySel;
      if (window.__packs && typeof window.__packs.press === 'function') {
        try { window.__packs.press(it.uid); } catch (e) { fail('useKey', e); }
      }
      q.ui.keyConfirm = g.buildKeyConfirm || 0;
      say('swing');
      return true;
    }
    if (typeof equipItem === 'function') {
      try { equipItem(g, it, q); } catch (e) { fail('equip', e); }
      say('pickup');
    }
    return true;
  }

  function stepMenu(g, q, w, inp) {
    const P = Party();
    const m = q.ui || (q.ui = { tab: 'weapon', scroll: {}, keySel: 0, keyConfirm: 0, idx: 0 });
    const prevWho = P ? P.menuWho : 0;
    if (P && P.setMenuWho) P.setMenuWho(w);
    const gb = g.buildTab, gs = g.buildScroll, gk = g.buildKeySel, gc = g.buildKeyConfirm;
    try {
      if (!m.scroll) m.scroll = {};
      g.buildTab = m.tab; g.buildScroll = m.scroll; g.buildKeySel = m.keySel; g.buildKeyConfirm = m.keyConfirm;
      if (inp.left || inp.right) {
        const i = Math.max(0, TABS.indexOf(m.tab));
        m.tab = TABS[(i + (inp.right ? 1 : TABS.length - 1)) % TABS.length];
        m.idx = 0; m.keyConfirm = 0;
        g.buildTab = m.tab; g.buildKeyConfirm = 0;
        say('swing');
      }
      let kind = m.tab;
      if (inp.click) {
        const c = inp.click;
        const box = panelBox(w);
        const tx = c.x - (box.x + PANEL_PAD_X), ty = c.y - (box.y + TAB_Y);
        if (ty >= 0 && ty <= TAB_H && tx >= 0) {
          const ti = Math.floor(tx / TAB_STEP);
          if (ti >= 0 && ti < TABS.length && (tx - ti * TAB_STEP) <= TAB_W) {
            m.tab = TABS[ti]; m.idx = 0; m.keyConfirm = 0; g.buildTab = m.tab;
          }
        }
      }
      kind = m.tab;
      const full = packList(g, q, kind);
      let idx = clamp(m.idx | 0, 0, Math.max(0, full.length - 1));
      if (inp.up || (inp.wheel && inp.wheel < 0)) idx = Math.max(0, idx - 1);
      if (inp.down || (inp.wheel && inp.wheel > 0)) idx = Math.min(Math.max(0, full.length - 1), idx + 1);
      let off = clamp(m.scroll[kind] || 0, 0, Math.max(0, full.length - ROWS));
      if (idx < off) off = idx;
      if (idx > off + ROWS - 1) off = idx - (ROWS - 1);
      off = clamp(off, 0, Math.max(0, full.length - ROWS));
      m.idx = idx; m.scroll[kind] = off;
      g.buildScroll = m.scroll;
      if (inp.click) {
        const c = inp.click;
        const box = panelBox(w);
        const rx = c.x - (box.x + 4), ry = c.y - (box.y + HIT_ROWS_Y);
        if (rx >= 0 && rx <= box.w - 8 && ry >= 0 && ry <= ROWS * ROW_H) {
          const r = Math.floor(ry / ROW_H);
          const it = full[off + r];
          if (it) { m.idx = off + r; applyRow(g, q, kind, it); }
        }
        return;
      }
      let pressed = false;
      if (inp.digits) {
        for (let i = 1; i <= 9; i++) {
          if (!inp.digits[i]) continue;
          const r = full[off + i - 1];
          if (r) { m.idx = off + i - 1; applyRow(g, q, kind, r); pressed = true; }
        }
      }
      const it = full[m.idx];
      if (it && (inp.a || inp.use) && !pressed) {
        if (kind === 'key' && inp.use) { q.ui.keySel = it.uid || 0; applyRow(g, q, 'key', it); }
        else applyRow(g, q, kind, it);
      }
      m.tab = g.buildTab || m.tab;
      m.keySel = g.buildKeySel || m.keySel;
      m.keyConfirm = g.buildKeyConfirm || 0;
    } finally {
      g.buildTab = gb; g.buildScroll = gs; g.buildKeySel = gk; g.buildKeyConfirm = gc;
      if (P && P.setMenuWho) P.setMenuWho(prevWho);
    }
  }

  function menuFrame(g, dt) {
    const on = coop(g);
    if (!on) {
      g.__coopMenu = false;
      g.__hold = false;
      for (const q of knights(g)) if (q && q.menu) q.menu = null;
      return;
    }
    const ks = knights(g);
    for (const q of ks) if (q && q.menu && q.dead) closeMenuOf(g, q);
    if (g.mode !== 'play' && g.mode !== 'build') {
      g.__hold = false;
      g.__coopMenu = anyMenu(g);
      return;
    }
    if (g.mode === 'build') {          // the old shared screen has no place in a party
      g.mode = 'play';
      g.menuWho = 0;
      const P = Party();
      if (P && P.setMenuWho) P.setMenuWho(0);
    }
    const who = localWho(g);
    for (const w of who) {
      const q = g[SLOT[w]];
      if (!q) continue;
      // a legacy Player 2 without a pack of their own must never browse (and
      // so change) Player 1's pack
      if (w >= 2 && !q.run) continue;
      const inp = readInput(g, w);
      if (q.dead) {
        if (w === 1) { if (inp.build) eatKey1(g, 'build'); if (inp.pause) eatKey1(g, 'pause'); }
        continue;
      }
      if (q.menu) {
        if (inp.build || inp.pause || inp.roll) {
          closeMenuOf(g, q);
          if (w === 1) { if (inp.build) eatKey1(g, 'build'); if (inp.pause) eatKey1(g, 'pause'); }
          continue;
        }
        stepMenu(g, q, w, inp);
        if (w === 1 && inp.build) eatKey1(g, 'build');
      } else if (inp.build) {
        openMenuOf(g, q, w);
        if (w === 1) eatKey1(g, 'build');
      } else if (w === 1 && inp.pause) {
        // the pause screen stays a shared stop; the edge is left for it
      } else if (w >= 2 && inp.pause) {
        const P = Party();
        if (P && P.openMenu) { try { P.openMenu(w, 'paused'); } catch (_) {} }
      }
    }
    const live = ks.filter(q => q && !q.dead);
    const allIn = live.length > 0 && live.every(q => q.menu);
    g.__hold = allIn;
    g.__coopMenu = anyMenu(g);
  }

  function drawPanel(g, q, w, x, y) {
    const m = q.ui || (q.ui = { tab: 'weapon', scroll: {}, keySel: 0, keyConfirm: 0, idx: 0 });
    const run = runOf(g, q) || {};
    const col = COLOR[w] || '#e8bd63';
    const pw = PANEL_W, ph = PANEL_H;
    const kind = m.tab;
    const full = packList(g, q, kind);
    const idx = clamp(m.idx | 0, 0, Math.max(0, full.length - 1));
    const off = clamp((m.scroll && m.scroll[kind]) || 0, 0, Math.max(0, full.length - ROWS));
    rect(x, y, pw, ph, 'rgba(8,10,16,0.94)');
    rect(x, y, pw, 1, col);
    rect(x, y + ph - 1, pw, 1, 'rgba(0,0,0,0.7)');
    // name on its own line, current gear on the next: they never overlap
    text(String(q.name || ('PLAYER ' + w)).toUpperCase().slice(0, 18) + '  ·  ARMAMENTS', x + PANEL_PAD_X, y + 6, 7, col);
    const eq = run.equipped || {};
    const sum = ((eq.weapon && eq.weapon.name) || 'NO WEAPON') + ' · ' + ((eq.armor && eq.armor.name) || 'NO ARMOR');
    text(String(sum).toUpperCase().slice(0, 46), x + PANEL_PAD_X, y + 17, 5, '#8b93a6');
    for (let i = 0; i < TABS.length; i++) {
      const k = TABS[i];
      const tx = x + PANEL_PAD_X + i * TAB_STEP, ty = y + TAB_Y, tw = TAB_W, th = TAB_H;
      const on = k === kind;
      rect(tx, ty, tw, th, on ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.04)');
      if (on) rect(tx, ty + th - 1, tw, 1, col);
      text(TAB_LABEL[k], tx + tw / 2, ty + 5, 6, on ? col : '#7c8598', 'center');
    }
    if (!full.length) text('NOTHING IN THIS TAB', x + pw / 2, y + 116, 6, '#5f6879', 'center');
    for (let r = 0; r < ROWS; r++) {
      const it = full[off + r];
      if (!it) break;
      const ry = y + ROWS_Y + r * ROW_H;
      const here = (off + r) === idx;
      if (here) {
        rect(x + 6, ry - 2, pw - 12, 14, 'rgba(232,189,99,0.14)');
        rect(x + 6, ry - 2, 2, 14, col);
      }
      const equipped = isEquipped(run, it);
      text(String(off + r + 1), x + 12, ry, 5, '#5f6879');
      text(String(it.name || it.shortName || '?').toUpperCase().slice(0, 30), x + 24, ry, 6, equipped ? col : '#c3cad8');
      if (equipped) text('EQUIPPED', x + pw - 10, ry, 5, col, 'right');
    }
    // the bitmap font is 6 px a letter: keep each hint inside the 310 px panel
    const hint = w === 1 ? 'CLICK A ROW · ENTER EQUIP · TAB / ESC CLOSE'
      : w === 2 ? 'NUMPAD0 CLOSE · BACKSLASH EQUIP'
        : 'VIEW CLOSE · A EQUIP';
    text(hint, x + pw / 2, y + ph - 13, 5, '#5f6879', 'center');
  }

  function drawMenus(g) {
    const ks = knights(g).filter(q => q && q.menu && !q.dead);
    if (!ks.length) return;
    const live = knights(g).filter(q => q && !q.dead);
    if (ks.length >= live.length) rect(0, 0, W, H, 'rgba(4,5,9,0.72)');
    for (const q of ks) {
      const w = whoOf(g, q);
      const box = panelBox(w);
      drawPanel(g, q, w, box.x, box.y);
    }
  }

  // ================================================================ touch menus
  // On a phone the canvas panel is tiny and the thumb pad sits on top of it.
  // There the armaments menu is a real page panel over the whole screen: big
  // tabs, big rows, a scrollable list and its own CLOSE button. The thumb pad
  // and the HUD buttons hide while it is open. Each open knight gets a panel
  // of its own, and a tap on a panel changes only that knight's pack.
  const TOUCH = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
  let armRoot = null;
  let armShown = false;
  const armState = {};

  function armEsc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function armBuild() {
    if (armRoot || typeof document === 'undefined' || !document.body) return;
    const style = document.createElement('style');
    style.textContent =
      '#hv-arm{position:fixed;inset:0;z-index:40;display:none;flex-direction:column;gap:8px;' +
      'padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));' +
      'background:rgba(4,6,10,0.96);overflow:hidden;box-sizing:border-box;' +
      'font-family:"Courier New",monospace;color:#c3cad8}' +
      '#hv-arm.show{display:flex}' +
      'body.hv-arm-open .pad,body.hv-arm-open .hud-btn{display:none !important}' +
      '#hv-arm-panels{display:flex;flex-direction:column;gap:8px;flex:1 1 auto;min-height:0;' +
      'align-items:stretch;justify-content:flex-start;width:100%;overflow-y:auto;' +
      '-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '@media (min-width:700px){#hv-arm-panels{flex-direction:row;align-items:stretch;justify-content:center}}' +
      '.hv-arm{display:flex;flex-direction:column;flex:0 1 auto;min-height:0;width:100%;max-width:520px;' +
      'margin:0 auto;background:#0b0f16;border:1px solid #2a3446;border-radius:12px;padding:10px;box-sizing:border-box}' +
      '@media (min-width:700px){.hv-arm{flex:1 1 0;max-width:520px;margin:0;width:auto}}' +
      '.hv-arm-top{display:flex;align-items:center;gap:8px;flex:0 0 auto}' +
      '.hv-arm-name{flex:1 1 auto;min-width:0;font-size:15px;font-weight:bold;letter-spacing:1px;' +
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.hv-arm-close{flex:0 0 auto;min-height:44px;min-width:76px;padding:0 12px;border-radius:10px;' +
      'border:1px solid #3a465c;background:#151b26;color:#dfe6f5;font:bold 13px "Courier New",monospace;' +
      'letter-spacing:1px;cursor:pointer;touch-action:manipulation}' +
      '.hv-arm-close:active{transform:scale(0.96)}' +
      '.hv-arm-sum{margin:4px 0 8px;font-size:12px;color:#8b93a6;overflow:hidden;text-overflow:ellipsis;' +
      'white-space:nowrap;flex:0 0 auto}' +
      '.hv-arm-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:8px;flex:0 0 auto}' +
      '.hv-arm-tab{min-height:44px;padding:0 2px;border-radius:9px;border:1px solid #2a3446;background:#151b26;' +
      'color:#9aa3b2;font:bold 12px "Courier New",monospace;cursor:pointer;touch-action:manipulation}' +
      '.hv-arm-row{display:flex;align-items:center;gap:8px;flex:0 0 auto;width:100%;min-height:48px;' +
      'padding:6px 10px;border-radius:9px;border:1px solid #1f2836;background:#10151f;color:#dfe6f5;' +
      'font:bold 14px "Courier New",monospace;text-align:left;cursor:pointer;touch-action:manipulation}' +
      '.hv-arm-row.on{background:rgba(232,189,99,0.14)}' +
      '.hv-arm-row .num{color:#6f7a90;font-size:12px;min-width:18px}' +
      '.hv-arm-row .nm{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.hv-arm-row .eq{flex:0 0 auto;font-size:11px;color:#e8bd63}' +
      '.hv-arm-list{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
      'touch-action:pan-y;display:flex;flex-direction:column;gap:5px;padding-right:2px}' +
      '.hv-arm-empty{padding:16px 0;text-align:center;font-size:13px;color:#7c8598}' +
      '.hv-arm-hint{flex:0 0 auto;margin-top:8px;text-align:center;font-size:11px;line-height:1.35;color:#7b8497}';
    document.head.appendChild(style);
    armRoot = document.createElement('div');
    armRoot.id = 'hv-arm';
    armRoot.innerHTML = '<div id="hv-arm-panels"></div>';
    document.body.appendChild(armRoot);
    // A tap on the MENU button opens this panel under the same finger. The
    // release must not press whatever the panel draws there (CLOSE sits right
    // under MENU on a landscape phone), so a click only counts after a press
    // that started on the panel itself.
    armRoot.addEventListener('pointerdown', () => { armArmed = true; }, true);
    armRoot.addEventListener('pointercancel', () => { armArmed = false; }, true);
    armRoot.addEventListener('click', armClick);
  }

  function armHtml(w, tab, full, idx, run, col) {
    const q = GAME && GAME[SLOT[w]];
    const title = String((q && q.name) || ('PLAYER ' + w)).toUpperCase().slice(0, 18) + ' · ARMAMENTS';
    const eq = run.equipped || {};
    const sum = ((eq.weapon && eq.weapon.name) || 'NO WEAPON') + ' · ' + ((eq.armor && eq.armor.name) || 'NO ARMOR');
    let h = '<div class="hv-arm-top">' +
      '<div class="hv-arm-name" style="color:' + col + '">' + armEsc(title) + '</div>' +
      '<button type="button" class="hv-arm-close" data-hv="close" data-who="' + w + '">CLOSE</button></div>' +
      '<div class="hv-arm-sum">' + armEsc(sum) + '</div>' +
      '<div class="hv-arm-tabs">';
    for (const k of TABS) {
      const on = k === tab;
      h += '<button type="button" class="hv-arm-tab' + (on ? ' on' : '') + '" data-hv="tab" data-tab="' + k +
        '" data-who="' + w + '"' + (on ? ' style="color:' + col + ';border-color:' + col + '"' : '') +
        '>' + TAB_LABEL[k] + '</button>';
    }
    h += '</div><div class="hv-arm-list" data-tab="' + tab + '">';
    if (!full.length) h += '<div class="hv-arm-empty">NOTHING IN THIS TAB</div>';
    for (let r = 0; r < full.length; r++) {
      const it = full[r];
      const on = r === idx;
      const worn = isEquipped(run, it);
      h += '<button type="button" class="hv-arm-row' + (on ? ' on' : '') + '" data-hv="row" data-row="' + r +
        '" data-who="' + w + '"' + (on ? ' style="border-color:' + col + '"' : '') + '>' +
        '<span class="num">' + (r + 1) + '</span>' +
        '<span class="nm"' + (worn ? ' style="color:' + col + '"' : '') + '>' +
        armEsc(String(it.name || it.shortName || '?').toUpperCase()) + '</span>' +
        (worn ? '<span class="eq">EQUIPPED</span>' : '') + '</button>';
    }
    const hint = 'TAP A ROW TO EQUIP' + (full.length > 5 ? '  ·  SCROLL FOR MORE' : '') + '  ·  TAP CLOSE WHEN DONE';
    h += '</div><div class="hv-arm-hint">' + hint + '</div>';
    return h;
  }

  function armShow(g, q, w) {
    const m = q.ui || (q.ui = { tab: 'weapon', scroll: {}, keySel: 0, keyConfirm: 0, idx: 0 });
    const tab = TABS.indexOf(m.tab) >= 0 ? m.tab : 'weapon';
    const run = runOf(g, q) || {};
    const col = COLOR[w] || '#e8bd63';
    const full = packList(g, q, tab);
    const idx = clamp(m.idx | 0, 0, Math.max(0, full.length - 1));
    const st = armState[w] || (armState[w] = { sig: '', el: null });
    const panels = document.getElementById('hv-arm-panels');
    if (!panels) return;
    if (!st.el) { st.el = document.createElement('div'); st.el.className = 'hv-arm'; st.el.dataset.who = String(w); st.sig = ''; }
    if (st.el.parentNode !== panels) panels.appendChild(st.el);
    let sig = w + '|' + tab + '|' + idx + '|' + String(q.name || '') + '|' + full.length;
    for (const it of full) sig += '|' + (it.uid || it.name || '') + (isEquipped(run, it) ? '1' : '0');
    const eq = run.equipped || {};
    sig += '|' + ((eq.weapon && eq.weapon.name) || '') + '|' + ((eq.armor && eq.armor.name) || '');
    if (sig === st.sig) return;
    let keep = 0;
    const old = st.el.querySelector ? st.el.querySelector('.hv-arm-list') : null;
    if (old && old.getAttribute && old.getAttribute('data-tab') === tab) keep = old.scrollTop || 0;
    st.el.innerHTML = armHtml(w, tab, full, idx, run, col);
    const nl = st.el.querySelector ? st.el.querySelector('.hv-arm-list') : null;
    if (nl) nl.scrollTop = keep;
    st.sig = sig;
  }

  let armArmed = false;
  function armClick(e) {
    if (!armArmed) return;
    armArmed = false;
    const g = GAME;
    if (!g) return;
    const t = e && e.target;
    const hit = t && t.closest ? t.closest('[data-hv]') : null;
    if (!hit) return;
    if (e.cancelable) e.preventDefault();
    const w = parseInt(hit.getAttribute('data-who'), 10) || 0;
    const act = hit.getAttribute('data-hv');
    const q = w ? g[SLOT[w]] : null;
    if (!q || !q.menu) return;
    const m = q.ui || (q.ui = { tab: 'weapon', scroll: {}, keySel: 0, keyConfirm: 0, idx: 0 });
    const P = Party();
    const prevWho = P ? P.menuWho : 0;
    if (P && P.setMenuWho) P.setMenuWho(w);
    const gb = g.buildTab, gs = g.buildScroll, gk = g.buildKeySel, gc = g.buildKeyConfirm;
    try {
      if (act === 'close') { closeMenuOf(g, q); say('miss'); return; }
      if (act === 'tab') {
        const k = hit.getAttribute('data-tab');
        if (TABS.indexOf(k) >= 0 && m.tab !== k) { m.tab = k; m.idx = 0; m.keyConfirm = 0; g.buildKeyConfirm = 0; say('swing'); }
        return;
      }
      if (act === 'row') {
        const r = parseInt(hit.getAttribute('data-row'), 10) || 0;
        const kind = TABS.indexOf(m.tab) >= 0 ? m.tab : 'weapon';
        const full = packList(g, q, kind);
        const it = full[r];
        if (!it) return;
        m.idx = r;
        g.buildTab = kind; g.buildKeySel = m.keySel || 0; g.buildKeyConfirm = m.keyConfirm || 0;
        applyRow(g, q, kind, it);
        m.keySel = g.buildKeySel || m.keySel;
        m.keyConfirm = g.buildKeyConfirm || 0;
      }
    } catch (err) { fail('touchMenu', err); }
    finally {
      g.buildTab = gb; g.buildScroll = gs; g.buildKeySel = gk; g.buildKeyConfirm = gc;
      if (P && P.setMenuWho) P.setMenuWho(prevWho);
    }
  }

  function armHide() {
    if (!armShown) return;
    armShown = false;
    try { if (armRoot) armRoot.classList.remove('show'); } catch (_) {}
    try { document.body.classList.remove('hv-arm-open'); } catch (_) {}
    for (const w of [1, 2, 3, 4]) {
      const st = armState[w];
      if (!st) continue;
      if (st.el && st.el.parentNode) st.el.parentNode.removeChild(st.el);
      st.el = null; st.sig = '';
    }
  }

  function touchArm(g) {
    if (!g || !g.level || !g.player || g.mode !== 'play' || isGuest() || !coop(g)) { armHide(); return; }
    const ks = knights(g).filter(q => q && q.menu && !q.dead);
    if (!ks.length) { armHide(); return; }
    armBuild();
    if (!armRoot) return;
    const seen = {};
    for (const q of ks) {
      const w = whoOf(g, q);
      if (!w || w > 4) continue;
      seen[w] = true;
      armShow(g, q, w);
    }
    for (const w of [1, 2, 3, 4]) {
      const st = armState[w];
      if (st && st.el && !seen[w]) {
        if (st.el.parentNode) st.el.parentNode.removeChild(st.el);
        st.el = null; st.sig = '';
      }
    }
    if (!armShown) {
      armShown = true;
      try { armRoot.classList.add('show'); document.body.classList.add('hv-arm-open'); } catch (_) {}
    }
  }

  // ================================================================ shared rise
  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    try {
      const party = knights(game);
      const wipe = !!(game && party.length > 1 && party.every(q => q && q.dead));
      const onMain = !!(main && game && game.level === main.level);
      if (wipe && onMain && game.mode === 'play') {
        if (game.__wipe) return undefined;          // both deaths in one frame: one reset
        game.__wipe = true;
        try { sharedWipe(game, party); } finally { game.__wipe = false; }
        return undefined;
      }
    } catch (e) { fail('playerDie', e); }
    return basePlayerDie.apply(this, arguments);
  };

  function sharedWipe(g, party) {
    const P = Party();
    g.deaths = (g.deaths || 0) + 1;
    for (const q of party) {
      const qRun = P ? P.runOf(g, q) : g.run;
      if (!qRun) continue;
      const owner = P ? P.whoOf(g, q) : 1;
      g.corpses.push({
        level: g.levelIndex,
        x: Math.round(q.x),
        y: Math.round(q.y),
        items: lostGear(qRun),
        gold: qRun.gold || 0,
        owner: owner
      });
      rebuildAfterDeath(qRun, permanentGear(qRun), qRun.equipped);
      qRun.gold = 0;
    }
    refreshStats();
    for (const q of party) closeMenuOf(g, q);
    g.mode = 'dead';
    g.deadT = 0;
    g.shake = 12;
    g.__hold = false;
    for (const q of party) { try { spark(g, q.x + q.w / 2, q.y + q.h / 2, 44, '#ff5c4d', 230, 1.3); } catch (_) {} }
    say('die');
  }

  function confirmOf(g, q) {
    const w = whoOf(g, q);
    if (w === 1) return !!(typeof K !== 'undefined' && K.confirm && K.confirm());
    if (isNetHost()) return false;
    if (padEdge(w, 'jump')) return true;
    if (w === 2) {
      const k2 = window.__keys && window.__keys.p2;
      if (k2 && k2.jump && k2.jump()) return true;
    }
    return false;
  }

  function riseFrame(g) {
    if (g.mode !== 'dead' || g.__rising || !(g.deadT > 0.9)) return;
    const ks = knights(g);
    if (ks.length < 2) return;             // a lone knight keeps the classic Enter
    let ok = false;
    for (const q of ks) if (q && confirmOf(g, q)) { ok = true; break; }
    if (!ok) return;
    g.__rising = true;
    try {
      for (const q of ks) closeMenuOf(g, q);
      if (typeof restartAfterDeath === 'function') restartAfterDeath(g);
      else g.mode = 'play';
      const P = Party();
      if (P && P.refresh) P.refresh();
    } finally { g.__rising = false; }
  }

  // ================================================================ acting knight
  // A knight who is not Player 1 presses interact: the press is lent to the
  // game for this frame with that knight in Player 1's seat, so doors, exits,
  // room NPCs, chests and chest events all read the knight who actually
  // pressed. Everything is put back before the frame ends.
  function actingKnight(g) {
    if (isGuest() || g.mode !== 'play' || !g.player) return null;
    if (g.__hold) return null;
    const ks = knights(g);
    if (ks.length < 2) return null;
    if (!g.player.menu && typeof K !== 'undefined' && K.interact && K.interact()) return null;
    for (const q of ks) {
      if (!q || q === g.player || q.dead || q.menu) continue;
      const IN = q.input;
      if (IN && typeof IN.interact === 'function' && IN.interact()) return q;
    }
    return null;
  }
  function startAct(g, q) {
    const st = {
      player: g.player, stats: g.stats, run: g.run,
      p1: g.__p1, act: g.__act, key: null
    };
    g.__p1 = g.player;
    g.__act = q;
    g.player = q;
    g.stats = statsOf(g, q);
    g.run = runOf(g, q);
    try {
      const binds = window.__keys && window.__keys.binds;
      const code = binds && binds.interact;
      if (code && !just[code]) { just[code] = true; st.key = code; }
    } catch (_) {}
    return st;
  }
  function endAct(g, st) {
    g.player = st.player;
    g.stats = st.stats;
    g.run = st.run;
    if (st.p1 === undefined) { try { delete g.__p1; } catch (_) { g.__p1 = undefined; } } else g.__p1 = st.p1;
    if (st.act === undefined) { try { delete g.__act; } catch (_) { g.__act = undefined; } } else g.__act = st.act;
    if (st.key) just[st.key] = false;
  }

  // ================================================================ the hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    let swap = null;
    if (g && g.level && g.player) {
      try { sessionFrame(g); } catch (e) { fail('session', e); }
      try { menuFrame(g, dt); } catch (e) { fail('menu', e); }
      try { riseFrame(g); } catch (e) { fail('rise', e); }
      try {
        const act = actingKnight(g);
        if (act) swap = startAct(g, act);
      } catch (e) { fail('act', e); swap = null; }
    }
    try {
      baseUpdate(dt);
    } finally {
      if (swap) { try { endAct(g, swap); } catch (e) { fail('act:end', e); } }
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    try {
      const g = GAME;
      if (TOUCH) touchArm(g);
      if (!g || !g.level || !g.player) return;
      if (g.mode === 'play' && !isGuest() && coop(g) && anyMenu(g)) {
        if (!TOUCH) drawMenus(g);
      }
      if (g.mode === 'dead' && !isGuest() && knights(g).length > 1) {
        text('ANY KNIGHT: ENTER / PAD A TO RISE', W / 2, 330, 6, '#8b93a6', 'center');
      }
    } catch (e) { fail('render', e); }
  };

  window.__coopMenus = {
    active: g => coop(g || GAME),
    has: w => { const g = GAME; const q = g && g[SLOT[w]]; return !!(q && q.menu); },
    closeAll: g => { const game = g || GAME; for (const q of knights(game)) closeMenuOf(game, q); }
  };
  window.__cooprepair = {
    errors: () => errs.slice(),
    main: () => main ? { index: main.index, live: main.live.length, level: main.level } : null,
    session: () => ({ kind: sess.kind, ev: sess.ev }),
    back: () => sess.back ? { p1: sess.back.p1, same: sess.back.level === (GAME && GAME.level), who: sess.back.who.map(r => ({ x: r.x, y: r.y })) } : null,
    place: () => main ? { p1x: main.p1x, p1y: main.p1y } : null,
    sharedWipe: (g) => sharedWipe(g || GAME, knights(g || GAME))
  };
})();
