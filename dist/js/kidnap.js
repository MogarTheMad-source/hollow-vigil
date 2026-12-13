/* Hollow Vigil: KIDNAPPINGS.

   The alien beam, the pirate ambush and the car that throws the knight into the
   Cretaceous already existed, but each one fired the moment a level loaded. This
   file makes them interrupt an ordinary walk instead: the same single roll, the
   same odds, the same one-per-run plan, but the abduction waits for open ground
   and then plays its own entrance in the world the knight was already in.

   It is only a scheduler and a set of entrance effects. Each event still owns
   its world, its boss, its reward and its way home.

   Rules kept here:
     - one pending kidnapping at a time, and none while any other event is open
     - no abduction in menus, boss intros, boss fights, death, co-op or rooms
     - the plan's single roll is never rerolled; a cancelled attempt is offered
       again on a later level instead of being lost
     - the exact level object, position, camera, enemies, boss, chests and
       corpses are what the event returns to (the events snapshot them)
     - every step is written to the developer log (window.__evd) */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof ctx === 'undefined') return;

  const NAMES = { ufo: 'UFO ABDUCTION', pirates: 'PIRATE KIDNAPPING', past: 'TIME TRAVEL' };
  const WARN = { ufo: 1.8, pirates: 1.4, past: 1.8 };
  const WAIT_MIN = 3.0;          // never on the loading banner
  const WAIT_MAX = 7.5;

  let pending = null;            // { id, t, delay, warnT, phase }
  let activeRun = null;          // { id, level, x, y, cam, at }
  let lastLevel = null;

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function note(s) {
    try { if (window.__evd && window.__evd.note) window.__evd.note('KIDNAP ' + s); } catch (e) { /* private */ }
  }

  function apiOf(id) {
    const name = { ufo: '__ufo', pirates: '__pirates', past: '__past' }[id];
    return name ? window[name] : null;
  }

  function planOf(id) {
    const a = apiOf(id);
    return a && a.plan ? a.plan : null;
  }

  function isActive(id) {
    const a = apiOf(id);
    if (!a) return false;
    try {
      if (id === 'ufo') return !!a.active;
      if (id === 'pirates') return !!a.active;
      if (id === 'past') return !!a.active;
    } catch (e) { /* no api */ }
    return false;
  }

  // every other world, room and cutscene that must not be interrupted
  const BUSY = [
    ['__ufo', 'active'], ['__pirates', 'active'], ['__past', 'active'],
    ['__rift', 'active'], ['__hunter', 'active'], ['__hell', 'active'],
    ['__dragon', 'active'], ['__valhalla', 'stage'], ['__secret', 'active'],
    ['__gb', 'active'], ['__bride', 'active'], ['__kraken', 'stage'],
    ['__pelican', 'stage'], ['__mimic', 'active'], ['__giant', 'stage'],
    ['__leprechaun', 'active'], ['__godzilla', 'active'], ['__wasteland', 'active'],
    ['__sea', 'active'], ['__west', 'active'], ['__heaven', 'active'],
    ['__poker', 'active'], ['__ghost', 'active'], ['__mirror', 'active'],
    ['__concert', 'active'], ['__fortune', 'active'], ['__disco', 'active'],
    ['__aquarium', 'active'], ['__devroom', 'active'], ['__fish', 'active']
  ];

  function busy() {
    for (const [name, key] of BUSY) {
      const v = window[name];
      if (!v) continue;
      try {
        const val = v[key];
        // several worlds report stage 'none' or 'idle' while they are closed
        if (typeof val === 'string') { if (val && val !== 'none' && val !== 'idle') return name; }
        else if (val) return name;
      } catch (e) { /* read only */ }
    }
    return null;
  }

  function partySize(g) {
    try { if (window.__party && __party.count) return __party.count(g); } catch (e) { /* no party */ }
    let n = 1;
    if (g.p2) n++;
    return n;
  }

  function why(g) {
    if (!g || !g.level || !g.player) return 'no level';
    if (g.mode !== 'play') return 'not in play';
    if (g.player.dead) return 'knight down';
    if (g.player.onGround === false) return 'in the air';
    if (g.bossIntro > 0) return 'boss entrance';
    if (g.fogActive) return 'boss arena sealed';
    if (g.boss && !g.boss.dead) return 'boss fight';
    if (g.level.gateOpen) return 'level already won';
    if (partySize(g) > 1) return 'co-op';
    const b = busy();
    if (b) return b + ' is open';
    return '';
  }

  function safe(g) { return why(g) === ''; }

  function release(g) {
    if (!pending) return;
    const plan = planOf(pending.id);
    if (plan) {
      plan.armed = false;
      plan.fired = false;
      plan.at = g && typeof g.levelIndex === 'number' ? g.levelIndex : plan.at;
    }
    note(pending.id.toUpperCase() + ' — moment lost, will try another level');
    pending = null;
  }

  // Called by the three event files at the moment their plan says "this level".
  // Returns true when the kidnapping is queued; false means the caller should
  // fire immediately (module missing, developer test, or unplayable moment).
  function arm(id, g) {
    const game = g || GAME;
    if (!NAMES[id] || !game || !game.level || !game.run) return false;
    if (pending) { note(NAMES[id] + ' — refused, ' + NAMES[pending.id] + ' is already queued'); return false; }
    if (activeRun) { note(NAMES[id] + ' — refused, ' + NAMES[activeRun.id] + ' is playing'); return false; }
    if (isActive(id)) { note(NAMES[id] + ' — refused, already in its world'); return false; }
    if (busy()) {
      const plan = planOf(id);
      if (plan) { plan.at = game.levelIndex + 1; plan.armed = false; }
      note(NAMES[id] + ' — deferred, ' + busy() + ' is open');
      return true;
    }
    if (partySize(game) > 1) {
      const plan = planOf(id);
      if (plan) { plan.at = game.levelIndex + 1; plan.armed = false; }
      note(NAMES[id] + ' — skipped for co-op, offered on a later level');
      return true;
    }
    pending = {
      id, phase: 'wait', t: 0, delay: WAIT_MIN + R() * (WAIT_MAX - WAIT_MIN),
      warnT: WARN[id], levelIndex: game.levelIndex
    };
    const plan = planOf(id);
    if (plan) plan.armed = true;
    note(NAMES[id] + ' — roll hit · queued on level ' + (game.levelIndex + 1) + ' · waiting for open ground');
    return true;
  }

  function beginWarn(g) {
    const p = g.player;
    pending.phase = 'warn';
    pending.warnT = WARN[pending.id];
    pending.x = p.x + p.w / 2;
    pending.y = p.y + p.h;
    g.shake = Math.max(g.shake, 5);
    const b = {
      ufo: ['A LIGHT TAKES YOU', 'SOMETHING IS ABOVE THE TREES', '#9fe8c8'],
      pirates: ['TAKEN BY PIRATES', 'THEY CAME OUT OF NOWHERE', '#ffd06a'],
      past: ['THE AIR TURNS COLD', 'SOMETHING IS COMING', '#a8ecff']
    }[pending.id];
    // a small line over the knight: the full banner would hide the ship itself
    try { floatText(g, p.x + p.w / 2, p.y - 34, b[0], b[2], 8); } catch (e) { /* optional */ }
    if (g.banner && g.banner.t < 1) g.banner = null;
    if (pending.id === 'ufo') { say('boss'); say('cast'); }
    else if (pending.id === 'pirates') { say('swing'); say('hit'); }
    else { say('cast'); say('hit'); }
    note(NAMES[pending.id] + ' — entrance sequence playing');
  }

  function fire(g) {
    const id = pending.id;
    const p = g.player;
    const at = {
      id, level: g.levelIndex, levelRef: g.level,
      x: p.x, y: p.y, cam: g.cam.x,
      enemies: g.enemies.length, chests: (g.level.chests || []).map(c => !!c.opened)
    };
    const a = apiOf(id);
    let ok = false;
    try {
      if (id === 'ufo') ok = a.enter();
      else if (id === 'pirates') ok = a.start();
      else if (id === 'past') ok = a.start();
    } catch (e) { ok = false; }
    const plan = planOf(id);
    if (!ok) {
      if (plan) { plan.armed = false; plan.fired = false; }
      note(NAMES[id] + ' — world failed to open, knight stays put');
      g.banner = { text: 'THE MOMENT PASSES', sub: 'THE WORLD THINKS BETTER OF IT', t: 2.4, color: '#8b93a6' };
      pending = null;
      return false;
    }
    if (plan) { plan.fired = true; plan.armed = false; }
    pending = null;
    activeRun = at;
    note(NAMES[id] + ' — world loaded · knight taken from level ' + (at.level + 1) +
      ' at ' + Math.round(at.x) + ',' + Math.round(at.y));
    return true;
  }

  function finishRun(g) {
    if (!activeRun) return;
    const at = activeRun;
    activeRun = null;
    const sameLevel = g && g.levelIndex === at.level;
    const dx = g && g.player ? Math.abs(g.player.x - at.x) : 999;
    const dy = g && g.player ? Math.abs(g.player.y - at.y) : 999;
    const backOk = sameLevel && dx < 2 && dy < 2;
    note(NAMES[at.id] + ' — completed · ' + (backOk
      ? 'returned to level ' + (at.level + 1) + ' at ' + Math.round(at.x) + ',' + Math.round(at.y)
      : 'RETURN MISMATCH (level ' + ((g && g.levelIndex) + 1) + ', ' + Math.round(dx) + ',' + Math.round(dy) + ')'));
  }

  // ---------------------------------------------------------------- the frame
  function tick(dt) {
    const g = GAME;
    if (!g || !g.level) {
      if (pending) { pending = null; }
      return;
    }
    if (g.level !== lastLevel) {
      lastLevel = g.level;
      if (pending && pending.phase === 'warn') {
        pending.phase = 'wait';
        pending.t = 1;
        pending.warnT = WARN[pending.id];
        note(NAMES[pending.id] + ' — level changed mid-entrance, entrance held');
      }
    }

    if (activeRun) {
      if (!isActive(activeRun.id)) finishRun(g);
      else return;                       // no second kidnapping during a world
    }

    if (!pending) return;
    if (g.mode === 'dead') { release(g); return; }
    if (g.mode !== 'play') return;       // menus, pause, death, rooms: wait

    if (pending.phase === 'wait') {
      pending.t += dt;
      if (pending.t < pending.delay) return;
      const no = why(g);
      if (no) {
        if (pending.why !== no) { pending.why = no; note(NAMES[pending.id] + ' — waiting: ' + no); }
        return;
      }
      pending.why = '';
      beginWarn(g);
      return;
    }

    // the entrance
    pending.warnT -= dt;
    if (g.player) {
      // the knight slows as the light or the net closes in
      g.player.vx *= 0.86;
      if (pending.id === 'ufo') g.player.vy *= 0.9;
    }
    if (pending.warnT <= 0) fire(g);
  }

  // ---------------------------------------------------------------- art
  function silhouette(px, gy, pr, side) {
    const x = Math.round(px + side * (54 - 34 * pr));
    const y = Math.round(gy - 26);
    rect(x - 3, y, 6, 8, '#120e16');            // head
    rect(x - 2, y + 2, 1, 1, '#ffd06a');        // eye
    rect(x - 4, y + 8, 8, 12, '#1c1520');       // coat
    rect(x - 4, y + 20, 3, 7, '#120e16');
    rect(x + 1, y + 20, 3, 7, '#120e16');
    rect(x - 5, y + 6, 10, 2, '#4a1f2a');       // bandana
    rect(x - 6, y + 11, 2, 1, '#e8bd63');       // cutlass
    rect(x - 7, y + 12, 1, 6, '#e8d8b0');
  }

  function drawWarn(g) {
    if (!pending || pending.phase !== 'warn' || !g.player) return;
    const p = g.player;
    const px = p.x + p.w / 2 - g.cam.x;
    const gy = p.y + p.h;
    const k = clamp(1 - pending.warnT / WARN[pending.id], 0, 1);
    ctx.save();

    if (pending.id === 'ufo') {
      // the beam: slices wider at the top, and a saucer coming down
      const topY = gy - 200 + 60 * k;
      for (let i = 0; i < 10; i++) {
        const t = i / 10;
        const w = 8 + t * 62;
        ctx.globalAlpha = 0.18 + 0.24 * (1 - t);
        rect(px - w / 2, topY + i * 13, w, 13, '#bffff0');
      }
      // bright edges and a core, so the beam reads against any background
      ctx.globalAlpha = 0.55;
      rect(px - 3, topY, 6, gy - topY, '#e8fff8');
      rect(px - 34, topY + 60, 2, gy - topY - 60, '#9fe8c8');
      rect(px + 32, topY + 60, 2, gy - topY - 60, '#9fe8c8');
      ctx.globalAlpha = 0.95;
      const sy = topY - 12;
      rect(px - 34, sy + 6, 68, 3, '#6f8a78');
      rect(px - 30, sy + 3, 60, 5, '#4f6659');
      rect(px - 20, sy, 40, 5, '#8aa898');
      rect(px - 8, sy - 4, 16, 5, '#b0c8b8');
      for (let i = -3; i <= 3; i++) {
        ctx.globalAlpha = 0.55 + 0.4 * Math.sin(g.time * 10 + i);
        rect(px + i * 10 - 1, sy + 12, 2, 2, '#c8fff0');
      }
      // the knight's outline rising in the beam
      ctx.globalAlpha = 0.55;
      rect(px - 4, gy - 22 - 46 * k, 8, 14, '#dff4ff');
      rect(px - 3, gy - 26 - 46 * k, 6, 5, '#dff4ff');
    } else if (pending.id === 'pirates') {
      // torchlight first, so the raiders read against the dark bricks
      for (const side of [-1, 1]) {
        const tx = px + side * 66;
        ctx.globalAlpha = 0.10 + 0.05 * Math.sin(g.time * 14 + side);
        rect(tx - 18, gy - 66, 36, 54, '#ffb347');
        ctx.globalAlpha = 0.16;
        rect(tx - 9, gy - 58, 18, 42, '#ffd06a');
        ctx.globalAlpha = 0.95;
        rect(tx - 1, gy - 44, 2, 14, '#6b4a2a');
        rect(tx - 2, gy - 50, 4, 6, '#ffb347');
        rect(tx - 1, gy - 53, 2, 4, '#fff0c0');
      }
      ctx.globalAlpha = 1;
      silhouette(px, gy, k, -1);
      silhouette(px, gy, k, 1);
      // the net drops over the knight, bright enough to see
      ctx.globalAlpha = 0.95;
      for (let i = 0; i < 7; i++) rect(px - 34 + i * 10, gy - 34 + i, 1, 34 - i, '#f0d090');
      for (let i = 0; i < 4; i++) rect(px - 35, gy - 32 + i * 9, 70, 1, '#f0d090');
      ctx.globalAlpha = 1;
      rect(px - 36, gy - 36, 72, 2, '#c8a060');
      rect(px - 4, gy - 42, 8, 6, '#ffd06a');   // the weight that pins it
      rect(px - 2, gy - 47, 4, 5, '#e8b060');
    } else {
      // time: rings, a cold flicker, and headlights sweeping in
      ctx.globalAlpha = 0.10 + 0.10 * k;
      rect(0, 0, W, H, '#a8ecff');
      for (let i = 0; i < 4; i++) {
        const r = 10 + i * 16 + k * 26;
        ctx.globalAlpha = 0.7 - i * 0.13;
        ctx.strokeStyle = '#a8ecff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, gy - 14, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.8;
      const hx = -40 + (px + 40) * k;
      rect(hx, gy - 22, 26, 3, '#ffd76a');
      rect(hx - 10, gy - 20, 12, 2, '#fff2c8');
      // lightning
      if (Math.floor(g.time * 12) % 3 === 0) {
        ctx.globalAlpha = 0.35;
        rect(0, 0, W, H, '#dff4ff');
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    try { tick(dt); } catch (e) { /* never stop the game */ }
  };

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!g || g.mode !== 'play') return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    try { drawWarn(g); } catch (e) { /* art optional */ }
    ctx.restore();
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function () {
    lastLevel = null;
    if (pending) {
      pending.phase = 'wait';
      pending.t = 0;
      pending.warnT = WARN[pending.id];
      pending.levelIndex = GAME.levelIndex;
    }
    return baseLoadLevel.apply(this, arguments);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    if (pending) release(g);
    return basePlayerDie.apply(this, arguments);
  };

  window.__kidnap = {
    get pending() { return pending ? { id: pending.id, phase: pending.phase, t: pending.t, delay: pending.delay } : null; },
    get active() { return activeRun ? activeRun.id : null; },
    get last() { return activeRun ? { level: activeRun.level, x: activeRun.x, y: activeRun.y, cam: activeRun.cam } : null; },
    note,
    isBusy: () => busy(),
    safe: () => safe(GAME),
    arm: (id) => arm(id, GAME),
    // developer/testing helper: skip the walk-up delay, keep every safeguard
    hurry: () => { if (pending && pending.phase === 'wait') { pending.t = pending.delay; return true; } return false; },
    cancel: () => { if (pending) release(GAME); return !pending; },
    clear: () => { pending = null; activeRun = null; },
    odds: { ufo: 0.01, pirates: 0.10, past: 0.10 }
  };
})();
