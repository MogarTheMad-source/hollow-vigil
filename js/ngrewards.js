/* Hollow Vigil: the long rewards of New Game+.
   The first three cycles are already the relic progression of js/items.js.
   From NG+4 this module adds a trophy for every cycle that was really
   completed, a Keep cosmetic at each five-cycle mark between the weapon
   milestones, and a special weapon at NG+10, NG+20 and every ten cycles after.

   Nothing here invents a second progression store. The completed cycle count
   is read from js/ngplus.js, which lives in the character profile, so a guest
   in a higher host world still sees only its own deeds. The special weapons
   reuse the blacksmith's own weapon table and enter the normal pack, marked as
   permanent so a death, an equipment change or another cycle cannot remove
   them. Every room display is rebuilt from that same record on each visit. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function' || typeof updatePlayer !== 'function') return;

  const MIN_TROPHY = 4;          // the first cycle that leaves a trophy
  const WEAPON_EVERY = 10;       // one special weapon per ten cycles
  const COSMETIC_EVERY = 5;      // a Keep ornament between weapon milestones
  const FLOOR_Y = 300;
  const BASE_ROOM_W = 4200;      // the room is vast before it holds anything
  const ENTRY_X = 88;
  // on touch the camera can look a little left of the wall, so the door and
  // the knight at it stay clear of the left thumb pad
  const CAM_SHIFT = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 160 : 0;
  const REACH = 62;

  const TROPHY_NAMES = [
    'The Fourth Vigil', 'Crown of the Long Road', 'The Unbroken Oath',
    'A King Remembered', 'The Fifth Seal', 'The Empty Throne',
    'The Last Ember', 'The Hollow Crown', 'The Silent Bell',
    'The Ashen Standard', 'The Iron Choir', 'The Weary Star',
    'The Second Dawn', 'The Marble Oath', 'The Gilded Wound',
    'The Vigil Eternal'
  ];

  const TROPHY_SHAPES = ['chalice', 'crown', 'orb', 'obelisk', 'blade', 'horn', 'shield', 'star'];
  const TROPHY_COLORS = ['#e8bd63', '#8fd8ff', '#c8a0ff', '#ff9a6a', '#7fd2a0', '#f0e0b0', '#d88fa0', '#a8c8e8'];

  const COSMETIC_KINDS = [
    { id: 'banner', name: 'Vigil Banners', kind: 'banner', color: '#c04a4a' },
    { id: 'brazier', name: 'Gilded Braziers', kind: 'brazier', color: '#ffb35c' },
    { id: 'window', name: 'Stained Glass of the Fallen', kind: 'window', color: '#8fd8ff' },
    { id: 'carpet', name: 'The Long Crimson Runner', kind: 'carpet', color: '#8a2028' },
    { id: 'sconce', name: 'Silver Sconces', kind: 'sconce', color: '#c8d8e8' },
    { id: 'wreath', name: 'Trophy Wreaths', kind: 'wreath', color: '#7fd2a0' },
    { id: 'dais', name: 'The Marble Dais', kind: 'dais', color: '#c8c0b0' },
    { id: 'plinth', name: 'Obsidian Plinths', kind: 'plinth', color: '#9a8ac0' },
    { id: 'choir', name: 'The Vigil Choir', kind: 'choir', color: '#ffd76a' },
    { id: 'molding', name: 'Crown Molding', kind: 'molding', color: '#e8bd63' }
  ];

  // Every weapon here already exists in js/smithweapons.js. The sequence is
  // the order the milestones hand them out; past nineteen cycles the same
  // table returns as an Eternal copy with stronger numbers, so the reward
  // pattern never runs out and no second weapon roster is needed.
  const WEAPON_ORDER = [
    'frostmourne', 'yamato', 'excalibur', 'thunderfury', 'dragonslayer',
    'soulcalibur', 'masamune', 'soulreaver', 'chaoseater', 'monado',
    'anduril', 'sandslicer', 'alucard', 'grass', 'prismere',
    'chronicle', 'sting', 'fool', 'shovel'
  ];

  let active = false;
  let hall = null;
  let roomLayout = null;
  let notice = '';
  let noticeT = 0;
  let t = 0;
  let checkedRun = null;
  let checkedCycle = -1;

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

  function cycleRecord() {
    try {
      if (window.__ng && window.__ng.state) return window.__ng.state();
    } catch (e) { /* no cycle yet */ }
    return { level: 0, unlocked: 0, clears: 0 };
  }

  // `unlocked` rises only when a cycle is finished. The base campaign leaves
  // unlocked at 1, so the first NG+ cycle is number 1 and the first trophy is
  // the one for NG+4. A guest's world level never enters this sum.
  function completedCycles() {
    const s = cycleRecord();
    return Math.max(0, Math.min(9999, (s.unlocked | 0) - 1));
  }

  function trophyFor(cycle) {
    const i = Math.max(0, cycle - MIN_TROPHY);
    const base = TROPHY_NAMES[i % TROPHY_NAMES.length];
    const lap = Math.floor(i / TROPHY_NAMES.length);
    return {
      id: 'ngt-' + cycle,
      cycle,
      name: lap ? base + ' \u00b7 VIGIL ' + cycle : base,
      color: TROPHY_COLORS[i % TROPHY_COLORS.length],
      shape: TROPHY_SHAPES[i % TROPHY_SHAPES.length]
    };
  }

  function trophiesUpTo(upTo) {
    const out = [];
    for (let n = MIN_TROPHY; n <= upTo; n++) out.push(trophyFor(n));
    return out;
  }

  function cosmeticFor(cycle) {
    const i = Math.floor(cycle / COSMETIC_EVERY) - 1;
    const def = COSMETIC_KINDS[i % COSMETIC_KINDS.length];
    const lap = Math.floor(i / COSMETIC_KINDS.length);
    return {
      id: 'ngc-' + cycle,
      cycle,
      name: lap ? def.name + ' \u00b7 VIGIL ' + cycle : def.name,
      kind: def.kind,
      color: def.color
    };
  }

  function cosmeticsUpTo(upTo) {
    const out = [];
    for (let n = COSMETIC_EVERY; n <= upTo; n += COSMETIC_EVERY) {
      if (n % WEAPON_EVERY === 0) continue;
      out.push(cosmeticFor(n));
    }
    return out;
  }

  function weaponFor(cycle) {
    const k = Math.max(1, Math.round(cycle / WEAPON_EVERY));
    const base = WEAPON_ORDER[(k - 1) % WEAPON_ORDER.length];
    const lap = Math.floor((k - 1) / WEAPON_ORDER.length);
    let data = null;
    try {
      if (window.__smith && window.__smith.data) data = window.__smith.data(base);
    } catch (e) { data = null; }
    const name = (data && data.name) ? data.name : 'Vigil Blade';
    return {
      id: 'ngw-' + cycle,
      cycle,
      base,
      lap,
      name: lap ? name + ' \u00b7 ETERNAL ' + (lap + 1) : name,
      dmg: data ? Math.round(data.dmg * Math.pow(1.18, lap)) : Math.round(950 * Math.pow(1.18, lap)),
      spd: data ? data.spd : 1,
      reach: data ? data.reach : 1.1,
      rarity: data ? data.rarity : 4,
      color: (data && data.color) ? data.color : '#ffd76a',
      tierColor: (data && data.tierColor) ? data.tierColor : '#ffd76a',
      ability: data ? data.ability : 'VIGIL STRIKE',
      abilityDesc: data ? data.abilityDesc : 'A weapon earned by returning to the road.'
    };
  }

  function weaponsUpTo(upTo) {
    const out = [];
    for (let n = WEAPON_EVERY; n <= upTo; n += WEAPON_EVERY) out.push(weaponFor(n));
    return out;
  }

  function rewardState() {
    const done = completedCycles();
    return {
      completed: done,
      trophies: trophiesUpTo(done),
      cosmetics: cosmeticsUpTo(done),
      weapons: weaponsUpTo(done),
      nextTrophy: done + 1 >= MIN_TROPHY ? done + 1 : MIN_TROPHY,
      nextWeapon: (Math.floor(done / WEAPON_EVERY) + 1) * WEAPON_EVERY,
      nextCosmetic: (() => {
        let n = (Math.floor(done / COSMETIC_EVERY) + 1) * COSMETIC_EVERY;
        while (n % WEAPON_EVERY === 0) n += COSMETIC_EVERY;
        return n;
      })()
    };
  }

  function makeWeapon(reward) {
    let it = null;
    try {
      if (window.__smith && window.__smith.make) it = window.__smith.make(reward.base);
    } catch (e) { it = null; }
    if (!it) {
      it = {
        uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 9000 + Math.floor(Math.random() * 1000)),
        kind: 'weapon', base: reward.base, spd: reward.spd, reach: reward.reach
      };
    }
    it.name = reward.name;
    it.dmg = reward.dmg;
    it.rarity = reward.rarity;
    it.special = true;
    it.permanent = true;
    it.ngReward = reward.id;
    it.ngCycle = reward.cycle;
    it.tierColor = reward.tierColor;
    return it;
  }

  // Add every earned special weapon that the pack does not already hold. The
  // marker is the reward id, so this can run on every load and every cycle
  // without a second copy.
  function ensure(run) {
    const r = run || GAME.run;
    if (!r) return 0;
    if (!Array.isArray(r.inventory)) r.inventory = [];
    const earned = weaponsUpTo(completedCycles());
    let added = 0;
    for (const w of earned) {
      if (r.inventory.some(it => it && it.ngReward === w.id)) continue;
      r.inventory.push(makeWeapon(w));
      added++;
    }
    if (added) {
      try { refreshStats(); } catch (e) { /* no stats yet */ }
    }
    return added;
  }

  function maybeEnsure() {
    if (!GAME || !GAME.run) return;
    if (GAME.run !== checkedRun || completedCycles() !== checkedCycle) {
      checkedRun = GAME.run;
      checkedCycle = completedCycles();
      ensure(GAME.run);
    }
  }

  // ---------------------------------------------------------------- layout
  function layout() {
    const st = rewardState();
    const trophySpots = [];
    const weaponSpots = [];
    const cosmeticSpots = [];
    let x = 360;
    let wi = 0;

    for (let i = 0; i < st.trophies.length; i++) {
      // one grand weapon shrine at every tenth deed, in the same order as the
      // milestones. The extra gap makes it a room, not a shelf.
      if (i > 0 && i % WEAPON_EVERY === 0 && wi < st.weapons.length) {
        x += 130;
        weaponSpots.push({ x, reward: st.weapons[wi], index: wi });
        x += 280;
        wi++;
      }
      trophySpots.push({ x, trophy: st.trophies[i], index: i });
      x += 116;
    }
    while (wi < st.weapons.length) {
      x += 240;
      weaponSpots.push({ x, reward: st.weapons[wi], index: wi });
      x += 236;
      wi++;
    }

    // the next shrine is built but empty, so the room shows where the next
    // ten cycles will stand
    const nextShrine = { x: x + 250, cycle: st.nextWeapon };

    // Empty plinths wait beyond the last deed. They are also the reserve that
    // keeps the first visit grand rather than crowded.
    const empties = [];
    for (let i = 0; i < 6; i++) empties.push({ x: 250 + i * 116, index: i });

    for (let i = 0; i < st.cosmetics.length; i++) {
      cosmeticSpots.push({ x: 250 + i * 210, cosmetic: st.cosmetics[i], index: i });
    }

    const width = Math.max(BASE_ROOM_W, x + 520, nextShrine.x + 360,
      250 + st.cosmetics.length * 210 + 260);
    return {
      state: st,
      width,
      trophySpots,
      weaponSpots,
      cosmeticSpots,
      empties,
      nextShrine
    };
  }

  function roomLevel(width) {
    const floor = { x: 0, y: FLOOR_Y, w: width, h: 74, g: true };
    return {
      index: 0,
      def: {
        name: 'THE TROPHY ROOM',
        sky: ['#0a0c13', '#151827'], far: '#10131d', mid: '#1b2030',
        stone: '#3d4356', stoneDark: '#20242f', top: '#8b93a6',
        accent: '#e8bd63'
      },
      width, arenaStart: width + 400, arenaW: 0, groundY: FLOOR_Y,
      plats: [
        { x: -80, y: -500, w: 80, h: H + 1000, wall: true },
        floor,
        { x: width, y: -500, w: 80, h: H + 1000, wall: true }
      ],
      grounds: [floor], deco: [], gravity: (typeof GRAV === 'number' ? GRAV : 0.8),
      spawn: { x: ENTRY_X + 30, y: FLOOR_Y - 36 },
      ember: { x: -4000, y: FLOOR_Y - 24, used: true },
      chests: [],
      gate: { x: -4000, y: FLOOR_Y - 78 }, gateOpen: false,
      boss: null
    };
  }

  function enter() {
    if (active) return false;
    const g = GAME;
    if (!g || !g.player || g.mode !== 'keep') return false;
    ensure(g.run);
    roomLayout = layout();
    hall = {
      level: g.level,
      x: g.player.x,
      y: g.player.y,
      vx: g.player.vx,
      vy: g.player.vy,
      cam: g.cam ? g.cam.x : 0
    };
    g.level = roomLevel(roomLayout.width);
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.fogActive = false;
    g.boss = null;
    const p = g.player;
    p.x = ENTRY_X + 42;
    p.y = FLOOR_Y - p.h;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.face = 1;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = -CAM_SHIFT;
    g.banner = {
      text: 'THE TROPHY ROOM',
      sub: roomLayout.state.trophies.length
        ? roomLayout.state.trophies.length + ' TROPHIES  \u00b7  ' + roomLayout.state.weapons.length + ' SPECIAL ARMS'
        : 'EMPTY PLINTHS WAIT FOR THE FIRST DEED',
      t: 3.6,
      color: '#e8bd63'
    };
    active = true;
    g.mode = 'trophy';
    setBody('trophy');
    say('cast');
    return true;
  }

  function exit() {
    if (!active) return false;
    const g = GAME;
    const h = hall;
    active = false;
    hall = null;
    roomLayout = null;
    if (g && h) {
      g.level = h.level;
      if (g.player) {
        g.player.x = h.x;
        g.player.y = h.y;
        g.player.vx = 0;
        g.player.vy = 0;
        g.player.state = 'idle';
        g.player.t = 0;
        g.player.safeX = h.x;
        g.player.safeY = h.y;
      }
      if (g.cam) g.cam.x = h.cam;
      g.mode = 'keep';
      setBody('keep');
      g.banner = {
        text: 'THE HOLLOW KEEP',
        sub: 'THE TROPHY ROOM IS BEHIND YOU',
        t: 2.4,
        color: '#e8bd63'
      };
    }
    try { if (window.__save && window.__save.saveKeep) window.__save.saveKeep(); } catch (e) { /* no save */ }
    say('miss');
    return true;
  }

  function atDoor() {
    const p = GAME.player;
    if (!p) return false;
    return Math.abs((p.x + p.w / 2) - ENTRY_X) <= REACH;
  }

  function usePressed() {
    return !!(just.KeyE || just.Enter || (typeof K !== 'undefined' && K.interact && K.interact()));
  }

  // ---------------------------------------------------------------- update
  function updateRoom(dt) {
    const g = GAME;
    t += dt;
    maybeEnsure();
    if (g.banner) {
      g.banner.t -= dt;
      if (g.banner.t <= 0) g.banner = null;
    }
    if (noticeT > 0) noticeT = Math.max(0, noticeT - dt);
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);
    g.time += dt;

    if (just.Escape || just.Backspace) { exit(); return; }
    if (atDoor() && usePressed()) { exit(); return; }

    const p = g.player;
    if (p) {
      updatePlayer(g, dt);
      const target = clamp(p.x + p.w / 2 - W * 0.45, -CAM_SHIFT, Math.max(0, g.level.width - W));
      g.cam.x = lerp(g.cam.x, target, 1 - Math.pow(0.0016, dt));
    }
    try { updateParticles(g, dt); } catch (e) { /* no particles */ }
  }

  // ---------------------------------------------------------------- art
  function inView(x, pad) {
    const cam = GAME.cam ? GAME.cam.x : 0;
    return x > cam - (pad || 90) && x < cam + W + (pad || 90);
  }

  function glow(x, y, r, color, a) {
    try { hvGlow(x, y, r, color, a); } catch (e) { /* art optional */ }
  }

  function stoneWall(lay) {
    const cam = GAME.cam ? GAME.cam.x : 0;
    const x0 = Math.max(-240, Math.floor(cam / 48) * 48 - 48);
    const x1 = Math.min(lay.width + 40, cam + W + 48);
    rect(x0, 0, x1 - x0, FLOOR_Y, '#1a1f2d');
    rect(x0, 0, x1 - x0, 34, '#0a0c12');
    rect(x0, 34, x1 - x0, 2, 'rgba(90,98,120,0.5)');
    // stone courses
    for (let y = 36; y < FLOOR_Y; y += 24) {
      const off = (Math.floor(y / 24) % 2) * 28;
      for (let x = x0; x < x1; x += 56) {
        rect(x + off, y, 54, 22, 'rgba(255,255,255,0.013)');
        rect(x + off, y + 22, 54, 1, 'rgba(0,0,0,0.34)');
        rect(x + off + 54, y, 2, 23, 'rgba(0,0,0,0.18)');
      }
    }
    // giant ribs and columns
    for (let cx = (CAM_SHIFT ? -132 : 120); cx < lay.width; cx += 252) {
      if (!inView(cx, 150)) continue;
      rect(cx - 20, 34, 40, FLOOR_Y - 34, '#171b26');
      rect(cx - 16, 40, 32, FLOOR_Y - 40, '#1d2230');
      rect(cx - 16, 40, 2, FLOOR_Y - 40, 'rgba(140,150,175,0.25)');
      rect(cx - 24, 34, 48, 8, '#242a38');
      rect(cx - 28, 42, 56, 4, '#2b3140');
      rect(cx - 26, FLOOR_Y - 12, 52, 12, '#202530');
      // a pointed arch between the columns
      const ax = cx + 126;
      if (inView(ax, 100)) {
        for (let i = 0; i < 7; i++) {
          const w = 92 - i * 9;
          rect(ax - w / 2, 86 + i * 8, w, 8, i < 3 ? '#202533' : '#191d28');
        }
        rect(ax - 44, 142, 88, FLOOR_Y - 142, '#10131b');
        rect(ax - 44, 142, 88, 1, 'rgba(120,130,155,0.25)');
      }
    }
    // cathedral windows above the trophies
    for (let cx = 246; cx < lay.width; cx += 504) {
      if (!inView(cx, 100)) continue;
      rect(cx - 30, 52, 60, 66, '#0b0e17');
      rect(cx - 26, 56, 52, 58, '#1a2338');
      rect(cx - 10, 56, 20, 58, 'rgba(120,160,220,0.18)');
      rect(cx - 26, 82, 52, 2, 'rgba(180,200,240,0.22)');
      rect(cx - 30, 52, 60, 2, 'rgba(140,150,175,0.35)');
    }
    // the high molding
    rect(x0, 34, x1 - x0, 3, lay.state.cosmetics.some(c => c.kind === 'molding')
      ? 'rgba(232,189,99,0.55)' : 'rgba(110,120,145,0.22)');
  }

  function drawFloor(lay) {
    const cam = GAME.cam ? GAME.cam.x : 0;
    const fx = Math.min(0, Math.floor(cam / 64) * 64 - 64);
    rect(fx, FLOOR_Y, lay.width - fx, H - FLOOR_Y, '#10121a');
    rect(fx, FLOOR_Y, lay.width - fx, 3, '#2d3340');
    rect(fx, FLOOR_Y + 3, lay.width - fx, 1, 'rgba(180,190,210,0.18)');
    // marble tiles
    const x0 = Math.floor(cam / 64) * 64 - 64;
    for (let x = x0; x < cam + W + 64; x += 64) {
      const k = Math.floor(x / 64) % 2 ? 0.022 : 0.008;
      rect(x, FLOOR_Y + 4, 62, 14, 'rgba(255,255,255,' + k + ')');
    }
    for (let y = FLOOR_Y + 18; y < H; y += 20) {
      rect(fx, y, lay.width - fx, 1, 'rgba(255,255,255,0.018)');
    }
    // the long runner is a cosmetic that changes the whole room
    if (lay.state.cosmetics.some(c => c.kind === 'carpet')) {
      rect(130, FLOOR_Y - 2, Math.max(0, lay.width - 260), 4, '#6a1a20');
      rect(130, FLOOR_Y - 2, Math.max(0, lay.width - 260), 1, '#a83840');
      for (let x = 150; x < lay.width - 150; x += 84) {
        rect(x, FLOOR_Y - 1, 18, 2, 'rgba(232,189,99,0.40)');
      }
    }
    // a marble dais is another
    if (lay.state.cosmetics.some(c => c.kind === 'dais')) {
      const cx = Math.min(lay.width - 200, 900);
      rect(cx - 90, FLOOR_Y - 6, 180, 6, '#c8c0b0');
      rect(cx - 76, FLOOR_Y - 9, 152, 3, '#e0d8c8');
      rect(cx - 90, FLOOR_Y - 6, 180, 1, 'rgba(255,255,255,0.5)');
    }
  }

  function torch(x, y, color) {
    if (!inView(x, 50)) return;
    const f = Math.sin(t * 7 + x) * 1.2;
    rect(x - 1, y, 2, 10, '#3a2d20');
    rect(x - 3, y - 2, 6, 3, '#4a3423');
    rect(x - 2, y - 9 + f, 4, 8, color || '#ff8a3d');
    rect(x - 1, y - 11 + f, 2, 6, '#ffd76a');
    glow(x, y - 6, 24, color || '#ffb35c', 0.16);
  }

  function drawTrophyArt(trophy, x, baseY) {
    const c = trophy.color;
    const dark = 'rgba(0,0,0,0.45)';
    const hi = '#fff3cf';
    glow(x, baseY - 22, 48, c, 0.30);
    if (trophy.shape === 'chalice') {
      rect(x - 10, baseY - 40, 20, 5, c);
      rect(x - 12, baseY - 35, 24, 8, c);
      rect(x - 10, baseY - 27, 20, 3, dark);
      rect(x - 2, baseY - 24, 4, 12, c);
      rect(x - 8, baseY - 12, 16, 3, c);
      rect(x - 10, baseY - 9, 20, 3, dark);
      rect(x - 8, baseY - 38, 6, 2, hi);
    } else if (trophy.shape === 'crown') {
      rect(x - 12, baseY - 22, 24, 6, c);
      rect(x - 12, baseY - 30, 4, 8, c);
      rect(x - 4, baseY - 36, 4, 14, c);
      rect(x + 4, baseY - 30, 4, 8, c);
      rect(x - 12, baseY - 16, 24, 2, dark);
      rect(x - 2, baseY - 25, 4, 4, hi);
      rect(x - 10, baseY - 40, 2, 2, hi);
      rect(x + 8, baseY - 40, 2, 2, hi);
    } else if (trophy.shape === 'orb') {
      rect(x - 7, baseY - 34, 14, 4, c);
      rect(x - 11, baseY - 30, 22, 6, c);
      rect(x - 12, baseY - 24, 24, 8, c);
      rect(x - 10, baseY - 16, 20, 6, c);
      rect(x - 6, baseY - 10, 12, 3, dark);
      rect(x - 6, baseY - 30, 5, 3, hi);
      rect(x - 14, baseY - 20, 28, 2, 'rgba(255,255,255,0.22)');
    } else if (trophy.shape === 'obelisk') {
      rect(x - 6, baseY - 40, 12, 30, c);
      rect(x - 4, baseY - 46, 8, 6, c);
      rect(x - 10, baseY - 12, 20, 4, dark);
      for (let i = 0; i < 3; i++) rect(x - 2, baseY - 36 + i * 8, 4, 2, hi);
    } else if (trophy.shape === 'blade') {
      rect(x - 2, baseY - 48, 4, 32, c);
      rect(x - 1, baseY - 50, 2, 4, hi);
      rect(x - 9, baseY - 19, 18, 3, c);
      rect(x - 2, baseY - 16, 4, 8, '#6b4a2f');
      rect(x - 6, baseY - 8, 12, 3, c);
      glow(x, baseY - 36, 22, c, 0.2);
    } else if (trophy.shape === 'horn') {
      rect(x - 10, baseY - 12, 8, 8, c);
      rect(x - 6, baseY - 20, 8, 9, c);
      rect(x, baseY - 28, 8, 9, c);
      rect(x + 6, baseY - 36, 8, 9, c);
      rect(x + 10, baseY - 40, 6, 6, hi);
      rect(x - 12, baseY - 8, 22, 3, dark);
    } else if (trophy.shape === 'shield') {
      rect(x - 11, baseY - 40, 22, 4, c);
      rect(x - 13, baseY - 36, 26, 14, c);
      rect(x - 10, baseY - 22, 20, 6, c);
      rect(x - 6, baseY - 16, 12, 6, c);
      rect(x - 3, baseY - 11, 6, 3, dark);
      rect(x - 7, baseY - 34, 4, 4, hi);
      rect(x - 1, baseY - 32, 2, 12, dark);
    } else {
      // star
      rect(x - 2, baseY - 42, 4, 30, c);
      rect(x - 14, baseY - 31, 28, 4, c);
      rect(x - 9, baseY - 37, 6, 4, c);
      rect(x + 3, baseY - 37, 6, 4, c);
      rect(x - 9, baseY - 25, 6, 4, c);
      rect(x + 3, baseY - 25, 6, 4, c);
      rect(x - 2, baseY - 34, 4, 4, hi);
    }
  }

  function drawPlinth(x, color, trim) {
    rect(x - 18, FLOOR_Y - 36, 36, 36, '#333949');
    rect(x - 18, FLOOR_Y - 36, 36, 2, trim || '#5a6070');
    rect(x - 21, FLOOR_Y - 42, 42, 6, '#414858');
    rect(x - 21, FLOOR_Y - 42, 42, 1, trim || '#7a8194');
    rect(x - 14, FLOOR_Y - 27, 28, 3, 'rgba(0,0,0,0.35)');
    rect(x - 18, FLOOR_Y - 2, 36, 2, 'rgba(0,0,0,0.5)');
    if (color) {
      rect(x - 2, FLOOR_Y - 23, 4, 11, color);
      rect(x - 14, FLOOR_Y - 30, 28, 1, color + '66');
    }
  }

  function drawTrophySpot(spot, trim) {
    const x = spot.x;
    if (!inView(x, 70)) return;
    const tr = spot.trophy;
    // each deed sits in its own shallow wall niche
    rect(x - 29, FLOOR_Y - 120, 58, 84, 'rgba(10,12,18,0.62)');
    rect(x - 27, FLOOR_Y - 118, 54, 80, 'rgba(255,255,255,0.030)');
    rect(x - 29, FLOOR_Y - 120, 58, 1, tr.color + '55');
    drawPlinth(x, tr.color, trim);
    ctx.save();
    ctx.translate(x, FLOOR_Y - 40);
    ctx.scale(1.2, 1.2);
    ctx.translate(-x, -(FLOOR_Y - 40));
    drawTrophyArt(tr, x, FLOOR_Y - 40);
    ctx.restore();
    rect(x - 43, FLOOR_Y - 118, 86, 17, 'rgba(6,7,11,0.92)');
    rect(x - 43, FLOOR_Y - 118, 86, 1, tr.color + 'cc');
    text('NG+' + tr.cycle, x, FLOOR_Y - 116, 6, tr.color, 'center');
    text(String(tr.name).toUpperCase().slice(0, 13), x, FLOOR_Y - 107, 5, '#d8e0ee', 'center');
  }

  function drawEmptySpot(spot, i) {
    const x = spot.x;
    if (!inView(x, 60)) return;
    rect(x - 22, FLOOR_Y - 86, 44, 52, 'rgba(10,12,18,0.30)');
    drawPlinth(x, null, 'rgba(120,130,150,0.35)');
    text('EMPTY', x, FLOOR_Y - 82, 5, 'rgba(140,150,170,0.42)', 'center');
    text('PLINTH ' + (i + 1), x, FLOOR_Y - 74, 4, 'rgba(120,130,150,0.30)', 'center');
  }

  function drawWeaponSpot(spot, trim) {
    const x = spot.x;
    if (!inView(x, 140)) return;
    const r = spot.reward;
    const top = FLOOR_Y - 172;
    rect(x - 74, top, 148, 172, 'rgba(8,10,15,0.94)');
    rect(x - 70, top + 4, 140, 164, '#1b2131');
    // gothic arch around the arm
    for (let i = 0; i < 8; i++) {
      const w = 128 - i * 12;
      rect(x - w / 2, top + 4 + i * 7, w, 7, i < 3 ? '#242b3b' : '#1b2130');
    }
    rect(x - 74, top, 148, 2, r.tierColor + 'cc');
    rect(x - 74, top, 2, 172, r.tierColor + '66');
    rect(x + 72, top, 2, 172, r.tierColor + '66');
    rect(x - 52, FLOOR_Y - 38, 104, 10, '#343b4c');
    rect(x - 48, FLOOR_Y - 42, 96, 5, r.tierColor + '88');
    rect(x - 18, FLOOR_Y - 52, 36, 12, '#4a5266');
    glow(x, FLOOR_Y - 104, 100, r.color, 0.34);
    // a narrow shaft of light holds the arm above its plinth
    ctx.globalAlpha = 0.10;
    rect(x - 24, FLOOR_Y - 150, 48, 104, r.color);
    ctx.globalAlpha = 1;
    const it = makeWeapon(r);
    try { window.itemIcon(it, x - 32, FLOOR_Y - 146, 64); } catch (e) { /* art optional */ }
    rect(x - 66, FLOOR_Y - 72, 132, 22, 'rgba(6,7,11,0.92)');
    rect(x - 66, FLOOR_Y - 72, 132, 1, r.tierColor);
    text(String(r.name).toUpperCase().slice(0, 18), x, FLOOR_Y - 70, 6, '#ffe6a8', 'center');
    text('NG+' + r.cycle + '  \u00b7  SPECIAL ARM', x, FLOOR_Y - 61, 5, r.color, 'center');
    void trim;
  }

  function drawNextShrine(spot) {
    const x = spot.x;
    if (!inView(x, 130)) return;
    rect(x - 62, FLOOR_Y - 150, 124, 150, 'rgba(8,10,15,0.54)');
    for (let i = 0; i < 7; i++) {
      const w = 108 - i * 11;
      rect(x - w / 2, FLOOR_Y - 146 + i * 7, w, 7, 'rgba(40,46,60,0.45)');
    }
    rect(x - 60, FLOOR_Y - 150, 120, 1, 'rgba(232,189,99,0.20)');
    rect(x - 42, FLOOR_Y - 36, 84, 8, 'rgba(52,58,72,0.55)');
    rect(x - 26, FLOOR_Y - 48, 52, 12, 'rgba(44,50,64,0.6)');
    text('NG+' + spot.cycle, x, FLOOR_Y - 128, 7, 'rgba(232,189,99,0.5)', 'center');
    text('THE NEXT SPECIAL ARM', x, FLOOR_Y - 118, 4, 'rgba(160,170,190,0.4)', 'center');
  }

  function drawCosmetic(spot) {
    const x = spot.x;
    if (!inView(x, 50)) return;
    const c = spot.cosmetic;
    const y = 58;
    if (c.kind === 'banner') {
      rect(x - 1, 44, 2, 18, '#5a4630');
      rect(x - 13, y + 4, 26, 40, c.color);
      rect(x - 13, y + 4, 26, 2, '#e8bd63');
      rect(x - 4, y + 14, 8, 12, '#e8bd63aa');
      rect(x - 1, y + 30, 2, 10, '#e8bd63');
    } else if (c.kind === 'window') {
      rect(x - 16, y + 2, 32, 46, '#0b0e17');
      rect(x - 13, y + 5, 26, 40, c.color + '66');
      rect(x - 1, y + 5, 2, 40, '#0b0e17');
      rect(x - 13, y + 23, 26, 2, '#0b0e17');
      rect(x - 16, y + 2, 32, 1, '#e8bd63aa');
    } else if (c.kind === 'wreath') {
      rect(x - 12, y + 8, 24, 22, c.color);
      rect(x - 8, y + 4, 16, 30, c.color);
      rect(x - 4, y + 15, 8, 8, '#2a3428');
      rect(x - 10, y + 10, 4, 4, '#e8bd63');
      rect(x + 6, y + 10, 4, 4, '#e8bd63');
    } else if (c.kind === 'brazier') {
      rect(x - 1, FLOOR_Y - 22, 2, 18, '#4a3423');
      rect(x - 8, FLOOR_Y - 28, 16, 6, '#6b4a2f');
      rect(x - 5, FLOOR_Y - 37 + Math.sin(t * 7) * 1.2, 10, 10, c.color);
      rect(x - 2, FLOOR_Y - 41, 4, 10, '#ffd76a');
      glow(x, FLOOR_Y - 30, 32, c.color, 0.2);
    } else if (c.kind === 'sconce') {
      rect(x - 2, 60, 4, 10, '#8a92a8');
      rect(x - 7, 66, 14, 3, c.color);
      rect(x - 2, 54, 4, 8, '#ffd76a');
      glow(x, 58, 20, c.color, 0.15);
    } else if (c.kind === 'dais') {
      rect(x - 22, 268, 44, 8, c.color);
      rect(x - 16, 262, 32, 6, '#e0d8c8');
      rect(x - 2, 266, 4, 6, '#e8bd63');
    } else if (c.kind === 'plinth') {
      rect(x - 10, FLOOR_Y - 58, 20, 6, c.color);
      rect(x - 4, FLOOR_Y - 52, 8, 12, c.color + '88');
      glow(x, FLOOR_Y - 54, 18, c.color, 0.12);
    } else if (c.kind === 'choir') {
      const a = 0.35 + Math.sin(t * 2 + x) * 0.15;
      rect(x - 2, 96, 4, 4, c.color);
      rect(x - 14, 110, 3, 3, c.color);
      rect(x + 10, 116, 3, 3, c.color);
      ctx.globalAlpha = a;
      rect(x - 20, 78, 1, 1, '#fff3cf');
      rect(x + 16, 90, 1, 1, '#fff3cf');
      ctx.globalAlpha = 1;
    }
    // every ornament carries its own small brass label
    if (spot.index < 5) {
      text(String(c.name).toUpperCase().slice(0, 18), x, y + 54, 4, 'rgba(232,189,99,0.55)', 'center');
    }
  }

  function drawDoor() {
    const x = ENTRY_X;
    rect(x - 42, FLOOR_Y - 126, 84, 126, '#0a0b11');
    rect(x - 36, FLOOR_Y - 120, 72, 120, '#171b24');
    for (let i = 0; i < 7; i++) {
      const w = 66 - i * 8;
      rect(x - w / 2, FLOOR_Y - 120 + i * 6, w, 6, '#202633');
    }
    rect(x - 42, FLOOR_Y - 132, 84, 12, '#241e16');
    rect(x - 42, FLOOR_Y - 132, 84, 1, '#e8bd63');
    ctx.globalAlpha = 0.22 + Math.sin(t * 2) * 0.07;
    rect(x - 26, FLOOR_Y - 106, 52, 104, '#e8bd63');
    ctx.globalAlpha = 1;
    text('THE HOLLOW KEEP', x, FLOOR_Y - 130, 5, '#e8bd63', 'center');
    glow(x, FLOOR_Y - 28, 40, '#e8bd63', 0.10);
  }

  function drawDust(lay) {
    for (let i = 0; i < 40; i++) {
      const x = (i * 197 + t * (2 + (i % 3))) % lay.width;
      const y = 52 + ((i * 53 + t * (4 + i % 4)) % 236);
      if (!inView(x, 10)) continue;
      ctx.globalAlpha = 0.10 + (i % 4) * 0.035;
      rect(x, y, 1, 1, '#ffe6a8');
    }
    ctx.globalAlpha = 1;
  }

  function drawUI(lay) {
    const s = lay.state;
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    rect(0, 0, W, 30, 'rgba(6,8,12,0.82)');
    rect(0, 30, W, 1, 'rgba(232,189,99,0.35)');
    text('THE TROPHY ROOM', 12, 6, 12, '#f0cd7c');
    text('THE KEEP REMEMBERS EVERY ROAD', 13, 20, 5, '#8b93a6');
    const right = 'NG+' + (s.completed || 0) + '  \u00b7  ' + s.trophies.length + ' TROPHIES  \u00b7  ' + s.weapons.length + ' ARMS';
    // on touch the Keep's BACK button sits at the top right, so the counts
    // stop short of it
    const sx = touch ? W - 100 : W - 12;
    text(right, sx, 8, 6, '#e8bd63', 'right');
    text('COSMETICS ' + s.cosmetics.length, sx, 18, 5, '#7fd2a0', 'right');

    if (atDoor()) {
      const prompt = (touch ? 'TAP USE' : 'E') + '  \u00b7  RETURN TO THE HOLLOW KEEP';
      const w = (typeof textWidth === 'function' ? textWidth(prompt, 7) : 190) + 16;
      const py = (touch && window.__hudShift && window.__hudShift.promptY) ? window.__hudShift.promptY : H - 50;
      rect(8, py, w, 18, 'rgba(6,8,12,0.86)');
      rect(8, py, 2, 18, '#e8bd63');
      text(prompt, 14, py + 5, 7, '#ffe6a8');
    }
    if (!touch) {
      rect(0, H - 20, W, 20, 'rgba(6,8,12,0.55)');
      text('A / D WALK   E AT THE DOOR RETURNS   ESC BACK TO THE HALL', 10, H - 14, 5, '#8b93a6');
    }
    if (noticeT > 0 && notice) {
      const w = (typeof textWidth === 'function' ? textWidth(notice, 7) : 160) + 20;
      rect(W / 2 - w / 2, H - 78, w, 15, 'rgba(6,8,12,0.92)');
      rect(W / 2 - w / 2, H - 78, w, 1, '#e8bd63');
      text(notice, W / 2, H - 74, 7, '#ffe6a8', 'center');
    }
    // the game's own banner is the game's own dialogue
    if (GAME.banner) {
      const mode = GAME.mode;
      GAME.mode = 'play';
      try { drawBanner(GAME); } finally { GAME.mode = mode; }
    }
  }

  function drawRoom() {
    const g = GAME;
    const lay = roomLayout || layout();
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#080a10');
    grd.addColorStop(0.55, '#141824');
    grd.addColorStop(1, '#090b10');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // far pillars, slower than the room
    const cam = g.cam ? g.cam.x : 0;
    for (let i = 0; i < 20; i++) {
      const x = Math.round(i * 280 - cam * 0.30);
      if (x < -100 || x > W + 100) continue;
      rect(x, 44, 38, FLOOR_Y - 44, '#0d0f17');
      rect(x, 44, 38, 4, '#141824');
    }

    const sx = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
    ctx.save();
    ctx.translate(Math.round(-cam + sx), 0);

    stoneWall(lay);
    drawFloor(lay);
    for (let x = 180; x < lay.width; x += 252) torch(x, 174);
    if (lay.state.cosmetics.some(c => c.kind === 'sconce')) {
      for (let x = 300; x < lay.width; x += 420) torch(x, 132, '#c8d8e8');
    }
    drawDoor();
    for (const spot of lay.empties) drawEmptySpot(spot, spot.index || 0);
    for (const spot of lay.trophySpots) {
      drawTrophySpot(spot, lay.state.cosmetics.some(c => c.kind === 'plinth') ? '#9a8ac0' : undefined);
    }
    const trim = lay.state.cosmetics.some(c => c.kind === 'molding') ? '#e8bd63' : undefined;
    for (const spot of lay.weaponSpots) drawWeaponSpot(spot, trim);
    drawNextShrine(lay.nextShrine);
    for (const spot of lay.cosmeticSpots) drawCosmetic(spot);
    drawDust(lay);
    if (g.player) drawPlayer(g, g.player);
    try { drawParticles(g); } catch (e) { /* no particles */ }
    ctx.restore();
    drawUI(lay);
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'trophy') {
      if (window.__pad && window.__pad.poll) window.__pad.poll();
      updateRoom(dt);
      endFrameInput();
      return;
    }
    // a loaded journey can be older than this reward system: put its earned
    // arms back before the first frame of play or of the Keep
    if (g && g.mode !== 'title' && g.mode !== 'slots') maybeEnsure();
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if (g && g.mode === 'trophy') { drawRoom(); return; }
    baseRender();
  };

  const baseStart = (typeof startNewGame === 'function') ? startNewGame : null;
  if (baseStart) {
    startNewGame = function () {
      const out = baseStart.apply(this, arguments);
      ensure(GAME.run);
      return out;
    };
  }

  // the menu and the slot screen both go through these calls
  const sv = window.__save;
  if (sv) {
    const baseLoad = sv.load;
    if (typeof baseLoad === 'function') {
      sv.load = function () {
        const out = baseLoad.apply(this, arguments);
        ensure(GAME.run);
        return out;
      };
    }
    const baseSlot = sv.loadSlot;
    if (typeof baseSlot === 'function') {
      sv.loadSlot = function () {
        const out = baseSlot.apply(this, arguments);
        ensure(GAME.run);
        return out;
      };
    }
  }

  window.__ngrewards = {
    minTrophy: MIN_TROPHY,
    weaponEvery: WEAPON_EVERY,
    cosmeticEvery: COSMETIC_EVERY,
    completed: completedCycles,
    state: rewardState,
    trophies: () => trophiesUpTo(completedCycles()),
    cosmetics: () => cosmeticsUpTo(completedCycles()),
    weapons: () => weaponsUpTo(completedCycles()),
    ensure,
    enter,
    exit,
    get active() { return active; },
    get layout() {
      const l = roomLayout || layout();
      return {
        width: l.width,
        trophies: l.trophySpots.length,
        weapons: l.weaponSpots.length,
        cosmetics: l.cosmeticSpots.length,
        empties: l.empties.length,
        nextWeapon: l.nextShrine.cycle
      };
    },
    get room() { return active ? GAME.level : null; },
    get atDoor() { return active && atDoor(); },
    weaponItem: cycle => {
      const r = weaponsUpTo(completedCycles()).filter(w => w.cycle === cycle)[0];
      return r ? makeWeapon(r) : null;
    },
    _key: 'hv-ng-rewards-v1'
  };
})();
