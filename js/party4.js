/* Hollow Vigil: FOUR KNIGHTS.

   This file turns the two-player co-op into four independent knights. Every
   knight is a real body with its own pack, equipment, stats, flasks, health,
   death state, controller and menu. Nothing here copies Player 1: each one is
   updated by the same player code as Player 1, with its own input object.

   Layout
     p1  GAME.player   keyboard + pad 1   pack: GAME.run
     p2  GAME.p2       pad 2 or the second key set
     p3  GAME.p3       pad 3
     p4  GAME.p4       pad 4

   A joining pad is the pad of its slot: the first pad is Player 1's, the
   second is Player 2's, and so on. A pad that unplugs stops feeding its knight
   but never gives its knight to another pad.

   Menus: the armaments screen, the pause screen and the summon panel open for
   the knight who pressed the button. The armaments screen reads and writes
   that knight's own pack, so equipping on Player 3 can never change Player 1.

   Damage: every attack passes the knight it hit. The helpers below are the one
   way the rest of the game asks "which knight?", and they know all four. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof updatePlayer !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const MAX = 4;
  const REVIVE_RANGE = 46;
  const REVIVE_TIME = 2.2;
  const LEASH_TIME = 1.8;
  const NAMES_KEY = 'hv-party-names-v1';
  const COLORS = { 1: '#e8bd63', 2: '#a8ecff', 3: '#9fe86a', 4: '#ff9ad5' };
  const SLOT = { 1: 'player', 2: 'p2', 3: 'p3', 4: 'p4' };

  let names = { 2: 'PLAYER 2', 3: 'PLAYER 3', 4: 'PLAYER 4' };
  let menuWho = 0;
  let isTouch = false;
  const prevBtn = { 2: {}, 3: {}, 4: {} };   // pad edges for menus and hotkeys
  const pads = { 2: null, 3: null, 4: null };
  const tout = { 2: 0, 3: 0, 4: 0 };          // join / leave hold timers
  let lastMenuWho = 0;

  try {
    const raw = localStorage.getItem(NAMES_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d) for (const k of ['2', '3', '4']) if (typeof d[k] === 'string' && d[k].trim()) names[k] = d[k].trim().slice(0, 18);
  } catch (e) { /* private mode */ }

  function saveNames() {
    try { localStorage.setItem(NAMES_KEY, JSON.stringify(names)); } catch (e) { /* ignore */ }
  }

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3, color: c || '#a8ecff' };
  }

  // ---------------------------------------------------------------- players
  function slot(who) { return SLOT[who] || null; }

  // Player 1's seat, as the game sees it this frame. js/cooprepair.js lends
  // the seat to another knight for one frame when that knight presses
  // interact; the real Player 1 is kept in game.__p1 for that frame.
  function seat(game, w) {
    return (w === 1 && game.__p1) ? game.__p1 : game[slot(w)];
  }

  function all(g) {
    const game = g || GAME;
    const out = [];
    for (const w of [1, 2, 3, 4]) {
      const p = seat(game, w);
      if (p && out.indexOf(p) < 0) out.push(p);
    }
    return out;
  }

  function alive(g) {
    return all(g).filter(p => p && !p.dead);
  }

  function count(g) { return all(g).length; }

  function playerOf(g, who) {
    const game = g || GAME;
    return seat(game, who) || null;
  }

  function whoOf(g, p) {
    const game = g || GAME;
    for (const w of [1, 2, 3, 4]) if (seat(game, w) === p) return w;
    return 0;
  }

  // Player 1's pack is the run itself. Every other knight carries its own.
  function runOf(g, p) {
    const game = g || GAME;
    if (!p) return game.run;
    if (game.__p1 && p === game.__p1) return game.run;
    if (p === game.player && !game.__act) return game.run;
    return p.run || game.run;
  }

  function statsOf(g, p) {
    const game = g || GAME;
    if (!p) return game.stats;
    if (game.__p1 && p === game.__p1) return game.stats;
    if (p === game.player && !game.__act) return game.stats;
    return p.stats || game.stats;
  }

  function makeRun(g) {
    const kit = starterKit();
    return {
      ng: (g.run && g.run.ng) || 0,       // this knight's own NG+ cycle
      boons: g.run.boons,                 // boss gains belong to the whole party
      inventory: kit.inventory,
      equipped: kit.equipped,
      gold: 0,
      vaultGold: 0,
      flasks: g.run.maxFlasks || 3,
      maxFlasks: g.run.maxFlasks || 3,
      spells: g.run.spells || 1
    };
  }

  function applyStats(g, p) {
    if (!p) return;
    // A legacy co-op Player 2 has its own equipped slots but no pack. Read
    // those slots, never Player 1's pack, or one knight's relic would lift
    // the other knight's health.
    const run = (p.run || p === g.player)
      ? runOf(g, p)
      : { boons: g.run.boons, equipped: p.equipped || {} };
    const st = computeStats({ equipped: run.equipped || {}, boons: run.boons || { dmg: 0 } });
    st.dmg += (run.boons && run.boons.dmg) || 0;
    p.stats = st;
    p.maxHp = maxHpFor(run, st);
    p.maxMp = 70 + ((run.boons && run.boons.mana) || 0) + st.mana;
    p.hp = Math.min(p.hp, p.maxHp);
    p.mp = Math.min(p.mp, p.maxMp);
  }

  // one place that recalculates every knight, used after any equip or boon
  const baseRefreshStats = refreshStats;
  refreshStats = function () {
    baseRefreshStats();
    const g = GAME;
    if (!g || !g.run) return;
    if (g.player) g.player.stats = g.stats;
    for (const w of [2, 3, 4]) {
      const p = g[slot(w)];
      if (p) applyStats(g, p);
    }
  };

  // ---------------------------------------------------------------- pads
  function rawPads() {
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

  function button(gp, i) {
    if (!gp || !gp.buttons) return false;
    const b = gp.buttons[i];
    return !!(b && (b.pressed || b.value > 0.5));
  }

  function readPad(gp) {
    if (!gp) return null;
    const map = (window.__pad && window.__pad.map) || { jump: 0, roll: 1, light: 2, heavy: 7, cast: 3, flask: 6, interact: 4, ability: 10, build: 8, pause: 9 };
    const ax = (gp.axes && gp.axes[0]) || 0;
    const s = {
      gp: gp,
      left: button(gp, 14) || ax < -0.28,
      right: button(gp, 15) || ax > 0.28,
      up: button(gp, 12), down: button(gp, 13),
      jumpHeld: button(gp, map.jump),
      jump: button(gp, map.jump),
      light: button(gp, map.light), heavy: button(gp, map.heavy),
      roll: button(gp, map.roll), cast: button(gp, map.cast),
      flask: button(gp, map.flask), interact: button(gp, map.interact),
      ability: button(gp, map.ability),
      build: button(gp, map.build), pause: button(gp, map.pause),
      map: map
    };
    return s;
  }

  // read pads 2 and 3 for Players 3 and 4. Player 2's pad is read by
  // js/gamepad.js already (js/gamepad.js pollB), so there is one reader each.
  function pollPads() {
    const list = rawPads();
    pads[2] = __pad2Connected() ? pad2State() : null;
    pads[3] = list.length > 2 ? readPad(list[2]) : null;
    pads[4] = list.length > 3 ? readPad(list[3]) : null;
    // a missing pad is a suspended knight, never another player's knight
    for (const w of [3, 4]) {
      const s = pads[w];
      const was = !!seen[w];
      const now = !!s;
      if (was !== now) {
        seen[w] = now;
        const p = playerOf(GAME, w);
        if (p) banner(now ? names[w] + ' PAD READY' : names[w] + ' PAD LOST',
          now ? 'THE SAME KNIGHT ANSWERS AGAIN' : 'THAT KNIGHT WAITS HERE', now ? '#7fd2a0' : '#c86a5a');
      }
    }
  }
  const seen = { 2: false, 3: false, 4: false };

  function __pad2Connected() {
    return !!(window.__pad2 && window.__pad2.connected);
  }
  function pad2State() {
    const s = window.__pad2 && window.__pad2.state;
    if (!s) return null;
    return {
      left: !!s.left, right: !!s.right, up: !!s.up, down: !!s.down,
      jumpHeld: !!s.jumpHeld, jump: !!s.jump, light: !!s.light, heavy: !!s.heavy,
      roll: !!s.roll, cast: !!s.cast, flask: !!s.flask, interact: !!s.interact,
      ability: !!s.ability,
      build: !!s.build, pause: !!s.pause, map: (window.__pad && window.__pad.map) || null
    };
  }

  // a pad button that was pressed this frame, from the raw pad
  function edgeFor(who, key) {
    const s = pads[who];
    if (!s || !s.gp) return false;
    const map = s.map || {};
    const idx = { jump: map.jump, roll: map.roll, light: map.light, heavy: map.heavy, cast: map.cast, flask: map.flask, interact: map.interact, ability: map.ability, build: map.build, pause: map.pause, up: 12, down: 13, left: 14, right: 15 }[key];
    if (typeof idx !== 'number') return false;
    const now = button(s.gp, idx);
    const was = !!prevBtn[who][key];
    prevBtn[who][key] = now;
    return now && !was;
  }

  // edges for Player 2's pad, read from the raw button state in gamepad.js
  function edgeP2(key) {
    const s = pads[2];
    if (!s || !window.__pad2 || !window.__pad2.btn) return false;
    const map = s.map || {};
    const idx = { jump: map.jump, roll: map.roll, ability: map.ability, build: map.build, pause: map.pause, up: 12, down: 13, left: 14, right: 15 }[key];
    if (typeof idx !== 'number') return false;
    const now = window.__pad2.btn(idx);
    const was = !!prevBtn[2][key];
    prevBtn[2][key] = now;
    return now && !was;
  }

  function edgeKeys2(key) {
    const k = window.__keys && window.__keys.p2;
    if (!k || typeof k[key] !== 'function') return false;
    return !!k[key]();
  }

  function edge(who, key) {
    if (who === 2) return edgeP2(key) || (pads[2] ? false : edgeKeys2(key));
    return edgeFor(who, key);
  }

  // a raw button on a knight's own pad (RB calls the summon)
  function edgeRaw(who, idx) {
    const s = pads[who];
    if (!s || !s.gp) return false;
    const key = 'raw' + idx;
    const now = button(s.gp, idx);
    const was = !!prevBtn[who][key];
    prevBtn[who][key] = now;
    return now && !was;
  }

  // ---------------------------------------------------------------- input
  function padInput(who) {
    return {
      left: () => { const s = pads[who]; return !!(s && s.left); },
      right: () => { const s = pads[who]; return !!(s && s.right); },
      jumpHeld: () => { const s = pads[who]; return !!(s && s.jumpHeld); },
      jump: () => edgeFor(who, 'jump'),
      light: () => edgeFor(who, 'light'),
      fireHeld: () => { const s = pads[who]; return !!(s && (s.light || s.cast)); },
      heavy: () => edgeFor(who, 'heavy'),
      roll: () => edgeFor(who, 'roll'),
      cast: () => edgeFor(who, 'cast'),
      ability: () => edgeFor(who, 'ability'),
      flask: () => edgeFor(who, 'flask'),
      interact: () => edgeFor(who, 'interact'),
      s1: () => false, s2: () => false, s3: () => false
    };
  }

  function p2Input() {
    const keySet = window.__keys && window.__keys.p2;
    const onPad = !!pads[2] && !!window.__pad2 && window.__pad2.connected;
    const k = (n) => onPad ? false : !!(keySet && typeof keySet[n] === 'function' && keySet[n]());
    return {
      left: () => onPad ? !!pads[2].left : k('left'),
      right: () => onPad ? !!pads[2].right : k('right'),
      jumpHeld: () => onPad ? !!pads[2].jumpHeld : k('jumpHeld'),
      jump: () => onPad ? edgeP2('jump') : k('jump'),
      light: () => onPad ? edgeP2('light') : k('light'),
      fireHeld: () => onPad
        ? !!(pads[2] && (pads[2].light || pads[2].cast))
        : !!(keySet && ((keySet.lightHeld && keySet.lightHeld()) || (keySet.castHeld && keySet.castHeld()))),
      heavy: () => onPad ? edgeP2('heavy') : k('heavy'),
      roll: () => onPad ? edgeP2('roll') : k('roll'),
      cast: () => onPad ? edgeP2('cast') : k('cast'),
      ability: () => onPad ? edgeP2('ability') : k('ability'),
      flask: () => onPad ? edgeP2('flask') : k('flask'),
      interact: () => onPad ? edgeP2('interact') : k('interact'),
      s1: () => false, s2: () => false, s3: () => false
    };
  }

  function inputFor(who) {
    if (who === 2) return p2Input();
    return padInput(who);
  }

  // ---------------------------------------------------------------- join / leave
  function makeKnight(g, who) {
    const p = createPlayer(g);
    p.who = who;
    p.name = names[who] || ('PLAYER ' + who);
    p.run = makeRun(g);
    p.stats = null;
    applyStats(g, p);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.maxStam = 100;
    p.dead = false;
    p.input = inputFor(who);
    return p;
  }

  function add(g, who) {
    const game = g || GAME;
    if (!game || !game.level || !game.run) return false;
    if (who < 2 || who > MAX) return false;
    if (game[slot(who)]) return false;
    const p = makeKnight(game, who);
    const anchor = game.player || null;
    p.x = clamp((anchor ? anchor.x : game.level.spawn.x) + 22 * (who - 1), 4, Math.max(4, game.level.width - 30));
    p.y = anchor ? anchor.y : game.level.spawn.y;
    p.safeX = p.x;
    p.safeY = p.y;
    p.iframes = 1.2;
    game[slot(who)] = p;
    // the difficulty of a party is set once for the party, never once per knight
    scaleForParty(game, who);
    banner(p.name + ' JOINS', (typeof TOUCH_UI !== 'undefined' && TOUCH_UI && who === 2)
      ? 'BLUE P2 BUTTONS: MOVE \u00b7 JUMP \u00b7 ATTACK \u00b7 THEIR OWN PACK'
      : 'THEIR OWN PACK  \u00b7  THEIR OWN HEALTH  \u00b7  THEIR OWN MENU', COLORS[who]);
    say('level');
    applyStats(game, p);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    return true;
  }

  function drop(who, quiet) {
    const g = GAME;
    if (!g || who < 2 || who > MAX) return false;
    const p = g[slot(who)];
    if (!p) return false;
    g[slot(who)] = null;
    if (menuWho === who) closeMenu(g);
    if (!quiet) banner((p.name || 'PLAYER ' + who) + ' STEPS AWAY', 'THEIR KNIGHT WAITS FOR THEM', '#9aa3b2');
    scaleForParty(g, 1);
    return true;
  }

  function addPlayer(who) {
    const ok = add(GAME, who);
    if (ok) names[who] = GAME[slot(who)].name;
    return ok;
  }

  function playerCount(g) {
    const n = alive(g).length;
    return Math.max(1, n);
  }

  // Character health for a party: one factor, applied as a ratio, so joining
  // four knights can never multiply the boss by four.
  function partyFactor(n) {
    const k = Math.max(1, n | 0);
    if (k <= 1) return 1;
    return 1.5 + 0.3 * (k - 2);
  }

  function scaleForParty(g, who) {
    if (!g) return;
    const n = Math.max(2, count(g));
    const prev = g.partyPrevN || 1;
    g.partyPrevN = n;
    if (prev >= n) return;
    const ratio = partyFactor(n) / partyFactor(Math.max(1, prev));
    if (Math.abs(ratio - 1) < 0.01) return;
    for (const e of (g.enemies || [])) {
      if (e.dead || e.partyScaled) continue;
      e.hp = Math.max(1, Math.round(e.hp * ratio));
      e.maxHp = Math.max(1, Math.round(e.maxHp * ratio));
    }
  }

  // ---------------------------------------------------------------- death
  function reviveKnight(p) {
    if (!p || !p.dead) return false;
    p.dead = false;
    // only this knight's summons come back
    if (window.__companion && window.__companion.reviveKnight) {
      window.__companion.reviveKnight(GAME, p);
    }
    p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
    p.mp = Math.max(p.mp, Math.round(p.maxMp * 0.5));
    p.stam = p.maxStam;
    p.iframes = 1.6;
    p.flash = 0;
    p.state = 'idle';
    p.t = 0;
    p.ward = 0;
    p.revT = 0;
    try {
      floatText(GAME, p.x + p.w / 2, p.y - 10, 'RISE', '#a8ecff', 9);
      spark(GAME, p.x + p.w / 2, p.y + p.h / 2, 16, '#a8ecff', 140, 0.6);
    } catch (e) { /* optional */ }
    banner('A FRIEND RISES', 'FIGHT ON TOGETHER', '#a8ecff');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- menu
  function menuPlayer(g) {
    const game = g || GAME;
    if (menuWho >= 2) return game[slot(menuWho)] || game.player;
    return game.player;
  }

  // the game object the armaments screen must read: it always reads the run of
  // the knight whose menu is open
  function withMenu(g, fn) {
    const game = g || GAME;
    const p = menuPlayer(game);
    if (!p || menuWho < 2) return fn();
    const oldRun = game.run, oldPlayer = game.player, oldStats = game.stats;
    game.run = runOf(game, p);
    game.player = p;
    game.stats = statsOf(game, p);
    try { return fn(); } finally { game.run = oldRun; game.player = oldPlayer; game.stats = oldStats; }
  }

  function openMenu(g, who, mode) {
    const game = g || GAME;
    if (!game || !game.player) return false;
    const p = game[slot(who)];
    if (!p || p.dead) return false;
    if (game.mode !== 'play' && game.mode !== 'build' && game.mode !== 'paused') return false;
    menuWho = who;
    game.menuWho = who;
    game.menuSel = 0;
    game.mode = mode;
    game.banner = null;
    say(mode === 'build' ? 'build' : 'swing');
    return true;
  }

  function closeMenu(g) {
    const game = g || GAME;
    if (game && (game.mode === 'build' || game.mode === 'paused' || game.mode === 'summon')) game.mode = 'play';
    menuWho = 0;
    if (game) game.menuWho = 0;
    say('miss');
    return true;
  }

  // pad edges for the knight whose menu is open, laid on the menu's key edges
  function feedMenuInput(g) {
    if (!g || menuWho < 2) return;
    const pauseEdge = edge(menuWho, 'pause');
    const buildEdge = edge(menuWho, 'build');
    const aEdge = edge(menuWho, 'jump');
    const bEdge = edge(menuWho, 'roll');
    if (g.mode === 'paused') {
      // B is held to step away, so only the pause button closes this screen
      if (pauseEdge) { closeMenu(g); endFrameInput(); return; }
    }
    if (g.mode === 'build') {
      if (buildEdge || bEdge || pauseEdge) { closeMenu(g); endFrameInput(); return; }
      if (edge(menuWho, 'up')) { g.menuSel = Math.max(0, (g.menuSel | 0) - 1); just.ArrowUp = true; }
      if (edge(menuWho, 'down')) { g.menuSel = Math.min(9, (g.menuSel | 0) + 1); just.ArrowDown = true; }
      if (edge(menuWho, 'left')) just.ArrowLeft = true;
      if (edge(menuWho, 'right')) just.ArrowRight = true;
      if (aEdge) just['Digit' + ((g.menuSel | 0) + 1)] = true;
    }
  }

  // ---------------------------------------------------------------- hotkeys
  // A knight can change weapon in the middle of a fight with the D-pad.
  function cycleWeapon(g, p) {
    const run = runOf(g, p);
    if (!run || !run.inventory) return false;
    const list = run.inventory.filter(it => it && it.kind === 'weapon');
    if (!list.length) return false;
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (run.equipped && run.equipped.weapon === list[i]) idx = i;
    const next = list[(idx + 1 + list.length) % list.length];
    if (typeof equipItem === 'function') equipItem(g, next, p);
    return true;
  }

  // ---------------------------------------------------------------- camera
  function cameraX(g) {
    const live = alive(g);
    if (!live.length) return clamp(g.player ? g.player.x - W * 0.45 : 0, 0, Math.max(0, g.level.width - W));
    let min = Infinity, max = -Infinity;
    for (const p of live) {
      const cx = p.x + p.w / 2;
      if (cx < min) min = cx;
      if (cx > max) max = cx;
    }
    const span = max - min;
    let target;
    if (span <= W - 120) target = (min + max) / 2 - W / 2;
    else target = (min + max) / 2 - W * 0.5;
    return clamp(target, 0, Math.max(0, g.level.width - W));
  }

  function leash(g, dt) {
    const live = alive(g);
    if (live.length < 2 || !g.level) return;
    for (const p of all(g)) {
      if (!p || p.dead) continue;
      const sx = p.x + p.w / 2 - g.cam.x;
      const off = sx < -40 || sx > W + 40;
      p.farT = off ? (p.farT || 0) + dt : 0;
      if (p.farT > LEASH_TIME) {
        // bring the straggler back to the party, never the party to the straggler
        const centre = clamp(g.cam.x + W / 2, 60, g.level.width - 60);
        p.x = centre;
        p.y = Math.min(p.y, g.level.groundY - p.h - 2);
        p.vx = 0;
        p.vy = 0;
        p.iframes = Math.max(p.iframes, 1);
        p.farT = 0;
        try { spark(g, p.x + p.w / 2, p.y + p.h / 2, 12, '#a8ecff', 120, 0.5); } catch (e) { /* optional */ }
      }
    }
  }

  // ---------------------------------------------------------------- saves
  // The party travels inside Player 1's run: one getter builds the list when
  // the save code asks for it, so a save always holds the live packs.
  let runRef = null;

  function packKnight(p) {
    const run = p && p.run;
    // Player 2 in the older co-op has no pack of its own, only a copy of the
    // gear. Never let that stop a save: the other knights still travel.
    if (!run) return null;
    const copy = JSON.parse(JSON.stringify(run));
    delete copy.boons;                   // the party's boons already live in run
    delete copy.party4;
    return {
      who: p.who, name: p.name,
      x: Math.round(p.x), y: Math.round(p.y),
      hp: Math.round(p.hp), mp: Math.round(p.mp),
      run: copy,
      eq: {
        weapon: run.equipped && run.equipped.weapon ? run.equipped.weapon.uid : null,
        armor: run.equipped && run.equipped.armor ? run.equipped.armor.uid : null,
        relic: run.equipped && run.equipped.relic ? run.equipped.relic.uid : null,
        relics: (typeof relicList === 'function' ? relicList(run) : []).map(it => it && it.uid).filter(n => typeof n === 'number')
      }
    };
  }

  function partyData(g) {
    if (!g || !g.run || !g.level) return null;
    const list = [];
    for (const w of [2, 3, 4]) {
      const p = g[slot(w)];
      if (p) { const rec = packKnight(p); if (rec) list.push(rec); }
    }
    return list.length ? { v: 1, list } : null;
  }

  function installPartyGetter(g) {
    if (!g || !g.run) return;
    try {
      Object.defineProperty(g.run, 'party4', {
        configurable: true, enumerable: true,
        get: function () { return partyData(g); }
      });
    } catch (e) { /* an older browser: the party simply is not saved */ }
  }

  function findUid(inv, uid) {
    if (uid === null || uid === undefined) return null;
    for (const it of inv) if (it && it.uid === uid) return it;
    return null;
  }

  function adoptSavedParty(g) {
    const saved = g.run && g.run.party4;
    for (const w of [2, 3, 4]) g[slot(w)] = null;
    if (!saved || !Array.isArray(saved.list)) return;
    for (const rec of saved.list) {
      const w = rec && (rec.who | 0);
      if (w < 2 || w > 4 || g[slot(w)]) continue;
      const p = makeKnight(g, w);
      p.name = rec.name || p.name;
      if (rec.run && Array.isArray(rec.run.inventory)) {
        p.run = rec.run;
        p.run.boons = g.run.boons;
      }
      if (!p.run.equipped) p.run.equipped = { weapon: null, armor: null, relic: null, relics: [] };
      const eq = rec.eq || {};
      const relics = [];
      if (Array.isArray(eq.relics)) {
        for (const uid of eq.relics) { const it = findUid(p.run.inventory, uid); if (it) relics.push(it); }
      }
      if (!relics.length) { const it = findUid(p.run.inventory, eq.relic); if (it) relics.push(it); }
      for (const kind of ['weapon', 'armor']) {
        const it = findUid(p.run.inventory, eq[kind]);
        if (it) p.run.equipped[kind] = it;
      }
      if (typeof setEquippedRelics === 'function') setEquippedRelics(p.run, relics);
      else p.run.equipped.relic = relics[0] || null;
      g[slot(w)] = p;
      applyStats(g, p);
      p.x = clamp(rec.x || g.level.spawn.x, 4, Math.max(4, g.level.width - 30));
      p.y = rec.y || g.level.spawn.y;
      p.safeX = p.x;
      p.safeY = p.y;
      p.hp = clamp(rec.hp || p.maxHp, 1, p.maxHp);
      p.mp = clamp(rec.mp || 0, 0, p.maxMp);
      p.stam = p.maxStam;
      p.dead = false;
      p.iframes = 1.2;
      p.input = inputFor(w);
    }
    g.partyPrevN = Math.max(1, count(g));
    // new drops must not reuse an id that a saved pack already holds
    let top = 0;
    for (const p of all(g)) for (const it of ((p.run && p.run.inventory) || [])) if (it && typeof it.uid === 'number' && it.uid > top) top = it.uid;
    try { if (typeof ITEM_UID === 'number' && ITEM_UID <= top) ITEM_UID = top + 1; } catch (e) { /* read only */ }
  }

  // ---------------------------------------------------------------- the frame
  function partyUpdatePlay(g, dt) {
    // every living knight is in an armaments menu: the world waits for them
    if (g.__hold) return;
    const lvIndex = g.levelIndex;
    const players = all(g);
    for (const p of players) if (!p.dead && !p.menu) updatePlayer(g, dt, p);
    for (const e of g.enemies) updateEnemy(g, e, dt);
    if (g.enemies.some(e => e.dead)) g.enemies = g.enemies.filter(e => !e.dead);
    if (g.boss) updateBoss(g, g.boss, dt);
    for (const pr of g.projectiles) updateProjectile(g, pr, dt);
    if (g.projectiles.some(pr => pr.dead)) g.projectiles = g.projectiles.filter(pr => !pr.dead);
    updateParticles(g, dt);

    // lost gear: a knight can reclaim only their own corpse. A corpse from
    // before the owner field belongs to Player 1, so old saves keep working.
    for (let i = g.corpses.length - 1; i >= 0; i--) {
      const c = g.corpses[i];
      if (c.level !== g.levelIndex) continue;
      const owner = c.owner || 1;
      for (const p of players) {
        if (p.dead || p.menu) continue;
        if (owner !== whoOf(g, p)) continue;
        if (Math.abs(c.x - p.x) < 26 && Math.abs(c.y - p.y) < 42) { reclaimCorpse(g, i, owner); break; }
      }
    }

    // every knight acts on the world: chests, embers and the gate
    for (const p of players) {
      if (g.levelIndex !== lvIndex) return;
      if (p.menu) continue;
      if (g.__p1 && p === g.__p1) continue;   // acting-knight frame: Player 1's own press is not the press
      tryInteract(g, p);
    }
    if (g.levelIndex !== lvIndex) return;
    if (just.KeyG) buyFlask(g);

    // a gate opens for the whole living party
    // (tryInteract -> partyAtGate already asks every knight)

    partyBossTrigger(g);

    // revive: any living knight can stand beside a fallen one. A friend far
    // away must not cancel the friend who is holding on.
    for (const q of players) {
      if (!q || !q.dead) continue;
      let near = false;
      for (const p of players) {
        if (!p || p === q || p.dead) continue;
        if (Math.abs(q.x - p.x) < REVIVE_RANGE && Math.abs(q.y - p.y) < 70) { near = true; break; }
      }
      q.revT = near ? (q.revT || 0) + dt : 0;
      if (q.revT >= REVIVE_TIME) reviveKnight(q);
    }

    // death is only the end when nobody is left standing
    const standing = alive(g);
    if (!standing.length) { playerDie(g); return; }

    // a knight who falls out of the world comes back beside the party
    for (const p of players) {
      if (!p || p.dead) continue;
      if (p.y > H + 180 || p.x < -60 || p.x > g.level.width + 60) {
        const anchor = g.player && !g.player.dead ? g.player : (standing[0] || g.player);
        p.x = clamp(anchor.x + 20, 4, Math.max(4, g.level.width - 30));
        p.y = anchor.y;
        p.vx = 0;
        p.vy = 0;
        p.iframes = 1.2;
      }
    }

    const target = cameraX(g);
    g.cam.x = lerp(g.cam.x, target, 1 - Math.pow(0.0016, dt));
    leash(g, dt);
  }

  const baseUpdatePlay = updatePlay;
  updatePlay = function (g, dt) { partyUpdatePlay(g, dt); };

  function partyBossTrigger(g) {
    if (g.boss || g.bossDefeated) return;
    let lead = g.player ? g.player.x : 0;
    for (const p of alive(g)) if (p.x > lead) lead = p.x;
    if (lead > g.level.arenaStart + 70) {
      g.boss = createBoss(g.level.boss, g.levelIndex);
      g.bossIntro = 1.8;
      g.fogActive = true;
      g.shake = 8;
      say('boss');
    }
  }

  // bosses look for the nearest knight of the whole party
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (!b) return baseUpdateBoss(g, b, dt);
    const pick = (typeof nearestPlayer === 'function') ? nearestPlayer(g, b.x) : null;
    if (!pick || pick === g.player) return baseUpdateBoss(g, b, dt);
    const real = g.player, realSt = g.stats;
    g.player = pick;
    g.stats = statsOf(g, pick);
    try { return baseUpdateBoss(g, b, dt); } finally { g.player = real; g.stats = realSt; }
  };

  // a new enemy is not scaled here: the party factor is set once, by
  // scaleForParty, so four knights can never mean four multiplications.
  // Bosses are sized by js/bossscale.js, which also handles a live join.
  function respawnParty(g) {
    for (const w of [2, 3, 4]) {
      const p = g[slot(w)];
      if (!p) continue;
      p.x = clamp(g.player.x + 22 * (w - 1), 4, Math.max(4, g.level.width - 30));
      p.y = g.player.y;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      p.t = 0;
      p.dead = false;
      p.iframes = 1.2;
      p.revT = 0;
      p.safeX = p.x;
      p.safeY = p.y;
      applyStats(g, p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.stam = p.maxStam;
    }
    // the level was built for the party that is standing in it
    g.partyPrevN = Math.max(1, count(g));
  }

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    baseLoadLevel(i, fresh);
    if (!GAME || !GAME.player) return;
    const g = GAME;
    const newRun = !!g.run && g.run !== runRef;
    if (g.run) refreshStats();
    respawnParty(g);
    if (newRun) {
      // a loaded run (or a brand new one) brings its own party, never the
      // knights who were standing in the previous run
      adoptSavedParty(g);
      runRef = g.run;
      installPartyGetter(g);
    }
  };

  // ---------------------------------------------------------------- scaling
  // New enemies and bosses are created after a knight joins too. js/coop.js
  // already lifts them for two players; this lifts the same body to the whole
  // party factor once, by ratio, never by another multiplication.
  const baseCreateEnemy4 = createEnemy;
  createEnemy = function (type, x, y, level) {
    const e = baseCreateEnemy4(type, x, y, level);
    const g = GAME;
    if (!e || !g) return e;
    const n = Math.max(1, count(g));
    if (n < 2) return e;
    const want = partyFactor(n);
    const have = e.coopScaled ? 1.5 : 1;
    if (Math.abs(want - have) > 0.01) {
      e.hp = Math.max(1, Math.round(e.hp * want / have));
      e.maxHp = Math.max(1, Math.round(e.maxHp * want / have));
    }
    return e;
  };

  // ---------------------------------------------------------------- polls
  function framePads() {
    pollPads();
    const g = GAME;
    if (!g || !g.level) return;
    // a network guest only sends input: no local knight joins this screen
    if (window.__coop && window.__coop.role === 'guest') return;
    isTouch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);

    // a hosted knight belongs to the guest's machine, so only a local knight
    // uses this machine's pads for menus. The co-op layer owns armaments when
    // it is loaded; the pause screen and the join stay here.
    const net = !!(window.__coop && (window.__coop.role === 'host' || window.__coop.role === 'guest'));
    const cm = window.__coopMenus;
    const coMenu = !!(cm && cm.active && cm.active(g));

    // join: a pad with no knight joins that slot with A
    for (const w of [3, 4]) {
      if (!pads[w]) continue;
      if (!g[slot(w)]) {
        if (edgeFor(w, 'jump') || edgeFor(w, 'pause')) add(g, w);
        continue;
      }
      if (g.mode === 'play') {
        if (edgeFor(w, 'build')) { if (!coMenu) openMenu(g, w, 'build'); }
        else if (edgeFor(w, 'pause')) openMenu(g, w, 'paused');
        else if (!(g[slot(w)] && g[slot(w)].menu) && (edgeFor(w, 'left') || edgeFor(w, 'right'))) cycleWeapon(g, g[slot(w)]);
      }
    }

    // Player 2's pad: join, menus and a quick weapon change
    if (pads[2] && !g.p2 && !net && g.mode === 'play' && edgeP2('jump')) add(g, 2);
    if (pads[2] && g.p2 && g.mode === 'play') {
      if (!net && edgeP2('build')) { if (!coMenu) openMenu(g, 2, 'build'); }
      else if (!net && edgeP2('pause')) openMenu(g, 2, 'paused');
      else if (!(g.p2 && g.p2.menu) && (edgeP2('left') || edgeP2('right'))) cycleWeapon(g, g.p2);
    }

    // summons for Players 3 and 4: D-pad up opens their panel
    if (window.__summon) {
      if (g.mode === 'play') {
        for (const w of [3, 4]) if (edgeFor(w, 'up')) window.__summon.openFor(w);
      } else if (g.mode === 'summon') {
        const who = window.__summon.who;
        if (who >= 3) {
          if (edgeFor(who, 'up')) window.__summon.padUp(who);
          if (edgeFor(who, 'down')) window.__summon.padDown(who);
          if (edgeFor(who, 'jump')) window.__summon.confirm(who);
          if (edgeFor(who, 'roll')) window.__summon.closePanel();
          if (edgeRaw(who, 5)) window.__summon.padSummon(who);
        }
      }
    }

    if (g.mode === 'paused' || g.mode === 'build') feedMenuInput(g);
    lastMenuWho = menuWho;
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    framePads();
    if (!g) { baseUpdate(dt); return; }
    if ((g.mode === 'paused' || g.mode === 'build') && menuWho < 2 && g.menuWho) g.menuWho = 0;

    // P1's own keys still open and close P1's menus
    if (g.mode === 'play' && K.pause()) { menuWho = 1; g.menuWho = 1; }
    if ((g.mode === 'paused' || g.mode === 'build') && menuWho === 1 && (K.pause() || K.build())) { g.menuWho = 0; menuWho = 0; }

    // leave: hold B on the pause screen
    if (g.mode === 'paused' && menuWho >= 2) {
      const held = pads[menuWho] && (menuWho === 2 ? (window.__pad2 && window.__pad2.btn && window.__pad2.btn((window.__pad && __pad.map.roll) || 1)) : pads[menuWho].roll);
      tout[menuWho] = held ? (tout[menuWho] || 0) + dt : 0;
      if (tout[menuWho] > 1.2) { tout[menuWho] = 0; drop(menuWho); }
    }

    // jumps between levels: keep the party with the leader
    if (g.levelIndex !== lastLevel) lastLevel = g.levelIndex;

    baseUpdate(dt);
  };
  let lastLevel = -1;

  // ---------------------------------------------------------------- the art
  function tag(g, p, label, color) {
    if (!p) return;
    const sx = p.x + p.w / 2 - g.cam.x;
    if (sx < -60 || sx > W + 60) return;
    const t = String(label || '').toUpperCase().slice(0, 18);
    const w = textWidth(t, 7) + 8;
    const y = p.dead ? p.y + p.h + 10 : p.y - 24;
    rect(sx - w / 2, y - 2, w, 13, 'rgba(6,8,12,0.78)');
    rect(sx - w / 2, y - 2, w, 1, color);
    text(t, sx, y, 7, color, 'center');
    const frac = p.dead ? 0 : clamp(p.hp / p.maxHp, 0, 1);
    rect(sx - w / 2 + 2, y + 9, w - 4, 2, 'rgba(0,0,0,0.7)');
    if (!p.dead) rect(sx - w / 2 + 2, y + 9, (w - 4) * frac, 2, '#7fd2a0');
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!g || !g.level) return;
    if (g.mode !== 'play' && g.mode !== 'paused') return;
    for (const w of [2, 3, 4]) {
      const p = g[slot(w)];
      if (!p || p.dead) continue;
      const accent = g.level.def.accent;
      g.level.def.accent = COLORS[w];
      ctx.save();
      ctx.translate(Math.round(-g.cam.x), 0);
      drawPlayer(g, p);
      ctx.restore();
      g.level.def.accent = accent;
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level) return;
    if (g.mode === 'play') {
      for (const w of [2, 3, 4]) {
        const p = g[slot(w)];
        if (p) tag(g, p, p.name || names[w], COLORS[w]);
      }
      drawJoinHints(g);
    }
    if (g.mode === 'build' && menuWho >= 2) {
      const y = 78 + (g.menuSel | 0) * 20;
      rect(312, y - 4, 288, 19, 'rgba(232,189,99,0.16)');
      rect(312, y - 4, 2, 19, COLORS[menuWho] || '#e8bd63');
      text('PLAYER ' + menuWho + '  ·  D-PAD PICK  ·  A EQUIP  ·  B CLOSE', W - 10, 340, 6, COLORS[menuWho] || '#e8bd63', 'right');
    }
    if (g.mode === 'paused' && menuWho >= 2) {
      text('PLAYER ' + menuWho + "'S MENU", W / 2, 300, 8, COLORS[menuWho] || '#e8bd63', 'center');
      text('HOLD B TO STEP AWAY', W / 2, 312, 6, '#8b93a6', 'center');
    }
  };

  function drawJoinHints(g) {
    if (window.__coop && window.__coop.role === 'guest') return;
    let row = 0;
    for (const w of [3, 4]) {
      if (!pads[w] || g[slot(w)]) continue;
      const s = 'PAD ' + w + ': A TO JOIN';
      rect(8, H - 66 - row * 14, textWidth(s, 6) + 14, 13, 'rgba(6,8,12,0.7)');
      text(s, 14, H - 64 - row * 14, 6, COLORS[w]);
      row++;
    }
  }

  // extra health plates, under Player 2's plate in the co-op HUD
  const baseDrawHUD = drawHUD;
  drawHUD = function (g) {
    baseDrawHUD(g);
    if (!g || g.mode !== 'play' || !g.level) return;
    const extras = [];
    for (const w of [2, 3, 4]) if (g[slot(w)]) extras.push(w);
    if (!extras.length) return;
    const bossOn = !!(g.boss && !g.boss.dead && g.boss.state !== 'intro');
    // on a touch screen the HUD row shifts Player 1's vitals down (touchhud.js)
    let y = (TOUCH_UI ? 34 + (window.__hudShift ? window.__hudShift.extra : 0) + 76 : 76) + (bossOn ? 54 : 0);
    for (const w of extras) {
      const p = g[slot(w)];
      rect(8, y, 210, 28, 'rgba(8,10,14,0.76)');
      rect(8, y, 210, 1, COLORS[w]);
      text(p.name || names[w], 14, y + 4, 6, COLORS[w]);
      if (p.dead) {
        text('DOWN  ·  STAND CLOSE TO REVIVE', 14, y + 14, 6, '#ff9a6a');
        if (p.revT > 0) {
          rect(14, y + 22, 190, 2, 'rgba(0,0,0,0.6)');
          rect(14, y + 22, 190 * clamp(p.revT / REVIVE_TIME, 0, 1), 2, '#7fd2a0');
        }
      } else {
        bar(14, y + 14, 120, 8, p.hp, p.maxHp, '#3f7fc2', '#0f1a2a');
        text(Math.ceil(p.hp) + ' / ' + p.maxHp, 138, y + 14, 6, '#c3cad8');
        const gear = runOf(g, p).equipped && runOf(g, p).equipped.weapon ? runOf(g, p).equipped.weapon.name.toUpperCase() : 'UNARMED';
        text(gear.slice(0, 14), 212, y + 4, 5, '#8b93a6', 'right');
      }
      y += 32;
    }
  };

  // ---------------------------------------------------------------- the hook
  // the co-op panel's PLAY HERE button now starts a knight for each pad
  function hookCoopButton() {
    try {
      const btn = document.getElementById('coop-local');
      if (!btn || !btn.parentNode) return false;
      const copy = btn.cloneNode(true);       // drops the old click handlers only
      btn.parentNode.replaceChild(copy, btn);
      copy.addEventListener('click', function () {
        const panel = document.getElementById('coop-panel');
        if (panel) panel.classList.remove('show');
        if (!GAME.run || GAME.mode === 'title') startNewGame();
        GAME.mode = 'play';
        add(GAME, 2);
        const padsOn = Object.keys(pads).filter(w => pads[w]);
        if (padsOn.length) banner('MORE PADS JOIN AS THEY PRESS A', 'ONE KNIGHT FOR EACH CONTROLLER', '#a8ecff');
        return false;
      });
      return true;
    } catch (e) { return false; }
  }
  hookCoopButton();

  window.__party = {
    MAX,
    all: g => all(g),
    alive: g => alive(g),
    count: g => count(g),
    whoOf: (g, p) => whoOf(g, p),
    playerOf: (g, w) => playerOf(g, w),
    runOf: (g, p) => runOf(g, p),
    statsOf: (g, p) => statsOf(g, p),
    add: w => addPlayer(w),
    drop: w => drop(w),
    revive: p => reviveKnight(p),
    cameraX: g => cameraX(g),
    colors: () => Object.assign({}, COLORS),
    names: () => Object.assign({}, names),
    setName: (w, v) => { if (w < 2 || w > 4) return false; names[w] = String(v || '').trim().slice(0, 18) || ('PLAYER ' + w); saveNames(); const p = playerOf(GAME, w); if (p) p.name = names[w]; return true; },
    get menuWho() { return menuWho; },
    setMenuWho: (w) => { menuWho = (w >= 2 && w <= 4) ? w : 0; if (GAME) GAME.menuWho = menuWho; return menuWho; },
    openMenu: (w, mode) => openMenu(GAME, w, mode),
    closeMenu: () => closeMenu(GAME),
    menuPlayer: () => menuPlayer(GAME),
    withMenu: (g, fn) => withMenu(g, fn),
    cycleWeapon: (g, p) => cycleWeapon(g || GAME, p),
    partyFactor,
    refresh: () => refreshStats(),
    pads: () => Object.assign({}, pads),
    connected: w => !!(pads[w] && pads[w].gp) || (w === 2 && __pad2Connected())
  };
})();
