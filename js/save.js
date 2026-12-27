/* Hollow Vigil: save and load, with five save slots.
   Every slot keeps a whole character: the run (level, position, inventory,
   gold, corpses, deaths) and the profile keys this browser already holds
   (helmets and bosses, the journal, the Game Boy collection, the event flags,
   the run counter). The page's live stores always hold the active slot's
   profile. Switching a slot writes that profile back and then reloads the
   page, so every module reads its own store again. Autosaves only ever write
   the active slot.

   The old single save (hv-save-v1) is migrated into slot 1 on the first run.
   It is left in place as a safety copy and is never read again. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function' || typeof render !== 'function') return;

  const LEGACY = 'hv-save-v1';        // the old single save
  const DEV_STORE = 'hv-dev-save-v1'; // the dev menu's own save
  const SLOTS = 'hv-slots-v1';        // every slot lives here
  const SLOT_BACKUP = 'hv-slots-backup-v1';
  const PENDING = 'hv-slots-pending-v1';
  const SLOT_COUNT = 5;

  // keys that are settings or bookkeeping, never part of one character
  const GLOBAL_KEYS = {
    'hv-keys-v1': 1, 'hv-pad-v1': 1,
    'hv-save-v1': 1, 'hv-dev-save-v1': 1,
    'hv-slots-v1': 1, 'hv-slots-backup-v1': 1, 'hv-slots-pending-v1': 1
  };

  const BTN = { x: 430, y: 246, w: 158, h: 22 };
  const SLOT_BTN = { x: 430, y: 284, w: 158, h: 18 };

  // slot screen layout, the same 640 by 360 frame as the rest of the game
  const SP = { x: 16, y: 12, w: 608, h: 336 };
  const ROW_X = 32, ROW_W = 576, ROW_Y = 76, ROW_H = 47, ROW_BOX = 43;
  const CF = { x: 170, y: 138, w: 300, h: 88 };
  const BACK = { x: SP.x + SP.w - 92, y: SP.y + SP.h - 28, w: 76, h: 20 };

  let restoring = false;
  let autoLevel = -1;
  let playSeconds = 0;
  let bootAction = null;

  const screen = { open: false, sel: 0, confirm: null, returnMode: 'title' };

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function safeParse(raw) {
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function isSnap(d) {
    return !!(d && d.run && typeof d.level === 'number' && d.run.inventory);
  }

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // ---------------------------------------------------------------- the book
  function blankBook() {
    return { v: 1, active: 0, best: 0, slots: {} };
  }

  function normRec(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return null;
    return {
      id: r.id,
      created: Number(r.created) || Date.now(),
      savedAt: Number(r.savedAt) || 0,
      playtime: Math.max(0, Number(r.playtime) || 0),
      runs: Math.max(0, Number(r.runs) || 0),
      worn: typeof r.worn === 'string' ? r.worn : '',
      name: typeof r.name === 'string' ? r.name : '',
      run: isSnap(r.run) ? r.run : null,
      profile: (r.profile && typeof r.profile === 'object') ? r.profile : {}
    };
  }

  function normBook(d) {
    const b = blankBook();
    if (!d || typeof d !== 'object') return b;
    b.v = 1;
    b.active = Number(d.active) || 0;
    b.best = Number(d.best) || 0;
    const src = (d.slots && typeof d.slots === 'object') ? d.slots : {};
    for (let n = 1; n <= SLOT_COUNT; n++) {
      const rec = normRec(src[n] || src[String(n)]);
      if (rec) b.slots[n] = rec;
    }
    if (!b.slots[b.active]) b.active = 0;
    if (!b.slots[b.best]) b.best = 0;
    return b;
  }

  function readBook() {
    const s = store();
    if (!s) return blankBook();
    let raw = null;
    try { raw = s.getItem(SLOTS); } catch (e) { raw = null; }
    const d = safeParse(raw);
    if (d && d.slots && typeof d.slots === 'object') return normBook(d);
    // a broken book: try the copy written before the last overwrite
    let bak = null;
    try { bak = s.getItem(SLOT_BACKUP); } catch (e) { bak = null; }
    const b = safeParse(bak);
    if (b && b.slots && typeof b.slots === 'object') return normBook(b);
    return blankBook();
  }

  function writeBook(next) {
    const s = store();
    if (!s) return false;
    try {
      const old = s.getItem(SLOTS);
      if (old) s.setItem(SLOT_BACKUP, old);   // one step back, never overwritten by a failed write
      s.setItem(SLOTS, JSON.stringify(next));
      return true;
    } catch (e) { return false; }
  }

  let db = readBook();

  // ---------------------------------------------------------------- profile
  // a profile is every hv- key that belongs to one character
  function canList(s) {
    return !!(s && typeof s.length === 'number' && typeof s.key === 'function');
  }

  function captureProfile() {
    const s = store();
    const out = {};
    if (!s || !canList(s)) return out;
    try {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (!k || k.indexOf('hv-') !== 0 || GLOBAL_KEYS[k]) continue;
        const v = s.getItem(k);
        if (v !== null && v !== undefined) out[k] = v;
      }
    } catch (e) { /* private mode */ }
    return out;
  }

  function applyProfile(profile) {
    const s = store();
    if (!s) return false;
    const keep = profile || {};
    try {
      if (canList(s)) {
        const drop = [];
        for (let i = 0; i < s.length; i++) {
          const k = s.key(i);
          if (k && k.indexOf('hv-') === 0 && !GLOBAL_KEYS[k] && !(k in keep)) drop.push(k);
        }
        for (const k of drop) s.removeItem(k);
      }
      for (const k in keep) s.setItem(k, String(keep[k]));
      if (window.__ng && window.__ng.refresh) window.__ng.refresh();
      // the journal is one book per slot: read the book that just arrived
      if (window.__journal && window.__journal.reload) window.__journal.reload();
      return true;
    } catch (e) { return false; }
  }

  function profileEmpty(p) {
    for (const k in p) {
      const v = p[k];
      if (v && v !== '[]' && v !== '{}' && v !== '0' && v !== 'false') return false;
    }
    return true;
  }

  function runsIn(p) {
    const n = parseInt((p && p['hv-runs-v1']) || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function wornHelmet() {
    const h = (typeof window !== 'undefined') ? window.__helmets : null;
    if (!h || !h.list) return 'THE KNIGHT';
    for (const it of h.list) if (it && it.id === h.equipped) return it.name;
    return 'THE KNIGHT';
  }

  function levelName(i) {
    const l = (typeof LEVELS !== 'undefined' && LEVELS[i]) ? LEVELS[i] : null;
    return l ? String(l.name || '').toUpperCase() : 'UNKNOWN';
  }

  function newRec() {
    return {
      id: 'slot-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      created: Date.now(), savedAt: 0, playtime: 0, runs: 0,
      worn: wornHelmet(), name: '', run: null, profile: {}
    };
  }

  // ---------------------------------------------------------------- migration
  function migrate() {
    const s = store();
    if (!s) return;
    let had = null;
    try { had = s.getItem(SLOTS); } catch (e) { had = null; }
    if (had !== null) {
      // a book exists: keep it, unless it holds nothing at all
      if (Object.keys(db.slots).length) return;
    }
    let legacyRaw = null;
    try { legacyRaw = s.getItem(LEGACY); } catch (e) { legacyRaw = null; }
    const legacy = safeParse(legacyRaw);
    const profile = captureProfile();
    if (!isSnap(legacy) && profileEmpty(profile)) { db = blankBook(); return; }

    // slot 1 is empty here by definition, so nothing is overwritten
    const rec = newRec();
    rec.profile = profile;
    if (isSnap(legacy)) {
      rec.run = legacy;
      rec.savedAt = Number(legacy.savedAt) || Date.now();
      rec.runs = runsIn(profile);
    }
    db = blankBook();
    db.slots[1] = rec;
    db.active = 1;
    db.best = 1;
    playSeconds = rec.playtime;
    writeBook(db);
    // hv-save-v1 stays where it is as a safety copy; it is never read again
  }
  migrate();

  // the book says which slot the live stores belong to
  if (db.active && db.slots[db.active]) playSeconds = db.slots[db.active].playtime || 0;

  // a slot switch reloads the page: pick the action back up on the first tick
  (function readPending() {
    const s = store();
    if (!s) return;
    let raw = null;
    try { raw = s.getItem(PENDING); } catch (e) { raw = null; }
    if (!raw) return;
    try { s.removeItem(PENDING); } catch (e) { /* ignore */ }
    const p = safeParse(raw);
    if (!p || !db.slots[p.n]) return;
    if (p.n !== db.active) return;
    if (p.action !== 'load' && p.action !== 'new') return;
    bootAction = p;
  })();

  // ---------------------------------------------------------------- run data
  function uidOf(it) {
    return (it && typeof it.uid === 'number') ? it.uid : null;
  }

  // An event that took the knight off the road keeps a back spot: the level,
  // its index and the exact place to bring the knight home to. Every such
  // scene clears its own back spot when it ends, so a live one means the
  // live level is not the road, and the save must not write its ground down.
  function awaySpot(g) {
    if (!g || !g.level) return null;
    // three scenes can hold another one inside them, so they keep first claim
    const known = [
      [window.__pirates, 'active'],
      [window.__heaven, 'active'],
      [window.__lunar, 'active']
    ];
    for (const [m, flag] of known) {
      const b = m && m[flag] && m.back;
      if (b && isFinite(b.x) && isFinite(b.y) && isFinite(b.index)) return b;
    }
    let found = null;
    try {
      for (const key in window) {
        if (key.indexOf('__') !== 0 || key === '__save' || key === '__coop') continue;
        let m = null;
        try { m = window[key]; } catch (e) { continue; }
        if (!m || typeof m !== 'object') continue;
        const b = m.back;
        if (!b || typeof b !== 'object') continue;
        if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.index)) continue;
        if (b.index !== g.levelIndex) continue;     // a spot on another road is not ours
        if (b.index < 0 || b.index >= LEVEL_TOTAL) continue;
        // a real spot names the road level it was taken from; anything else
        // that happens to carry a back field is not a scene
        if (!b.level || typeof b.level.index !== 'number' || b.level.index !== b.index) continue;
        found = b;                       // the innermost scene sets its spot last
      }
    } catch (e) { found = null; }
    return found;
  }

  function prevSnap() {
    const d = read();
    return isSnap(d) ? d : null;
  }

  function snapshot() {
    const g = GAME;
    if (!g || !g.run || !g.level || !g.player) return null;
    if (g.mode !== 'play' && g.mode !== 'paused' && g.mode !== 'build' && g.mode !== 'dev') return null;
    // the Dragon Ball story holds a copy of the level it took the knight from:
    // never write the crater down as the campaign spot
    if (window.__dragonball && window.__dragonball.active) return null;
    const away = awaySpot(g);
    const prev = prevSnap();
    // the road's own ground and chests, or the last save's when a scene holds
    // the knight; a scene's own ground must never become the campaign's
    let world;
    if (!away) {
      world = {
        ember: !!(g.level.ember && g.level.ember.used),
        chests: (g.level.chests || []).map(c => !!c.opened),
        gateOpen: !!g.level.gateOpen,
        bossDefeated: !!g.bossDefeated
      };
    } else {
      world = {
        ember: (typeof away.ember === 'boolean') ? away.ember : (prev ? !!prev.ember : false),
        chests: (Array.isArray(away.chests) && away.chests.length) ? away.chests.slice() : (prev ? (prev.chests || []).slice() : []),
        gateOpen: (typeof away.gateOpen === 'boolean') ? away.gateOpen : (prev ? !!prev.gateOpen : false),
        bossDefeated: (typeof away.bossDefeated === 'boolean') ? away.bossDefeated : (prev ? !!prev.bossDefeated : false)
      };
    }
    return {
      v: 2,
      savedAt: Date.now(),
      level: away ? away.index : g.levelIndex,
      ng: (g.run && g.run.ng !== undefined && g.run.ng !== null)
        ? Math.max(0, parseInt(g.run.ng, 10) || 0)
        : ((window.__ng && window.__ng.level) ? window.__ng.level() : 0),
      pos: away ? { x: Math.round(away.x), y: Math.round(away.y) } : { x: Math.round(g.player.x), y: Math.round(g.player.y) },
      posOk: true,
      face: (g.player.face < 0) ? -1 : 1,
      hp: (away && typeof away.hp === 'number') ? Math.round(away.hp) : Math.round(g.player.hp),
      mp: (away && typeof away.mp === 'number') ? Math.round(away.mp) : Math.round(g.player.mp),
      run: JSON.parse(JSON.stringify(g.run)),
      equipped: {
        weapon: uidOf(g.run.equipped.weapon),
        armor: uidOf(g.run.equipped.armor),
        relic: uidOf(g.run.equipped.relic),
        relics: (typeof relicList === 'function' ? relicList(g.run) : []).map(uidOf).filter(n => n !== null)
      },
      corpses: (away && Array.isArray(away.corpses)) ? JSON.parse(JSON.stringify(away.corpses)) : JSON.parse(JSON.stringify(g.corpses || [])),
      deaths: g.deaths || 0,
      kills: g.kills || 0,
      ember: world.ember,
      chests: world.chests,
      gateOpen: world.gateOpen,
      bossDefeated: world.bossDefeated
    };
  }

  function devRead() {
    const s = store();
    if (!s) return null;
    let raw = null;
    try { raw = s.getItem(DEV_STORE); } catch (e) { raw = null; }
    const d = safeParse(raw);
    return isSnap(d) ? d : null;
  }

  function devWrite(obj) {
    const s = store();
    if (!s) return false;
    try { s.setItem(DEV_STORE, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  function read() {
    if (GAME && GAME.devTest) return devRead();
    const rec = db.slots[db.active];
    return (rec && isSnap(rec.run)) ? rec.run : null;
  }

  function ensureActive() {
    if (GAME && GAME.devTest) return null;
    if (db.slots[db.active]) return db.slots[db.active];
    let n = db.best && db.slots[db.best] ? db.best : 0;
    if (!n) for (let i = 1; i <= SLOT_COUNT; i++) if (!db.slots[i]) { n = i; break; }
    if (!n) return null;                       // never overwrite an occupied slot
    db.active = n;
    db.best = n;
    db.slots[n] = newRec();
    db.slots[n].profile = captureProfile();
    return db.slots[n];
  }

  function write(obj) {
    if (!isSnap(obj)) return false;
    if (GAME && GAME.devTest) return devWrite(obj);
    const rec = ensureActive();
    if (!rec) return false;
    rec.run = obj;
    rec.savedAt = Number(obj.savedAt) || Date.now();
    rec.playtime = Math.max(0, Math.round(playSeconds));
    rec.worn = wornHelmet();
    if (GAME.run && GAME.run.name) { rec.name = GAME.run.name; obj.run.name = GAME.run.name; }
    rec.profile = captureProfile();
    rec.runs = runsIn(rec.profile) || rec.runs;
    db.best = db.active;
    // a mirror in the old key: harmless, and tools that read it still see a run
    const s = store();
    if (s) { try { s.setItem(LEGACY, JSON.stringify(obj)); } catch (e) { /* private mode */ } }
    return writeBook(db);
  }

  function inGuestWorld() {
    try { return !!(window.__coop && window.__coop.role === 'guest' && window.__coop.remote); }
    catch (e) { return false; }
  }

  function saveGame(quiet) {
    if (inGuestWorld()) return false;   // a guest never writes the host's world
    const g = GAME;
    const snap = snapshot();
    if (!snap || !write(snap)) return false;
    autoLevel = g.levelIndex;
    if (!quiet) {
      const n = db.active || 1;
      g.banner = {
        text: 'GAME SAVED  ·  SLOT ' + n,
        sub: 'LEVEL ' + (snap.level + 1) + '  ·  LOAD IT AT THE MAIN MENU',
        t: 2.8,
        color: '#7fd2a0'
      };
      say('pickup');
    }
    return true;
  }

  // The Hollow Keep has no level loaded, so it writes its own snapshot: the
  // pack, the gold and the gear change, the road stays where it was found.
  function saveKeep() {
    const g = GAME;
    if (!g || !g.run) return false;
    const prev = read();
    const base = (prev && isSnap(prev)) ? prev : null;
    // the Keep has no ground of its own: keep the spot the knight left
    const lvl = (g.levelIndex >= 0 && g.levelIndex < LEVEL_TOTAL) ? g.levelIndex : (base ? base.level : 0);
    return write({
      v: 2,
      savedAt: Date.now(),
      level: clamp(lvl | 0, 0, LEVEL_TOTAL - 1),
      posOk: base ? (base.posOk !== false) : false,
      face: (base && base.face === -1) ? -1 : 1,
      ng: (g.run && g.run.ng !== undefined && g.run.ng !== null)
        ? Math.max(0, parseInt(g.run.ng, 10) || 0)
        : ((window.__ng && window.__ng.level) ? window.__ng.level() : 0),
      pos: base ? base.pos : { x: 120, y: 220 },
      hp: base ? base.hp : 100,
      mp: base ? base.mp : 0,
      run: JSON.parse(JSON.stringify(g.run)),
      equipped: {
        weapon: uidOf(g.run.equipped.weapon),
        armor: uidOf(g.run.equipped.armor),
        relic: uidOf(g.run.equipped.relic),
        relics: (typeof relicList === 'function' ? relicList(g.run) : []).map(uidOf).filter(n => n !== null)
      },
      corpses: base ? base.corpses : [],
      deaths: g.deaths || 0,
      kills: g.kills || 0,
      ember: base ? !!base.ember : false,
      chests: base ? base.chests : [],
      gateOpen: base ? !!base.gateOpen : false,
      bossDefeated: base ? !!base.bossDefeated : false
    });
  }

  function loadFrom(snap) {
    const g = GAME;
    restoring = true;
    try {
      // a copy: the slot keeps its own record, the live game never shares it
      g.run = JSON.parse(JSON.stringify(snap.run));
      if (!g.run.boons) g.run.boons = { hp: 0, mana: 0, dmg: 0 };
      if (!g.run.inventory) g.run.inventory = [];
      if (!g.run.equipped) g.run.equipped = { weapon: null, armor: null, relic: null, relics: [] };
      if (!Array.isArray(g.run.equipped.relics)) g.run.equipped.relics = [];
      // an older save has no vault: it starts empty, and a damaged value can
      // never become a negative balance or a fractional coin
      g.run.vaultGold = Math.max(0, Math.floor(Number(g.run.vaultGold) || 0));
      g.run.gold = Math.max(0, Math.floor(Number(g.run.gold) || 0));
      // Old saves may carry a fish as a relic: reclassify it before the pack
      // reads the inventory, and take it out of the relic slots.
      if (typeof normalizeKeyItems === 'function') normalizeKeyItems(g.run);
      if (snap.ng !== undefined && snap.ng !== null) g.run.ng = Math.max(0, parseInt(snap.ng, 10) || 0);
      g.corpses = Array.isArray(snap.corpses) ? snap.corpses : [];
      g.deaths = snap.deaths || 0;
      g.kills = snap.kills || 0;
      g.player = null;
      g.levelIndex = clamp(snap.level | 0, 0, LEVEL_TOTAL - 1);
      // the run's own cycle: an older save has none and stays at New Game+ 0
      if (window.__ng && window.__ng.setLevel && snap.ng !== undefined && snap.ng !== null) {
        // a save written before New Game+ has no field: keep the profile's cycle
        g._ngPendingLevel = Math.max(0, parseInt(snap.ng, 10) || 0);
      }

      loadLevel(g.levelIndex, false);

      const find = uid => {
        if (uid === null || uid === undefined) return null;
        for (const it of g.run.inventory) if (it && it.uid === uid) return it;
        return null;
      };
      const gear = (uid, kind) => {
        const it = find(uid);
        return (it && it.kind === kind) ? it : null;      // a key item is never gear
      };
      g.run.equipped.weapon = gear(snap.equipped && snap.equipped.weapon, 'weapon') ||
        g.run.inventory.find(it => it && it.kind === 'weapon') || null;
      g.run.equipped.armor = gear(snap.equipped && snap.equipped.armor, 'armor') || null;
      const savedRelics = [];
      if (snap.equipped && Array.isArray(snap.equipped.relics)) {
        for (const uid of snap.equipped.relics) { const it = find(uid); if (it && it.kind !== 'key') savedRelics.push(it); }
      }
      if (!savedRelics.length) { const it = find(snap.equipped && snap.equipped.relic); if (it && it.kind !== 'key') savedRelics.push(it); }
      if (typeof setEquippedRelics === 'function') setEquippedRelics(g.run, savedRelics);
      else g.run.equipped.relic = savedRelics[0] || null;
      for (const it of g.run.inventory) {
        if (it && it.kind === 'weapon' && !g.run.equipped.weapon) g.run.equipped.weapon = it;
      }

      // put the level back the way it was found, but only when the save was
      // written on the road itself: a scene's ground is not the campaign's
      const trustWorld = snap.posOk !== false;
      if (trustWorld) {
        if (g.level.ember) g.level.ember.used = !!snap.ember;
        g.level.gateOpen = !!snap.gateOpen;
        g.bossDefeated = !!snap.bossDefeated;
        if (Array.isArray(snap.chests) && Array.isArray(g.level.chests)) {
          for (let i = 0; i < g.level.chests.length; i++) {
            if (snap.chests[i]) g.level.chests[i].opened = true;
          }
        }
      }

      const p = g.player;
      const pos = (snap.pos && isFinite(snap.pos.x) && isFinite(snap.pos.y)) ? snap.pos : null;
      if (pos && trustWorld) {
        p.x = clamp(pos.x, 0, Math.max(0, g.level.width - p.w));
        const gy = (typeof g.level.groundY === 'number') ? g.level.groundY : (p.y + p.h);
        p.y = Math.max(-240, Math.min(pos.y, gy - p.h + 1));
      }
      p.face = (snap.face === -1) ? -1 : (snap.face === 1 ? 1 : (p.face < 0 ? -1 : 1));
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      p.t = 0;
      p.iframes = 0;
      p.dead = false;
      p.safeX = p.x;
      p.safeY = p.y;
      refreshStats();
      p.hp = Math.max(1, Math.min(p.maxHp, snap.hp || p.maxHp));
      p.mp = Math.min(p.maxMp, snap.mp || p.maxMp);
      p.stam = p.maxStam;
      g.run.flasks = clamp(Number(snap.run.flasks) || 0, 0, g.run.maxFlasks);

      // new drops must not reuse a saved id
      let top = 0;
      for (const it of g.run.inventory) if (it && typeof it.uid === 'number' && it.uid > top) top = it.uid;
      if (typeof ITEM_UID === 'number' && ITEM_UID <= top) ITEM_UID = top + 1;

      g.cam.x = clamp(p.x - W * 0.45, 0, Math.max(0, g.level.width - W));
      g.shake = 0;
      g.bossIntro = 0;
      g.fogActive = false;
      g.mode = 'play';
      g.banner = {
        text: 'GAME LOADED  ·  SLOT ' + (db.active || 1),
        sub: 'LEVEL ' + (g.levelIndex + 1) + '  ·  ' + g.level.boss.name.toUpperCase(),
        t: 2.8,
        color: '#7fd2a0'
      };
      autoLevel = g.levelIndex;
      say('level');
    } finally {
      restoring = false;
    }
    return true;
  }

  function loadGame() {
    const snap = read();
    if (!snap) return false;
    return loadFrom(snap);
  }

  // ---------------------------------------------------------------- slots
  // the character's own name; an old save gets the default one
  function fallbackName() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    return (nm && nm.default) ? nm.default : 'The Tarnished';
  }

  function slotName(rec, run) {
    const onRun = (run && run.run && typeof run.run.name === 'string') ? run.run.name : '';
    return onRun || rec.name || fallbackName();
  }

  function slotInfo(n) {
    const rec = db.slots[n];
    if (!rec) {
      return { n, id: null, empty: true, run: false, profile: false, name: '', level: -1, area: '', gold: 0, runs: 0, savedAt: 0, playtime: 0, deaths: 0 };
    }
    const run = isSnap(rec.run) ? rec.run : null;
    const prof = rec.profile || {};
    return {
      n,
      id: rec.id,
      empty: !run && profileEmpty(prof),
      run: !!run,
      hasProfile: !profileEmpty(prof),
      profile: prof,
      name: slotName(rec, run),
      level: run ? run.level : -1,
      ng: run ? (Math.max(0, parseInt(run.ng, 10) || 0)) : 0,
      area: run ? levelName(run.level) : '',
      gold: run ? ((run.run && run.run.gold) || 0) : 0,
      runs: runsIn(prof) || rec.runs || 0,
      savedAt: rec.savedAt || 0,
      playtime: rec.playtime || 0,
      deaths: run ? (run.deaths || 0) : 0
    };
  }

  // store the live game and the live profile into the active slot
  function stashActive() {
    if (inGuestWorld()) return;       // never write a slot from the host's world
    const rec = db.slots[db.active];
    if (!rec) return;
    const snap = snapshot();
    if (snap) {
      rec.run = snap;
      rec.savedAt = snap.savedAt;
    }
    rec.profile = captureProfile();
    rec.playtime = Math.max(0, Math.round(playSeconds));
    rec.worn = wornHelmet();
    if (GAME.run && GAME.run.name) rec.name = GAME.run.name;
    rec.runs = runsIn(rec.profile) || rec.runs;
  }

  function canReload() {
    if (typeof window !== 'undefined' && window.__slotsNoReload) return false;
    return typeof location !== 'undefined' && location && typeof location.reload === 'function';
  }

  function reloadPage() {
    try { location.reload(); } catch (e) { /* the tests have no page */ }
  }

  function setPending(p) {
    const s = store();
    if (!s) return;
    try { s.setItem(PENDING, JSON.stringify(p)); } catch (e) { /* private mode */ }
  }

  function switchTo(n) {
    const rec = db.slots[n];
    if (!rec) return false;
    if (db.active === n) {
      db.best = n;
      writeBook(db);
      return true;
    }
    stashActive();
    db.active = n;
    db.best = n;
    applyProfile(rec.profile);
    playSeconds = rec.playtime || 0;
    writeBook(db);
    if (canReload()) {
      setPending({ n, action: 'load' });
      reloadPage();
      return true;
    }
    return true;
  }

  function loadSlot(n) {
    const rec = db.slots[n];
    if (!rec) return false;
    if (db.active !== n) {
      switchTo(n);
      if (canReload()) return true;            // the page reloads and loads it
    }
    return isSnap(rec.run) ? loadFrom(rec.run) : false;
  }

  function createRun(n) {
    if (n < 1 || n > SLOT_COUNT) return false;
    let rec = db.slots[n];
    const fresh = !rec;
    if (fresh) {
      rec = newRec();
      db.slots[n] = rec;
    }
    if (db.active !== n) {
      stashActive();
      db.active = n;
      db.best = n;
      // a brand new slot starts with nothing; an old slot keeps its unlocks
      applyProfile(fresh ? {} : rec.profile);
      playSeconds = fresh ? 0 : (rec.playtime || 0);
      writeBook(db);
      if (canReload()) {
        setPending({ n, action: 'new' });
        reloadPage();
        return true;
      }
    } else if (fresh) {
      applyProfile({});
      playSeconds = 0;
      writeBook(db);
    } else {
      db.best = n;
      writeBook(db);
    }
    GAME.mode = 'title';
    startNewGame();
    saveGame(true);
    return true;
  }

  // PLAY: a new run in the active slot, or in the first empty one
  function newRun() {
    let n = db.active;
    if (!n) for (let i = 1; i <= SLOT_COUNT; i++) if (!db.slots[i]) { n = i; break; }
    if (!n) { openSlots(); return false; }
    return createRun(n);
  }

  function saveToSlot(n) {
    if (n < 1 || n > SLOT_COUNT) return false;
    const rec = db.slots[n] || (db.slots[n] = newRec());
    const snap = snapshot();
    if (snap) {
      rec.run = snap;
      rec.savedAt = snap.savedAt;
    }
    rec.profile = captureProfile();
    rec.playtime = Math.max(0, Math.round(playSeconds));
    rec.worn = wornHelmet();
    if (GAME.run && GAME.run.name) rec.name = GAME.run.name;
    rec.runs = runsIn(rec.profile) || rec.runs;
    if (!db.active) db.active = n;
    if (db.active === n) db.best = n;
    return writeBook(db);
  }

  function deleteSlot(n) {
    if (!db.slots[n]) return false;
    const wasActive = db.active === n;
    delete db.slots[n];
    if (wasActive) db.active = 0;
    if (db.best === n) db.best = 0;
    writeBook(db);
    if (wasActive) applyProfile({});    // the next character must not inherit it
    return true;
  }

  // ---------------------------------------------------------------- the screen
  function rowBox(i) {
    return { x: ROW_X, y: ROW_Y + i * ROW_H, w: ROW_W, h: ROW_BOX };
  }

  function newBtn(i) {
    return { x: ROW_X + ROW_W - 164, y: ROW_Y + i * ROW_H + 25, w: 72, h: 14 };
  }

  function delBtn(i) {
    return { x: ROW_X + ROW_W - 88, y: ROW_Y + i * ROW_H + 25, w: 78, h: 14 };
  }

  function yesBtn() { return { x: CF.x + 36, y: CF.y + 60, w: 96, h: 18 }; }
  function noBtn() { return { x: CF.x + 168, y: CF.y + 60, w: 96, h: 18 }; }

  function openSlots() {
    if (screen.open) return;
    const g = GAME;
    const inRun = (g.mode === 'play' || g.mode === 'paused' || g.mode === 'build');
    if (inRun) { stashActive(); writeBook(db); }   // leaving the run keeps it safe
    screen.returnMode = inRun ? 'paused' : 'title';
    screen.open = true;
    screen.confirm = null;
    screen.sel = db.best ? db.best - 1 : (db.active ? db.active - 1 : 0);
    if (screen.sel < 0 || screen.sel >= SLOT_COUNT) screen.sel = 0;
    g.mode = 'slots';
    try { document.body.dataset.mode = 'slots'; } catch (e) { /* ignore */ }
    // the install button sits over the page corner: move it out of the way
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'hidden'; } catch (e) { /* ignore */ }
    say('cast');
  }

  function closeSlots() {
    if (!screen.open) return;
    screen.open = false;
    screen.confirm = null;
    GAME.mode = screen.returnMode;
    try { document.body.dataset.mode = screen.returnMode; } catch (e) { /* ignore */ }
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    say('miss');
  }

  function activateSlot(n) {
    const rec = db.slots[n];
    if (rec && isSnap(rec.run)) {
      if (loadSlot(n)) { screen.open = false; screen.confirm = null; }
      return;
    }
    if (createRun(n)) { screen.open = false; screen.confirm = null; }
  }

  function askNew(n) {
    const rec = db.slots[n];
    if (rec && (isSnap(rec.run) || !profileEmpty(rec.profile))) {
      screen.confirm = { kind: 'new', n };
      say('swing');
      return;
    }
    activateSlot(n);
  }

  function askDelete(n) {
    if (!db.slots[n]) { say('miss'); return; }
    screen.confirm = { kind: 'delete', n };
    say('swing');
  }

  function startHere(n) {
    if (createRun(n)) { screen.open = false; screen.confirm = null; }
  }

  function applyConfirm() {
    const c = screen.confirm;
    screen.confirm = null;
    if (!c) return;
    if (c.kind === 'delete') {
      deleteSlot(c.n);
      say('miss');
      return;
    }
    if (c.kind === 'new') startHere(c.n);
  }

  function updateSlots() {
    if (screen.confirm) {
      if (just.Enter || just.Space) { applyConfirm(); return; }
      if (just.Escape || just.Backspace || just.KeyN) { screen.confirm = null; say('miss'); return; }
      if (mouse.justDown) {
        if (inRect(mouse.x, mouse.y, yesBtn())) { applyConfirm(); return; }
        if (inRect(mouse.x, mouse.y, noBtn())) { screen.confirm = null; say('miss'); return; }
      }
      return;
    }
    if (just.ArrowUp) { screen.sel = (screen.sel + SLOT_COUNT - 1) % SLOT_COUNT; say('swing'); }
    if (just.ArrowDown) { screen.sel = (screen.sel + 1) % SLOT_COUNT; say('swing'); }
    if (just.Escape || just.Backspace || just.KeyL) { closeSlots(); return; }
    if (just.Enter || just.Space) { activateSlot(screen.sel + 1); return; }
    if (just.KeyN) { askNew(screen.sel + 1); return; }
    if (just.KeyD || just.Delete) { askDelete(screen.sel + 1); return; }
    if (mouse.justDown) {
      if (inRect(mouse.x, mouse.y, BACK)) { closeSlots(); return; }
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (db.slots[i + 1] && inRect(mouse.x, mouse.y, newBtn(i))) { screen.sel = i; askNew(i + 1); return; }
        if (db.slots[i + 1] && inRect(mouse.x, mouse.y, delBtn(i))) { screen.sel = i; askDelete(i + 1); return; }
        if (inRect(mouse.x, mouse.y, rowBox(i))) {
          if (screen.sel === i) { activateSlot(i + 1); return; }
          screen.sel = i;
          say('swing');
          return;
        }
      }
    }
  }

  // ---------------------------------------------------------------- drawing
  function frame(px, py, pw, ph) {
    rect(px, py, pw, ph, 'rgba(12,10,8,1)');
    rect(px, py, pw, 1, 'rgba(232,189,99,0.55)');
    rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
    rect(px, py, 1, ph, 'rgba(232,189,99,0.2)');
    rect(px + pw - 1, py, 1, ph, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function dateText(ts) {
    if (!ts) return 'NEVER';
    const d = new Date(ts);
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '  ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }

  function timeText(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    if (s < 60) return s + 'S';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'M';
    return Math.floor(m / 60) + 'H ' + two(m % 60) + 'M';
  }

  function drawSlots() {
    rect(0, 0, W, H, 'rgba(4,5,9,0.92)');
    frame(SP.x, SP.y, SP.w, SP.h);
    text('SAVE FILES', SP.x + 18, SP.y + 10, 18, '#f0cd7c');
    text('FIVE KNIGHTS  ·  EACH KEEPS ITS OWN WORLD', SP.x + 18, SP.y + 32, 6, '#8b93a6');
    const total = db.best || db.active || 0;
    text(total ? ('LAST PLAYED  ·  SLOT ' + total) : 'NO SLOT PLAYED YET',
      SP.x + SP.w - 18, SP.y + 12, 7, '#e8bd63', 'right');
    rect(SP.x + 18, SP.y + 46, SP.w - 36, 1, 'rgba(232,189,99,0.3)');

    for (let i = 0; i < SLOT_COUNT; i++) {
      const n = i + 1;
      const info = slotInfo(n);
      const b = rowBox(i);
      const on = i === screen.sel;
      rect(b.x, b.y, b.w, b.h, on ? 'rgba(232,189,99,0.12)' : 'rgba(255,255,255,0.03)');
      rect(b.x, b.y, b.w, 1, on ? '#e8bd63' : 'rgba(255,255,255,0.06)');
      if (on) rect(b.x, b.y, 2, b.h, '#e8bd63');
      text('SLOT ' + n, b.x + 10, b.y + 5, 10, on ? '#ffe6a8' : '#c3cad8');

      if (info.empty) {
        text('EMPTY', b.x + b.w - 10, b.y + 7, 7, '#5f6879', 'right');
        text('PRESS ' + hvKey('enter') + ' TO BEGIN A NEW GAME', b.x + 10, b.y + 22, 6, '#6f7a90');
        continue;
      }

      text('RUNS ' + info.runs + '  ·  ' + timeText(info.playtime), b.x + b.w - 10, b.y + 6, 6, '#9aa3b2', 'right');
      if (info.run) {
        text(info.name + '  ·  LEVEL ' + (info.level + 1) + (info.ng ? '  ·  NG+' + info.ng : '') + '  ·  ' + info.area, b.x + 10, b.y + 20, 7, '#e8edf7');
        text('SAVED ' + dateText(info.savedAt) + '  ·  ' + info.gold + ' GOLD' +
          (info.deaths ? '  ·  ' + info.deaths + ' DEATHS' : ''), b.x + 10, b.y + 32, 6, '#7b8497');
      } else {
        text(info.name + '  ·  NO RUN YET  ·  UNLOCKS KEPT', b.x + 10, b.y + 20, 7, '#e8edf7');
        text('PRESS ' + hvKey('enter') + ' TO BEGIN A NEW RUN HERE', b.x + 10, b.y + 32, 6, '#7b8497');
      }
      if (info.run) {
        rect(b.x + b.w - 164, b.y + 25, 72, 14, 'rgba(232,189,99,0.10)');
        text('NEW', b.x + b.w - 128, b.y + 28, 6, '#e8bd63', 'center');
      }
      rect(b.x + b.w - 88, b.y + 25, 78, 14, 'rgba(255,120,120,0.08)');
      text('DELETE', b.x + b.w - 49, b.y + 28, 6, '#d89494', 'center');
    }

    rect(SP.x + 18, SP.y + SP.h - 40, SP.w - 36, 1, 'rgba(120,132,156,0.2)');
    const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
    text((typeof TOUCH_UI !== 'undefined' && TOUCH_UI)
      ? 'TAP A SLOT TO LOAD IT  ·  TAP IT AGAIN TO PLAY'
      : padOn ? 'D-PAD PICK  ·  A LOAD  ·  X NEW  ·  Y DELETE  ·  B BACK'
        : 'UP / DOWN PICK   ENTER LOAD   N NEW   D DELETE   ESC BACK',
      SP.x + 18, SP.y + SP.h - 32, 6, '#6f7a90');
    rect(BACK.x, BACK.y, BACK.w, BACK.h, 'rgba(232,189,99,0.12)');
    rect(BACK.x, BACK.y, BACK.w, 1, 'rgba(232,189,99,0.5)');
    text('BACK  ' + hvKey('back'), BACK.x + BACK.w / 2, BACK.y + 6, 7, '#e8bd63', 'center');

    if (screen.confirm) {
      const c = screen.confirm;
      rect(0, 0, W, H, 'rgba(3,4,7,0.6)');
      frame(CF.x, CF.y, CF.w, CF.h);
      const title = c.kind === 'delete' ? 'DELETE SLOT ' + c.n + '?' : 'START A NEW RUN IN SLOT ' + c.n + '?';
      text(title, CF.x + CF.w / 2, CF.y + 12, 10, '#f0cd7c', 'center');
      text(c.kind === 'delete' ? 'THIS SLOT IS GONE FOR GOOD.' : 'THE SAVED RUN IS REPLACED. THE UNLOCKS STAY.',
        CF.x + CF.w / 2, CF.y + 34, 6, '#9aa3b2', 'center');
      const yb = yesBtn(), nb = noBtn();
      rect(yb.x, yb.y, yb.w, yb.h, 'rgba(232,189,99,0.16)');
      rect(yb.x, yb.y, yb.w, 1, '#e8bd63');
      text(hvKey('enter') + '  YES', yb.x + yb.w / 2, yb.y + 5, 7, '#ffe6a8', 'center');
      rect(nb.x, nb.y, nb.w, nb.h, 'rgba(255,255,255,0.06)');
      rect(nb.x, nb.y, nb.w, 1, 'rgba(255,255,255,0.18)');
      text(hvKey('back') + '  NO', nb.x + nb.w / 2, nb.y + 5, 7, '#c3cad8', 'center');
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (!g) { baseUpdate(dt); return; }

    if (bootAction) {
      const a = bootAction;
      bootAction = null;
      if (a.action === 'new') createRun(a.n);
      else loadGame();
      endFrameInput();
      return;
    }

    if (g.mode === 'slots') {
      updateSlots();
      endFrameInput();
      return;
    }

    if (g.mode === 'paused' && typeof just !== 'undefined') {
      const tapSave = mouse.justDown && inRect(mouse.x, mouse.y, BTN);
      if (just.KeyS || tapSave) {
        if (!saveGame(false)) {
          // never fail without a word: the knight must know why
          g.banner = {
            text: 'CANNOT SAVE HERE',
            sub: 'THIS SCENE IS NOT THE ROAD  ·  RETURN AND TRY AGAIN',
            t: 2.6,
            color: '#ff9a6a'
          };
          say('miss');
        }
      }
      const tapSlots = mouse.justDown && inRect(mouse.x, mouse.y, SLOT_BTN);
      if (just.KeyL || tapSlots) {
        openSlots();
        endFrameInput();
        return;
      }
    }

    baseUpdate(dt);
    if (restoring) return;

    const g2 = GAME;
    if (!g2 || !g2.run || !g2.level) return;
    if (g2.mode === 'play') playSeconds += dt;
    if (g2.mode !== 'play') return;
    if (inGuestWorld()) return;
    if (g2.levelIndex === autoLevel) return;
    // one save at the start of each level, so a death never undoes a whole run
    autoLevel = g2.levelIndex;
    saveGame(true);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (g.mode === 'slots') { drawSlots(); return; }
    if (g.mode !== 'paused') return;
    const info = read();
    rect(BTN.x, BTN.y, BTN.w, BTN.h, 'rgba(232,189,99,0.13)');
    rect(BTN.x, BTN.y, BTN.w, 1, 'rgba(232,189,99,0.55)');
    rect(BTN.x, BTN.y + BTN.h - 1, BTN.w, 1, 'rgba(0,0,0,0.6)');
    // both lines live inside the button, clear of the slots button below
    text('SAVE GAME  [S]', BTN.x + BTN.w / 2, BTN.y + 3, 8, '#e8bd63', 'center');
    if (info) {
      const n = db.active || 1;
      text('SLOT ' + n + ' · LEVEL ' + (info.level + 1) + ' · ' + (info.run.gold | 0) + ' GOLD',
        BTN.x + BTN.w / 2, BTN.y + 13, 6, '#7fd2a0', 'center');
    } else {
      text('NO SAVE YET IN THIS SLOT', BTN.x + BTN.w / 2, BTN.y + 13, 6, '#5f6879', 'center');
    }
    rect(SLOT_BTN.x, SLOT_BTN.y, SLOT_BTN.w, SLOT_BTN.h, 'rgba(232,189,99,0.10)');
    rect(SLOT_BTN.x, SLOT_BTN.y, SLOT_BTN.w, 1, 'rgba(232,189,99,0.45)');
    text((typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'SAVE FILES' : 'L  ·  SAVE FILES',
      SLOT_BTN.x + SLOT_BTN.w / 2, SLOT_BTN.y + 5, 7, '#e8bd63', 'center');
  };

  window.__save = {
    save: () => saveGame(false),
    saveQuiet: () => saveGame(true),
    load: loadGame,
    has: () => (GAME && GAME.devTest) ? !!devRead() : [1, 2, 3, 4, 5].some(n => db.slots[n] && isSnap(db.slots[n].run)),
    clear: () => {
      if (GAME && GAME.devTest) {
        const s = store();
        if (s) { try { s.removeItem(DEV_STORE); } catch (e) { /* ignore */ } }
        autoLevel = -1;
        return;
      }
      if (db.slots[db.active]) {
        db.slots[db.active].run = null;
        db.slots[db.active].savedAt = 0;
        writeBook(db);
      }
      autoLevel = -1;
    },
    info: () => {
      const d = read();
      if (!d) return null;
      return { level: d.level, gold: (d.run && d.run.gold) || 0, savedAt: d.savedAt || 0, slot: db.active || 0 };
    },

    // slots
    count: SLOT_COUNT,
    slots: () => [1, 2, 3, 4, 5].map(slotInfo),
    slot: slotInfo,
    active: () => db.active,
    best: () => db.best,
    loadSlot,
    newRun,
    create: createRun,
    saveSlot: saveToSlot,
    deleteSlot,
    openSlots,
    closeSlots,
    get isSlotsOpen() { return screen.open; },
    get confirm() { return screen.confirm ? screen.confirm.kind + ':' + screen.confirm.n : null; },
    get selected() { return screen.sel + 1; },
    set selected(n) { if (n >= 1 && n <= SLOT_COUNT) screen.sel = n - 1; },
    profile: () => captureProfile(),
    applyProfile,
    playtime: () => playSeconds,

    // the character's name lives in the slot record and in the run
    setName: (v) => {
      const name = String(v == null ? '' : v).trim();
      if (!name) return false;
      const rec = db.slots[db.active];
      if (rec) {
        rec.name = name;
        // the saved run moves with it, so a closed tab keeps the new name
        if (rec.run && rec.run.run) rec.run.run.name = name;
        writeBook(db);
      }
      return true;
    },
    name: () => {
      const rec = db.slots[db.active];
      return rec ? slotName(rec, isSnap(rec.run) ? rec.run : null) : fallbackName();
    },

    // the Hollow Keep reads and writes the active slot without leaving it
    currentRun: () => {
      const d = read();
      return (d && isSnap(d)) ? JSON.parse(JSON.stringify(d)) : null;
    },
    saveKeep,
    _key: SLOTS,
    _book: () => JSON.parse(JSON.stringify(db))
  };

  // the events ship in their own files: load them here so the page stays as it is
  try {
    if (typeof document !== 'undefined' && document.body && document.body.appendChild) {
      for (const src of ['js/pirates.js', 'js/hell.js', 'js/chest.js', 'js/west.js', 'js/ufo.js', 'js/sea.js', 'js/padmap.js', 'js/padtype.js', 'js/gbinput.js', 'js/gbdex.js', 'js/gbinteriors.js', 'js/gameboy.js', 'js/mimic.js', 'js/giant.js', 'js/kraken.js', 'js/pelican.js', 'js/concert.js', 'js/fnaf.js', 'js/lunar.js', 'js/secret.js', 'js/poker.js', 'js/devroom.js', 'js/aquarium.js', 'js/disco.js', 'js/fortune.js', 'js/mirror.js', 'js/ghost.js', 'js/dragonball.js', 'js/journal.js', 'js/bride.js', 'js/pausemenu.js', 'js/tuning.js', 'js/campaignboss.js', 'js/leprechaun.js', 'js/pizza.js', 'js/rancor.js', 'js/godzilla.js', 'js/temple.js', 'js/smithweapons.js', 'js/keep.js', 'js/fish.js', 'js/wasteland.js', 'js/bard.js', 'js/kidnap.js', 'js/ngplus.js', 'js/ngrewards.js', 'js/gatheringhall.js', 'js/hawaiian.js', 'js/bossevolution.js', 'js/bossscale.js', 'js/hitcontext.js', 'js/cooprepair.js']) {
        if (document.querySelector && document.querySelector('script[src="' + src + '"]')) continue;
        const tag = document.createElement('script');
        // the order matters: the creature data must land before the handheld
        tag.async = false;
        tag.src = src;
        document.body.appendChild(tag);
      }
    }
  } catch (e) { /* no page to attach to */ }
})();
