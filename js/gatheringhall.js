/* Hollow Vigil: the Gathering Hall inside the Keep.

   A real room, not a menu. The knight walks it, sits by the fire, speaks to
   the friends who joined the vigil, watches the pets, and uses the creature PC
   at the back of the room.

   Three collections stay separate:
     combat companions  the friends, chosen into four summon slots
     pets               company, never a summon slot
     creatures          the handheld's own collection and PC

   The room never hardcodes today's roster. Every companion and pet is an entry
   in a registry. A later update adds one with registerCompanion() or
   registerPet(); the hall, its panels, its save data and its ambient behaviour
   pick it up without a rewrite. The four slots are fixed and shared with the
   existing summon books in js/summon.js. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function' || typeof updatePlayer !== 'function') return;

  const FLOOR_Y = 300;
  const ROOM_W = 2300;
  const ENTRY_X = 150;
  const DOOR_X = 62;
  const STEWARD_X = 292;
  const FIRE_X = 1050;
  const PC_X = 2128;
  const PET_RUG_X = 1812;
  // on touch the camera can look a little left of the wall, so the door and
  // the knight at it stay clear of the left thumb pad
  const CAM_SHIFT = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 160 : 0;
  const REACH = 58;
  const TALK_REACH = 52;
  const SLOTS = 4;

  const companions = [];
  const pets = [];

  let active = false;
  let panel = null;              // 'companions' | 'pets'
  let panelAt = 0;
  let talk = null;               // { id, page, t }
  let ambient = null;            // a short exchange beside the fire
  let ambientT = 12;
  let notice = '';
  let noticeT = 0;
  let t = 0;
  let hall = null;
  let pcOpen = false;
  let populationKey = '';
  const actors = [];

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* ignore */ }
  }

  function note(msg) { notice = msg; noticeT = 3; }

  function wrap(str, max, size) {
    const words = String(str).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = (typeof textWidth === 'function') ? textWidth(test, size) : test.length * 4;
      if (width > max && line) { out.push(line); line = w; }
      else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  function usePressed() {
    return !!(just.KeyE || just.Enter || (typeof K !== 'undefined' && K.interact && K.interact()));
  }

  function run() { return GAME && GAME.run ? GAME.run : null; }

  function ownedCompanion(id) {
    if (!id) return false;
    const s = window.__summon;
    if (s && s.owned) {
      try { if (s.owned(id)) return true; } catch (e) { /* older book */ }
    }
    const g = GAME;
    if (id === 'doc') return !!(g && g.run && g.run.doc);
    if (id === 'chief') return !!(g && g.run && g.run.chief);
    return false;
  }

  // ---------------------------------------------------------------- registry
  // The defaults are data, not branches in the room. A new companion is one
  // more object: id, name, colour, ownership test, lines and an optional draw.
  function registerCompanion(def) {
    if (!def || !def.id) return false;
    const id = String(def.id);
    const i = companions.findIndex(c => c.id === id);
    const entry = {
      id: id,
      name: String(def.name || id.toUpperCase()),
      note: String(def.note || 'A friend of the vigil.'),
      color: def.color || '#e8bd63',
      accent: def.accent || def.color || '#ffd76a',
      home: Number.isFinite(def.home) ? def.home : 0,
      lines: Array.isArray(def.lines) && def.lines.length ? def.lines.slice() : ['Good to see you by the fire.'],
      owned: (typeof def.owned === 'function') ? def.owned : (() => true),
      draw: (typeof def.draw === 'function') ? def.draw : null
    };
    if (i >= 0) companions[i] = entry; else companions.push(entry);
    return true;
  }

  function registerPet(def) {
    if (!def || !def.id) return false;
    const id = String(def.id);
    const i = pets.findIndex(p => p.id === id);
    const entry = {
      id: id,
      name: String(def.name || id.toUpperCase()),
      note: String(def.note || 'A small companion of the hall.'),
      color: def.color || '#9fe86a',
      home: Number.isFinite(def.home) ? def.home : 0,
      lines: Array.isArray(def.lines) && def.lines.length ? def.lines.slice() : ['It seems content here.'],
      owned: (typeof def.owned === 'function') ? def.owned : (() => true),
      draw: (typeof def.draw === 'function') ? def.draw : null
    };
    if (i >= 0) pets[i] = entry; else pets.push(entry);
    return true;
  }

  registerCompanion({
    id: 'dragon', name: 'THE DRAGON', color: '#c96a32', accent: '#ff8a3d',
    note: 'Sleeps near the fire. Burns what you point at.',
    lines: ['The fire is good. The company is better.', 'I have eaten. Do not offer me the stew.'],
    owned: () => !!(window.__dragon && window.__dragon.friend)
  });
  registerCompanion({
    id: 'beatrix', name: 'BEATRIX', color: '#8a6aa0', accent: '#c8a0ff',
    note: 'A long blade, a straight answer.',
    lines: ['The hall is quieter than the road. I can live with that.', 'Keep the blade oiled. The rest follows.'],
    owned: () => !!(window.__bride && window.__bride.companion)
  });
  registerCompanion({
    id: 'doc', name: 'DOC HOLLIDAY', color: '#8a7048', accent: '#d8b06a',
    note: 'Shoots from a safe distance. Complains.',
    lines: ['A chair. A fire. No one shooting at me. Almost perfect.', 'You call, I shoot. That is the arrangement.'],
    owned: () => !!(GAME.run && GAME.run.doc)
  });
  registerCompanion({
    id: 'chief', name: 'MASTER CHIEF', color: '#3a6a4a', accent: '#8fe8ff',
    note: 'Holds the line without saying much.',
    lines: ['The perimeter is quiet.', 'Bring the others home. I will hold the door.'],
    owned: () => !!(GAME.run && GAME.run.chief)
  });
  registerCompanion({
    id: 'finnegan', name: 'FINNEGAN', color: '#3a7a8a', accent: '#7fe8ff',
    note: 'A small blessing of clean water.',
    lines: ['The water here tastes of rain. I approve.', 'A clean pool and a warm hall. You have done well.'],
    owned: () => !!(window.__aquarium && window.__aquarium.owned)
  });

  registerPet({
    id: 'mimic', name: 'THE MIMIC', color: '#8a5a2a', accent: '#ffd76a',
    note: 'A chest with opinions. It stays because it likes the fire.',
    lines: ['It bumps your boot. The lid opens just enough to show teeth.', 'It has claimed a cushion. The cushion has lost.'],
    owned: () => {
      const m = window.__mimic;
      return !!((m && (m.pal || m.king)) || (GAME.run && GAME.run.mimic === 'won'));
    }
  });
  registerPet({
    id: 'diplomaticfish', name: 'THE DIPLOMATIC FISH', color: '#4aa8c8', accent: '#9fe8ff',
    note: 'A fish with a great deal of patience.',
    lines: ['It circles the bowl once and regards you with professional calm.', 'The fish has reached an agreement with the fire.'],
    owned: () => !!(window.__fish && window.__fish.owned && window.__fish.owned())
  });

  function unlockedCompanions() {
    return companions.filter(c => {
      try { return !!c.owned(); } catch (e) { return false; }
    });
  }

  function unlockedPets() {
    return pets.filter(p => {
      try { return !!p.owned(); } catch (e) { return false; }
    });
  }

  function petPlace(id) {
    const r = run();
    if (!r) return 'hall';
    if (!r.hallPets || typeof r.hallPets !== 'object') r.hallPets = {};
    return r.hallPets[id] === 'travel' ? 'travel' : 'hall';
  }

  function setPetPlace(id, place) {
    const r = run();
    if (!r) return false;
    if (!r.hallPets || typeof r.hallPets !== 'object') r.hallPets = {};
    r.hallPets[id] = place === 'travel' ? 'travel' : 'hall';
    saveHall();
    return true;
  }

  function lineup() {
    const s = window.__summon;
    if (s && s.lineupFor) return s.lineupFor(1).slice(0, SLOTS);
    const r = run();
    return (r && Array.isArray(r.hallLineup) ? r.hallLineup : []).slice(0, SLOTS);
  }

  function setLineup(ids) {
    const s = window.__summon;
    if (s && s.setLineup) return s.setLineup(ids || [], 1).slice(0, SLOTS);
    const r = run();
    if (!r) return [];
    r.hallLineup = (ids || []).slice(0, SLOTS);
    return r.hallLineup.slice();
  }

  function toggleCompanion(id) {
    const entry = companions.find(c => c.id === id);
    if (!entry) return { ok: false };
    if (!unlockedCompanions().some(c => c.id === id)) return { ok: false, locked: true, lineup: lineup() };
    const s = window.__summon;
    let result;
    if (s && s.toggleLineup) result = s.toggleLineup(id, 1);
    else {
      const list = lineup();
      const i = list.indexOf(id);
      if (i >= 0) { list.splice(i, 1); result = { ok: true, on: false, lineup: setLineup(list) }; }
      else if (list.length >= SLOTS) result = { ok: false, full: true, lineup: list };
      else { list.push(id); result = { ok: true, on: true, lineup: setLineup(list) }; }
    }
    if (result.ok) {
      note(result.on ? entry.name + ' JOINS YOUR FOUR' : entry.name + ' STAYS IN THE HALL');
      saveHall();
      say(result.on ? 'pickup' : 'swing');
    } else if (result.full) {
      note('FOUR COMPANIONS ALREADY ANSWER  ·  REMOVE ONE FIRST');
      say('miss');
    }
    return result;
  }

  function saveHall() {
    try { if (window.__save && window.__save.saveKeep) window.__save.saveKeep(); } catch (e) { /* no save */ }
  }

  // ---------------------------------------------------------------- the room
  function roomLevel() {
    const floor = { x: 0, y: FLOOR_Y, w: ROOM_W, h: 80, g: true };
    return {
      index: 0,
      def: {
        name: 'THE GATHERING HALL',
        sky: ['#17100c', '#2a1a12'], far: '#1a120e', mid: '#2a1c15',
        stone: '#5a4636', stoneDark: '#2e241c', top: '#d8b98a',
        accent: '#ffb35c'
      },
      width: ROOM_W, arenaStart: ROOM_W + 400, arenaW: 0, groundY: FLOOR_Y,
      plats: [
        { x: -80, y: -500, w: 80, h: H + 1000, wall: true },
        floor,
        { x: ROOM_W, y: -500, w: 80, h: H + 1000, wall: true }
      ],
      grounds: [floor], deco: [], gravity: (typeof GRAV === 'number' ? GRAV : 0.8),
      spawn: { x: ENTRY_X, y: FLOOR_Y - 36 },
      ember: { x: -4000, y: FLOOR_Y - 24, used: true },
      chests: [],
      gate: { x: -4000, y: FLOOR_Y - 78 }, gateOpen: false,
      boss: null
    };
  }

  function populationFingerprint() {
    const c = unlockedCompanions().map(x => x.id).join(',');
    const p = unlockedPets().filter(x => petPlace(x.id) === 'hall').map(x => x.id).join(',');
    return c + '|' + p;
  }

  function syncPopulation() {
    const key = populationFingerprint();
    if (key === populationKey) return false;
    populationKey = key;
    rebuildActors();
    return true;
  }

  function rebuildActors() {
    actors.length = 0;
    const room = unlockedCompanions();
    const rest = unlockedPets().filter(p => petPlace(p.id) === 'hall');
    const spots = [640, 860, 1180, 1360, 780, 930, 1280, 500];
    room.forEach((c, i) => {
      const x = c.home || spots[i % spots.length];
      actors.push({ kind: 'friend', entry: c, x: x, feet: FLOOR_Y, base: x, target: x, wait: 1 + i * 0.7, face: i % 2 ? -1 : 1, speed: 16 + (i % 3) * 3, sit: i % 3 === 1 });
    });
    const petSpots = [1690, 1762, 1850, 1940];
    rest.forEach((p, i) => {
      const x = p.home || petSpots[i % petSpots.length];
      actors.push({ kind: 'pet', entry: p, x: x, feet: FLOOR_Y, base: x, target: x, wait: 1.4 + i, face: 1, speed: 22 + (i % 2) * 6, hop: 0 });
    });
    populationKey = populationFingerprint();
  }

  function enter() {
    if (active) return false;
    const g = GAME;
    if (!g || !g.player || g.mode !== 'keep' || !g.run) return false;
    hall = {
      level: g.level,
      x: g.player.x, y: g.player.y, vx: g.player.vx, vy: g.player.vy,
      cam: g.cam ? g.cam.x : 0
    };
    rebuildActors();
    g.level = roomLevel();
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.fogActive = false;
    const p = g.player;
    p.x = ENTRY_X + 36;
    p.y = FLOOR_Y - p.h;
    p.vx = 0; p.vy = 0; p.state = 'idle'; p.t = 0; p.face = 1;
    p.safeX = p.x; p.safeY = p.y;
    g.cam.x = -CAM_SHIFT;
    g.banner = {
      text: 'THE GATHERING HALL',
      sub: unlockedCompanions().length + ' FRIENDS  ·  ' + unlockedPets().length + ' PETS  ·  THE CREATURE PC AT THE BACK',
      t: 4, color: '#ffb35c'
    };
    active = true;
    panel = null;
    talk = null;
    ambient = null;
    ambientT = 12;
    pcOpen = false;
    g.mode = 'gatheringhall';
    setBody('gatheringhall');
    say('cast');
    return true;
  }

  function exit() {
    if (!active) return false;
    const g = GAME;
    const h = hall;
    active = false;
    panel = null;
    talk = null;
    ambient = null;
    pcOpen = false;
    hall = null;
    actors.length = 0;
    if (g && h) {
      g.level = h.level;
      if (g.player) {
        g.player.x = h.x; g.player.y = h.y;
        g.player.vx = 0; g.player.vy = 0;
        g.player.state = 'idle'; g.player.t = 0;
        g.player.safeX = h.x; g.player.safeY = h.y;
      }
      if (g.cam) g.cam.x = h.cam;
      g.mode = 'keep';
      setBody('keep');
      g.banner = { text: 'THE HOLLOW KEEP', sub: 'THE GATHERING HALL IS BEHIND YOU', t: 2.4, color: '#e8bd63' };
    }
    saveHall();
    say('miss');
    return true;
  }

  function playerX() {
    const p = GAME.player;
    return p ? p.x + p.w / 2 : -9999;
  }

  function atDoor() { return Math.abs(playerX() - DOOR_X) <= REACH; }
  function atSteward() { return Math.abs(playerX() - STEWARD_X) <= REACH; }
  function atPC() { return Math.abs(playerX() - PC_X) <= REACH; }
  function atPetRug() { return Math.abs(playerX() - PET_RUG_X) <= REACH; }

  function nearestActor() {
    const px = playerX();
    let best = null, bd = TALK_REACH;
    for (const a of actors) {
      const d = Math.abs(a.x - px);
      if (d <= bd) { bd = d; best = a; }
    }
    return best;
  }

  function talkTo(a) {
    if (!a) return false;
    const lines = a.entry.lines && a.entry.lines.length ? a.entry.lines : ['It has nothing to say just now.'];
    if (!talk || talk.id !== a.entry.id) talk = { id: a.entry.id, page: 0, t: 5.2 };
    else { talk.page = (talk.page + 1) % lines.length; talk.t = 5.2; }
    say('swing');
    return true;
  }

  // ---------------------------------------------------------------- the PC
  function openPC() {
    const gb = window.__gb;
    if (!gb || !gb.openPanel) { note('THE CREATURE PC IS NOT LIT'); return false; }
    if (!gb.mons || !gb.mons.length) { note('NO CREATURES IN STORAGE YET'); say('miss'); return false; }
    const g = GAME;
    const was = g.mode;
    g.mode = 'play';              // the handheld's own panel asks for play mode
    const ok = gb.openPanel();
    if (!ok) {
      g.mode = was;
      note('THE CREATURE PC FINDS NOTHING');
      say('miss');
      return false;
    }
    pcOpen = true;
    say('cast');
    return true;
  }

  // ---------------------------------------------------------------- input
  function panelList() {
    return panel === 'pets' ? unlockedPets() : unlockedCompanions();
  }

  function updatePanel() {
    const list = panelList();
    if (just.Escape || just.Backspace) { panel = null; say('miss'); return; }
    if (just.Tab || just.KeyC) { panel = panel === 'pets' ? 'companions' : 'pets'; panelAt = 0; say('swing'); return; }
    if (!list.length) return;
    if (just.ArrowUp || just.KeyW) { panelAt = (panelAt + list.length - 1) % list.length; say('swing'); return; }
    if (just.ArrowDown || just.KeyS) { panelAt = (panelAt + 1) % list.length; say('swing'); return; }
    if (just.Enter || just.Space || just.KeyE) {
      const entry = list[Math.max(0, Math.min(panelAt, list.length - 1))];
      if (!entry) return;
      if (panel === 'pets') {
        const next = petPlace(entry.id) === 'hall' ? 'travel' : 'hall';
        setPetPlace(entry.id, next);
        note(entry.name + (next === 'hall' ? ' STAYS IN THE HALL' : ' TRAVELS WITH YOU'));
        say('pickup');
      } else {
        toggleCompanion(entry.id);
      }
    }
  }

  function updateAmbient(dt) {
    for (const a of actors) {
      a.wait -= dt;
      if (a.wait <= 0) {
        const spread = a.kind === 'pet' ? 120 : 90;
        a.target = a.base + ((Math.random() * 2 - 1) * spread);
        a.target = Math.max(160, Math.min(ROOM_W - 100, a.target));
        a.wait = 2.2 + Math.random() * 3.4;
        a.face = a.target > a.x ? 1 : -1;
        if (a.kind === 'pet') a.hop = 0.32;
      }
      const d = a.target - a.x;
      if (Math.abs(d) > 2) a.x += Math.sign(d) * Math.min(Math.abs(d), a.speed * dt);
      if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    }
    if (talk) {
      talk.t -= dt;
      if (talk.t <= 0) talk = null;
    }
    if (ambient) {
      ambient.t -= dt;
      if (ambient.t <= 0) ambient = null;
    }
    // Now and then two people by the fire say something to each other.
    // Nothing pauses, nothing is asked of the player, and a pet can be one
    // half of the exchange.
    ambientT -= dt;
    if (ambientT <= 0) {
      ambientT = 15 + Math.random() * 14;
      if (!talk && !ambient && actors.length >= 2) {
        const a = actors[Math.floor(Math.random() * actors.length)];
        let b = null;
        for (const other of actors) {
          if (other !== a && Math.abs(other.x - a.x) < 150) { b = other; break; }
        }
        if (b) {
          const lines = a.entry.lines || [];
          ambient = { id: a.entry.id, to: b.entry.id, text: lines[Math.floor(Math.random() * Math.max(1, lines.length))], t: 4.2 };
        }
      }
    }
  }

  function updateHall(dt) {
    const g = GAME;
    if (!g || !g.level) { active = false; return; }
    t += dt;
    g.time += dt;
    if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);
    if (noticeT > 0) noticeT = Math.max(0, noticeT - dt);
    // a friend or pet unlocked while the knight is standing here walks in
    syncPopulation();

    if (panel) { updatePanel(); updateAmbient(dt); return; }

    if (just.Escape || just.Backspace) { exit(); return; }
    if (atDoor() && usePressed()) { exit(); return; }
    if (atPC() && usePressed()) { if (openPC()) return; }
    if (atSteward() && usePressed()) { panel = 'companions'; panelAt = 0; rebuildActors(); say('cast'); return; }
    if (atPetRug() && usePressed()) { panel = 'pets'; panelAt = 0; rebuildActors(); say('cast'); return; }
    const near = nearestActor();
    if (near && usePressed()) { talkTo(near); return; }

    const p = g.player;
    if (p) {
      updatePlayer(g, dt);
      const target = clamp(p.x + p.w / 2 - W * 0.45, -CAM_SHIFT, Math.max(0, g.level.width - W));
      g.cam.x = lerp(g.cam.x, target, 1 - Math.pow(0.0016, dt));
    }
    updateAmbient(dt);
    updateParticles(g, dt);
  }

  // ---------------------------------------------------------------- art
  function inView(x, pad) {
    const cam = GAME.cam ? GAME.cam.x : 0;
    return x > cam - (pad || 100) && x < cam + W + (pad || 100);
  }

  function glow(x, y, r, color, a) {
    try { hvGlow(x, y, r, color, a); } catch (e) { /* art optional */ }
  }

  function shadow(x, y, w, h, a) {
    try { hvShadowBlob(x, y, w, h, a); } catch (e) { /* art optional */ }
  }

  function drawWall() {
    const cam = GAME.cam ? GAME.cam.x : 0;
    const x0 = Math.max(-240, Math.floor(cam / 64) * 64 - 64);
    const x1 = Math.min(ROOM_W + 40, cam + W + 64);
    rect(x0, 0, x1 - x0, FLOOR_Y, '#2a1d16');
    rect(x0, 0, x1 - x0, 54, '#17100c');
    for (let y = 54; y < FLOOR_Y; y += 26) {
      const off = (Math.floor(y / 26) % 2) * 32;
      for (let x = x0; x < x1; x += 64) {
        rect(x + off, y, 62, 24, 'rgba(255,220,180,0.022)');
        rect(x + off, y + 24, 62, 1, 'rgba(0,0,0,0.30)');
        rect(x + off + 62, y, 2, 25, 'rgba(0,0,0,0.18)');
      }
    }
    rect(x0, 50, x1 - x0, 5, '#4a3426');
    rect(x0, 54, x1 - x0, 1, 'rgba(255,210,160,0.16)');
    // high windows let the night in
    for (let cx = 470; cx < ROOM_W; cx += 620) {
      if (!inView(cx, 90)) continue;
      rect(cx - 30, 82, 60, 84, '#0c1018');
      rect(cx - 25, 87, 50, 74, '#16233a');
      rect(cx - 8, 87, 16, 74, 'rgba(150,180,230,0.12)');
      rect(cx - 25, 124, 50, 2, 'rgba(190,210,240,0.18)');
      rect(cx - 32, 82, 64, 3, '#5a4230');
    }
    // columns and hanging banners
    for (let cx = (CAM_SHIFT ? -90 : 210); cx < ROOM_W; cx += 300) {
      if (!inView(cx, 100)) continue;
      rect(cx - 18, 48, 36, FLOOR_Y - 48, '#3a2a20');
      rect(cx - 14, 54, 28, FLOOR_Y - 54, '#463326');
      rect(cx - 14, 54, 2, FLOOR_Y - 54, 'rgba(255,220,180,0.12)');
      rect(cx - 22, 48, 44, 7, '#563d2a');
    }
    for (let cx = 360; cx < ROOM_W; cx += 620) {
      if (!inView(cx, 50)) continue;
      rect(cx - 12, 62, 24, 58, '#6a2a2a');
      rect(cx - 12, 62, 24, 3, '#c89a4a');
      rect(cx - 4, 76, 8, 26, '#c89a4a99');
    }
  }

  function drawFloor() {
    const cam = GAME.cam ? GAME.cam.x : 0;
    const fx = Math.min(0, Math.floor(cam / 54) * 54 - 54);
    rect(fx, FLOOR_Y, ROOM_W - fx, H - FLOOR_Y, '#1a120d');
    rect(fx, FLOOR_Y, ROOM_W - fx, 3, '#5a4230');
    const x0 = Math.floor(cam / 54) * 54 - 54;
    for (let x = x0; x < cam + W + 54; x += 54) {
      rect(x, FLOOR_Y + 3, 52, H - FLOOR_Y - 3, 'rgba(255,220,180,0.030)');
      rect(x + 52, FLOOR_Y + 3, 2, H - FLOOR_Y - 3, 'rgba(0,0,0,0.30)');
    }
    for (let y = FLOOR_Y + 20; y < H; y += 18) rect(fx, y, ROOM_W - fx, 1, 'rgba(0,0,0,0.18)');
    // the long runner from the door to the fire
    rect(120, FLOOR_Y + 4, PC_X - 120, 38, 'rgba(120,34,34,0.44)');
    rect(120, FLOOR_Y + 4, PC_X - 120, 2, 'rgba(220,150,90,0.38)');
    rect(120, FLOOR_Y + 40, PC_X - 120, 2, 'rgba(80,20,20,0.5)');
  }

  function drawFireplace() {
    const x = FIRE_X;
    if (!inView(x, 180)) return;
    rect(x - 86, 132, 172, FLOOR_Y - 132, '#3a2a20');
    rect(x - 76, 142, 152, FLOOR_Y - 142, '#4a3527');
    rect(x - 58, 190, 116, 82, '#0c0806');
    for (let i = 0; i < 6; i++) {
      const w = 112 - i * 11;
      rect(x - w / 2, 184 + i * 8, w, 8, '#302218');
    }
    rect(x - 96, 124, 192, 14, '#5a402c');
    rect(x - 96, 124, 192, 2, '#a8783e');
    const f = Math.sin(t * 6) * 2;
    rect(x - 30, FLOOR_Y - 16, 60, 8, '#2a1a10');
    rect(x - 24, FLOOR_Y - 44, 48, 30, '#ff6a2b');
    rect(x - 16, FLOOR_Y - 58 + f, 32, 40, '#ff9a3d');
    rect(x - 8, FLOOR_Y - 70 + f * 0.6, 16, 44, '#ffd76a');
    rect(x - 3, FLOOR_Y - 62, 6, 26, '#fff2c0');
    glow(x, FLOOR_Y - 42, 190, '#ff9a4d', 0.30);
    // mantel trophies and a kettle
    rect(x - 54, 108, 18, 16, '#c8a04a');
    rect(x + 30, 110, 20, 14, '#8a92a8');
    rect(x + 38, 104, 4, 8, '#c8d0e0');
    rect(x - 6, 110, 12, 12, '#3a3e4e');
    for (let i = 0; i < 10; i++) {
      const a = t * 0.7 + i * 1.4;
      rect(x + Math.cos(a) * 46, FLOOR_Y - 76 - ((t * 22 + i * 11) % 54), 1, 1, i % 2 ? '#ffd76a' : '#ff8a3d');
    }
  }

  function drawTable(cx) {
    if (!inView(cx, 120)) return;
    rect(cx - 58, 258, 116, 8, '#5a3d28');
    rect(cx - 58, 258, 116, 2, '#8a6240');
    rect(cx - 50, 266, 6, 34, '#3a2818');
    rect(cx + 44, 266, 6, 34, '#3a2818');
    rect(cx - 40, 286, 80, 4, '#3a2818');
    // benches
    rect(cx - 78, 278, 46, 6, '#4a3220');
    rect(cx - 74, 284, 5, 16, '#33241a');
    rect(cx - 40, 284, 5, 16, '#33241a');
    rect(cx + 32, 278, 46, 6, '#4a3220');
    rect(cx + 36, 284, 5, 16, '#33241a');
    rect(cx + 70, 284, 5, 16, '#33241a');
    // cups, a jug, candles
    rect(cx - 20, 250, 7, 8, '#c8b08a');
    rect(cx + 8, 248, 9, 10, '#8a5a3a');
    rect(cx + 28, 250, 5, 8, '#c8b08a');
    rect(cx - 2, 240, 3, 10, '#e8dcc0');
    rect(cx - 3, 238, 5, 3, '#ffd76a');
    glow(cx - 1, 238, 24, '#ffd76a', 0.18);
    rect(cx, 251, 34, 1, 'rgba(255,240,210,0.25)');
  }

  function drawDoor() {
    const x = DOOR_X;
    rect(x - 44, FLOOR_Y - 150, 88, 150, '#100c08');
    rect(x - 38, FLOOR_Y - 144, 76, 144, '#3a2a1c');
    for (let i = 0; i < 8; i++) {
      const w = 70 - i * 8;
      rect(x - w / 2, FLOOR_Y - 144 + i * 7, w, 7, i < 3 ? '#4a3424' : '#3a2a1c');
    }
    rect(x - 2, FLOOR_Y - 74, 4, 8, '#c8a04a');
    rect(x - 46, FLOOR_Y - 156, 92, 12, '#2a1c12');
    rect(x - 46, FLOOR_Y - 156, 92, 1, '#c8a04a');
    text('THE KEEP', x, FLOOR_Y - 154, 5, '#e8bd63', 'center');
    glow(x, FLOOR_Y - 20, 44, '#ffb35c', 0.10);
  }

  function drawSteward() {
    const x = STEWARD_X;
    if (!inView(x, 90)) return;
    rect(x - 26, 272, 52, 8, '#4a3220');
    rect(x - 22, 280, 6, 20, '#33241a');
    rect(x + 16, 280, 6, 20, '#33241a');
    rect(x - 3, 252, 6, 20, '#8a6a3a');
    rect(x - 18, 244, 36, 10, '#6a4a2a');
    rect(x - 16, 244, 32, 2, '#c8a04a');
    // a ledger open on the stand
    rect(x - 14, 238, 13, 8, '#e8dcc0');
    rect(x + 1, 238, 13, 8, '#e8dcc0');
    rect(x - 1, 238, 2, 8, '#8a6a3a');
    text('THE FOUR', x, 230, 5, '#ffd76a', 'center');
    text('COMPANION ROSTER', x, 220, 4, '#9a8064', 'center');
  }

  function drawPetRug() {
    const x = PET_RUG_X;
    if (!inView(x, 140)) return;
    rect(x - 108, FLOOR_Y + 2, 216, 46, 'rgba(60,110,90,0.32)');
    rect(x - 108, FLOOR_Y + 2, 216, 2, 'rgba(140,210,170,0.28)');
    rect(x - 96, FLOOR_Y + 10, 192, 30, 'rgba(90,140,110,0.18)');
    // baskets and bowls, so a pet has somewhere to be
    rect(x - 76, FLOOR_Y - 14, 30, 14, '#6a4a2a');
    rect(x - 71, FLOOR_Y - 18, 20, 5, '#8a6238');
    rect(x + 44, FLOOR_Y - 11, 26, 11, '#4a6a7a');
    rect(x + 48, FLOOR_Y - 14, 18, 4, '#7aa8b8');
    text('THE PET HEARTH', x, FLOOR_Y + 54, 5, 'rgba(159,232,138,0.60)', 'center');
  }

  function drawPC() {
    const x = PC_X;
    if (!inView(x, 130)) return;
    // the console sits against the back wall, below the high window
    rect(x - 40, FLOOR_Y - 74, 80, 74, '#2a2420');
    rect(x - 44, FLOOR_Y - 80, 88, 8, '#4a3a2e');
    rect(x - 44, FLOOR_Y - 80, 88, 1, '#8a6a4a');
    rect(x - 30, FLOOR_Y - 126, 60, 48, '#3a3e46');
    rect(x - 25, FLOOR_Y - 121, 50, 37, '#1a2a22');
    rect(x - 21, FLOOR_Y - 117, 42, 29, '#12241a');
    rect(x - 18, FLOOR_Y - 112, 24, 2, '#7fe8a0');
    rect(x - 18, FLOOR_Y - 106, 32, 2, '#7fe8a0');
    rect(x - 18, FLOOR_Y - 100, 18, 2, '#7fe8a0');
    rect(x - 18, FLOOR_Y - 94, 28, 1, '#4a9a6a');
    rect(x - 34, FLOOR_Y - 132, 68, 7, '#5a4a3a');
    rect(x - 34, FLOOR_Y - 132, 68, 1, '#a8c890');
    rect(x - 24, FLOOR_Y - 91, 48, 6, '#2a2420');
    for (let i = 0; i < 4; i++) rect(x - 18 + i * 10, FLOOR_Y - 89, 6, 2, '#5a7a5a');
    glow(x, FLOOR_Y - 102, 54, '#7fe8a0', 0.20);
    text('CREATURE STORAGE', x, FLOOR_Y - 140, 5, '#9fe8a0', 'center');
    text('PC', x, FLOOR_Y - 150, 6, '#7fe8a0', 'center');
    // a cable and a stool
    rect(x - 4, FLOOR_Y - 66, 22, 2, '#1a1612');
    rect(x - 14, FLOOR_Y - 18, 28, 4, '#4a3a2e');
    rect(x - 10, FLOOR_Y - 14, 4, 14, '#3a2a20');
    rect(x + 6, FLOOR_Y - 14, 4, 14, '#3a2a20');
  }

  function drawCompanion(c) {
    const x = c.x;
    const feet = FLOOR_Y;
    if (!inView(x, 80)) return;
    const bob = Math.sin(t * 1.7 + x * 0.02) * 1.2;
    const sit = c.sit && Math.abs(c.x - c.target) < 3;
    const y = feet - (sit ? 20 : 34) + bob;
    shadow(x, feet, sit ? 15 : 12, 3, 0.35);
    if (c.entry.draw) {
      try { c.entry.draw(x, feet, c, t); return; } catch (e) { /* fall through */ }
    }
    const col = c.entry.color;
    const acc = c.entry.accent;
    if (c.entry.id === 'dragon') {
      rect(x - 22, y - 12, 44, 26, '#6a3a24');
      rect(x - 18, y - 24, 36, 18, '#7a462a');
      rect(x - 14, y - 20, 8, 4, '#ffd76a');
      rect(x + 6, y - 20, 8, 4, '#ffd76a');
      rect(x - 18, y - 34, 8, 12, '#5a3020');
      rect(x + 10, y - 34, 8, 12, '#5a3020');
      rect(x - 8, y + 14, 6, 12, '#5a3020');
      rect(x + 4, y + 14, 6, 12, '#5a3020');
      rect(x - 40, y + 4, 18, 8, '#4a2818');
      rect(x - 44, y + 2, 7, 4, '#ff8a3d');
      rect(x - 8, y - 8, 16, 4, '#ff9a4d');
      glow(x, y - 20, 42, '#ff8a3d', 0.12);
      return;
    }
    rect(x - 8, y + 14, 5, 20, '#241a14');
    rect(x + 3, y + 14, 5, 20, '#241a14');
    rect(x - 9, y - 2, 18, 18, col);
    rect(x - 9, y - 2, 18, 2, acc + 'aa');
    rect(x - 5, y - 13, 10, 11, '#c8a07a');
    if (c.entry.id === 'beatrix') {
      rect(x - 11, y + 4, 22, 12, '#5a3a66');
      rect(x + 10, y - 18, 3, 42, '#c8d0e0');
      rect(x + 8, y + 20, 7, 3, '#8a6a3a');
      rect(x - 6, y - 16, 12, 5, '#3a2a44');
    } else if (c.entry.id === 'doc') {
      rect(x - 10, y - 18, 20, 5, '#6b4a2f');
      rect(x - 7, y - 14, 14, 3, '#8a6a3a');
      rect(x + 9, y + 2, 3, 24, '#4a4a56');
      rect(x + 7, y + 24, 8, 3, '#6b4a2f');
    } else if (c.entry.id === 'chief') {
      rect(x - 10, y - 18, 20, 14, '#2a4436');
      rect(x - 7, y - 14, 14, 4, '#8fd8a0');
      rect(x - 6, y - 8, 4, 2, '#ffd76a');
      rect(x + 3, y - 8, 4, 2, '#ffd76a');
      rect(x + 10, y - 4, 3, 20, '#8b93a6');
    } else if (c.entry.id === 'finnegan') {
      rect(x - 12, y - 2, 24, 10, '#2a5a6a');
      rect(x - 8, y - 8, 16, 8, '#3a8a9a');
      rect(x - 4, y - 6, 3, 3, '#fff2c0');
      rect(x + 2, y - 6, 3, 3, '#fff2c0');
      rect(x - 18, y + 2, 7, 4, '#7fe8ff');
    }
    if (sit) {
      rect(x - 12, y + 18, 24, 4, 'rgba(0,0,0,0.22)');
    }
    glow(x, y + 6, 20, acc, 0.06);
  }

  function drawPet(p) {
    const x = p.x;
    const feet = FLOOR_Y;
    if (!inView(x, 70)) return;
    const bob = Math.sin(t * 2.4 + x * 0.03) * 2 + (p.hop > 0 ? Math.sin(p.hop * 12) * 3 : 0);
    if (p.entry.draw) {
      try { p.entry.draw(x, feet, p, t); return; } catch (e) { /* fall through */ }
    }
    if (p.entry.id === 'mimic') {
      rect(x - 16, feet - 24 + bob, 32, 20, '#5a3a1e');
      rect(x - 16, feet - 30 + bob, 32, 8, '#7a5030');
      rect(x - 16, feet - 30 + bob, 32, 2, '#c8a04a');
      rect(x - 14, feet - 32 + bob, 28, 4, '#3a2412');
      rect(x - 9, feet - 22 + bob, 6, 4, '#ffd76a');
      rect(x + 4, feet - 22 + bob, 6, 4, '#ffd76a');
      rect(x - 8, feet - 15 + bob, 16, 3, '#1a0e06');
      for (let i = 0; i < 5; i++) rect(x - 7 + i * 4, feet - 15 + bob, 2, 3, '#e8dcc0');
      rect(x - 11, feet - 4, 4, 4, '#3a2412');
      rect(x + 7, feet - 4, 4, 4, '#3a2412');
      glow(x, feet - 18, 24, '#ffd76a', 0.10);
    } else {
      // the fish's bowl: water, a bright fish, and a small plant
      rect(x - 15, feet - 20, 30, 18, 'rgba(110,190,210,0.30)');
      rect(x - 15, feet - 20, 30, 1, 'rgba(200,240,255,0.55)');
      rect(x - 12, feet - 2, 24, 2, 'rgba(160,210,230,0.35)');
      const fx = x + Math.sin(t * 1.3 + x) * 6;
      rect(fx - 5, feet - 13 + bob * 0.4, 10, 5, '#d88a3a');
      rect(fx + 5, feet - 14 + bob * 0.4, 4, 3, '#e8a84a');
      rect(fx - 7, feet - 12 + bob * 0.4, 2, 3, '#d88a3a');
      rect(fx - 2, feet - 12 + bob * 0.4, 1, 1, '#1a120d');
      rect(x + 9, feet - 18, 2, 10, '#4a8a5a');
      rect(x + 7, feet - 18, 5, 3, '#6aba7a');
    }
  }

  function drawActor(a) {
    if (a.kind === 'pet') drawPet(a); else drawCompanion(a);
  }

  function drawBubble() {
    if (!talk && !ambient) return;
    const id = talk ? talk.id : ambient.id;
    const a = actors.find(x => x.entry.id === id);
    if (!a) return;
    const lines = a.entry.lines || [];
    const line = talk
      ? (lines[talk.page % Math.max(1, lines.length)] || '...')
      : ambient.text;
    const parts = wrap(line, 190, 6);
    const w = 210;
    const h = 20 + parts.length * 10;
    let x = a.x - w / 2;
    x = Math.max(120, Math.min(ROOM_W - w - 20, x));
    const y = FLOOR_Y - 118 - h;
    rect(x, y, w, h, 'rgba(10,8,6,0.94)');
    rect(x, y, w, 1, a.entry.accent + 'cc');
    rect(x, y + h, 10, 1, 'rgba(10,8,6,0.94)');
    rect(a.x - 4, y + h, 8, 5, 'rgba(10,8,6,0.94)');
    text(String(a.entry.name).toUpperCase().slice(0, 24), x + 8, y + 5, 5, a.entry.accent);
    for (let i = 0; i < parts.length; i++) text(parts[i], x + 8, y + 14 + i * 10, 6, '#f0e6d2');
  }

  function drawDust() {
    for (let i = 0; i < 48; i++) {
      const x = (i * 173 + t * (3 + i % 3)) % ROOM_W;
      const y = 70 + ((i * 59 + t * (4 + i % 4)) % 220);
      if (!inView(x, 10)) continue;
      ctx.globalAlpha = 0.08 + (i % 5) * 0.03;
      rect(x, y, 1, 1, '#ffe6b8');
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const friends = unlockedCompanions();
    const petList = unlockedPets();
    rect(0, 0, W, 32, 'rgba(10,7,5,0.84)');
    rect(0, 32, W, 1, 'rgba(255,179,92,0.38)');
    text('THE GATHERING HALL', 12, 7, 12, '#ffcf8a');
    text('THE KEEP IS HOME', 13, 21, 5, '#a8886a');
    const line = friends.length + ' FRIENDS  ·  ' + lineup().length + '/4 CALLED  ·  ' + petList.length + ' PETS';
    // on touch the Keep's BACK button sits at the top right, so the counts
    // stop short of it
    const sx = touch ? W - 100 : W - 12;
    text(line, sx, 8, 6, '#ffd76a', 'right');
    text('POKÉMON PC AT THE BACK', sx, 19, 5, '#9fe8a0', 'right');

    let prompt = '';
    if (panel) prompt = 'CHOOSE WITH UP / DOWN  ·  ENTER  ·  ESC CLOSES';
    else if (atDoor()) prompt = (touch ? 'USE' : 'E') + '  ·  RETURN TO THE KEEP';
    else if (atPC()) prompt = (touch ? 'USE' : 'E') + '  ·  OPEN THE CREATURE PC';
    else if (atSteward()) prompt = (touch ? 'USE' : 'E') + '  ·  THE FOUR COMPANION SLOTS';
    else if (atPetRug()) prompt = (touch ? 'USE' : 'E') + '  ·  THE PET HEARTH';
    else if (nearestActor()) {
      const a = nearestActor();
      prompt = (touch ? 'USE' : 'E') + '  ·  SPEAK TO ' + a.entry.name;
    }
    if (prompt) {
      const w = (typeof textWidth === 'function' ? textWidth(prompt, 7) : 190) + 18;
      const py = (touch && !panel && window.__hudShift && window.__hudShift.promptY) ? window.__hudShift.promptY : H - 50;
      rect(8, py, w, 18, 'rgba(10,7,5,0.88)');
      rect(8, py, 2, 18, '#ffb35c');
      text(prompt, 14, py + 5, 7, '#ffe6a8');
    }
    if (!touch) {
      rect(0, H - 20, W, 20, 'rgba(10,7,5,0.62)');
      text('A / D WALK   E USE   ESC BACK TO THE KEEP', 10, H - 14, 5, '#a8886a');
    }
    if (noticeT > 0 && notice) {
      const w = (typeof textWidth === 'function' ? textWidth(notice, 7) : 180) + 22;
      rect(W / 2 - w / 2, H - 78, w, 16, 'rgba(10,7,5,0.94)');
      rect(W / 2 - w / 2, H - 78, w, 1, '#ffb35c');
      text(notice, W / 2, H - 74, 7, '#ffe6a8', 'center');
    }
  }

  function drawSlot(x, y, id, n) {
    const entry = id ? companions.find(c => c.id === id) : null;
    rect(x, y, 86, 30, entry ? 'rgba(255,179,92,0.12)' : 'rgba(255,255,255,0.03)');
    rect(x, y, 86, 1, entry ? entry.accent : 'rgba(255,255,255,0.12)');
    text('SLOT ' + n, x + 5, y + 4, 5, '#9a8064');
    text(entry ? String(entry.name).slice(0, 12) : 'EMPTY', x + 5, y + 15, 6, entry ? '#ffe6a8' : '#5f5040');
    if (entry) {
      rect(x + 72, y + 8, 8, 8, entry.color);
      rect(x + 74, y + 10, 4, 4, entry.accent);
    }
  }

  function drawPanel() {
    rect(0, 0, W, H, 'rgba(6,4,3,0.66)');
    const pw = 500, ph = 286;
    const x = (W - pw) / 2, y = (H - ph) / 2;
    rect(x, y, pw, ph, 'rgba(22,16,12,0.98)');
    rect(x, y, pw, 2, '#ffb35c');
    rect(x, y, 2, ph, '#8a5a2a');
    const title = panel === 'pets' ? 'THE PET HEARTH' : 'THE FOUR COMPANION SLOTS';
    const sub = panel === 'pets'
      ? 'PETS ARE COMPANY. THEY NEVER USE A SUMMON SLOT.'
      : 'ONLY THE CHOSEN FOUR WALK OUT. EVERYONE KEEPS THEIR PLACE.';
    text(title, x + 16, y + 10, 11, '#ffcf8a');
    const subLines = wrap(sub, pw - 32, 5);
    for (let i = 0; i < subLines.length; i++) text(subLines[i], x + 16, y + 24 + i * 9, 5, '#a8886a');

    if (panel === 'companions') {
      const list = lineup();
      for (let i = 0; i < SLOTS; i++) drawSlot(x + 14 + i * 118, y + 38, list[i], i + 1);
    } else {
      const travel = unlockedPets().filter(p => petPlace(p.id) === 'travel').length;
      text(unlockedPets().length + ' PETS IN YOUR CARE  ·  ' + travel + ' TRAVEL WITH YOU', x + 16, y + 44, 6, '#9fe86a');
    }

    const list = panelList();
    const top = y + (panel === 'pets' ? 62 : 80);
    if (!list.length) {
      text(panel === 'pets' ? 'NO PET HAS JOINED YOU YET.' : 'NO COMPANION HAS JOINED YOU YET.', x + 18, top + 10, 8, '#7a6a58');
      text('THEY WILL FIND YOU ON THE ROAD.', x + 18, top + 26, 5, '#5f5040');
    }
    panelAt = Math.max(0, Math.min(panelAt, list.length - 1));
    // a large collection scrolls through the same seven rows
    const first = Math.max(0, Math.min(panelAt - 3, list.length - 7));
    for (let row = 0; row < Math.min(list.length - first, 7); row++) {
      const i = first + row;
      const e = list[i];
      const ry = top + row * 24;
      const on = i === panelAt;
      const chosen = panel === 'companions' && lineup().indexOf(e.id) >= 0;
      rect(x + 14, ry - 4, pw - 28, 22, on ? 'rgba(255,179,92,0.12)' : 'rgba(255,255,255,0.025)');
      if (on) rect(x + 14, ry - 4, 2, 22, '#ffb35c');
      rect(x + 20, ry - 1, 10, 14, e.color);
      rect(x + 22, ry + 1, 6, 6, e.accent);
      text(e.name, x + 38, ry, 7, chosen ? '#ffe6a8' : '#e0d4c2');
      text(e.note, x + 38, ry + 9, 5, '#8a7a68');
      if (panel === 'companions') {
        text(chosen ? 'CALLED' : 'IN THE HALL', x + pw - 24, ry + 2, 5, chosen ? '#9fe86a' : '#7a6a58', 'right');
      } else {
        text(petPlace(e.id) === 'hall' ? 'STAYS' : 'TRAVELS', x + pw - 24, ry + 2, 5,
          petPlace(e.id) === 'hall' ? '#9fe86a' : '#8fd8ff', 'right');
      }
    }
    if (list.length > 7) {
      text((first + 1) + '-' + Math.min(list.length, first + 7) + ' OF ' + list.length,
        x + pw - 20, y + ph - 32, 5, '#a8886a', 'right');
    }
    text(panel === 'pets' ? 'ENTER  ·  TOGGLE STAY / TRAVEL' : 'ENTER  ·  ADD OR REMOVE FROM THE FOUR',
      x + 16, y + ph - 32, 6, '#ffd76a');
    text('TAB  ·  COMPANIONS / PETS      ESC  ·  BACK TO THE HALL', x + 16, y + ph - 20, 5, '#8a7a68');
    // the creature PC is a different door, and it says so
    text('THE CREATURE PC AT THE BACK STORES POKÉMON, NOT SUMMONS.', x + 16, y + ph - 10, 5, '#9fe8a0');
  }

  function drawRoom(under) {
    const g = GAME;
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#17100c');
    grd.addColorStop(0.55, '#2a1b13');
    grd.addColorStop(1, '#120c09');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    const cam = g.cam ? g.cam.x : 0;
    for (let i = 0; i < 16; i++) {
      const x = Math.round(i * 210 - cam * 0.30);
      if (x < -90 || x > W + 90) continue;
      rect(x, 46, 34, FLOOR_Y - 46, '#1d140f');
      rect(x, 46, 34, 4, '#2a1c14');
    }

    const sx = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
    ctx.save();
    ctx.translate(Math.round(-cam + sx), 0);
    drawWall();
    drawFloor();
    drawDoor();
    drawSteward();
    drawFireplace();
    drawTable(620);
    drawTable(1440);
    drawPetRug();
    drawPC();
    for (let i = 0; i < 7; i++) {
      const tx = 180 + i * 320;
      if (!inView(tx, 30)) continue;
      rect(tx - 1, 176, 2, 12, '#3a2a20');
      rect(tx - 4, 172, 8, 4, '#5a4230');
      rect(tx - 2, 164 + Math.sin(t * 7 + tx) * 1.4, 4, 8, '#ffb35c');
      glow(tx, 168, 26, '#ffb35c', 0.14);
    }
    for (const a of actors) drawActor(a);
    drawBubble();
    drawDust();
    if (g.player) drawPlayer(g, g.player);
    try { drawParticles(g); } catch (e) { /* no particles */ }
    ctx.restore();
    if (under) return;
    drawHUD();
    if (panel) drawPanel();
    if (g.banner) {
      const mode = g.mode;
      g.mode = 'play';
      try { drawBanner(g); } finally { g.mode = mode; }
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (pcOpen) {
      const gb = window.__gb;
      if (gb && gb.collectionOpen) { baseUpdate(dt); return; }
      pcOpen = false;
      if (g && g.mode === 'play') g.mode = 'gatheringhall';
    }
    if (g && g.mode === 'gatheringhall') {
      if (window.__pad && window.__pad.poll) window.__pad.poll();
      updateHall(dt);
      endFrameInput();
      return;
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if ((g && g.mode === 'gatheringhall') || (pcOpen && active)) {
      drawRoom(pcOpen);
      if (pcOpen) {
        const gb = window.__gb;
        if (gb && gb.drawOverlay) { try { gb.drawOverlay(); } catch (e) { /* no overlay */ } }
      }
      return;
    }
    baseRender();
  };

  const sv = window.__save;
  if (sv) {
    const baseLoad = sv.load;
    if (typeof baseLoad === 'function') {
      sv.load = function () { const out = baseLoad.apply(this, arguments); return out; };
    }
  }

  // ---------------------------------------------------------------- api
  window.__gatheringhall = {
    slotCount: SLOTS,
    registerCompanion: registerCompanion,
    registerPet: registerPet,
    enter: enter,
    exit: exit,
    openPC: openPC,
    companions: () => unlockedCompanions().map(c => ({ id: c.id, name: c.name, note: c.note, color: c.color })),
    allCompanions: () => companions.map(c => ({ id: c.id, name: c.name, owned: !!c.owned() })),
    pets: () => unlockedPets().map(p => ({
      id: p.id, name: p.name, note: p.note, color: p.color, place: petPlace(p.id)
    })),
    allPets: () => pets.map(p => ({ id: p.id, name: p.name, owned: !!p.owned() })),
    lineup: () => lineup(),
    setLineup: ids => setLineup(ids),
    toggleCompanion: toggleCompanion,
    togglePet: id => {
      const next = petPlace(id) === 'hall' ? 'travel' : 'hall';
      setPetPlace(id, next);
      rebuildActors();
      return { place: next, lineup: lineup() };
    },
    petPlace: petPlace,
    setPanel: p => { panel = p === 'pets' ? 'pets' : (p === 'companions' ? 'companions' : null); panelAt = 0; },
    get panel() { return panel; },
    get active() { return active; },
    get room() { return active ? GAME.level : null; },
    get playerX() { return playerX(); },
    get atDoor() { return active && atDoor(); },
    get atPC() { return active && atPC(); },
    get pcOpen() { return pcOpen; },
    get actors() {
      return actors.map(a => ({
        kind: a.kind, id: a.entry.id, x: Math.round(a.x), y: Math.round(a.feet),
        place: a.kind === 'pet' ? petPlace(a.entry.id) : 'hall'
      }));
    },
    get talk() { return talk ? { id: talk.id, page: talk.page } : null; },
    get ambient() { return ambient ? { id: ambient.id, to: ambient.to, text: ambient.text } : null; },
    get saved() { return !!(run() && run.hallLineup); },
    _positions: { DOOR_X, STEWARD_X, FIRE_X, PC_X, PET_RUG_X, FLOOR_Y, ROOM_W }
  };
})();
