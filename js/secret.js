/* Hollow Vigil: secret rooms.
   Some levels hide a crack in the wall. Press E at it and the knight steps
   into a small room with a good chest and one friendly stranger: a hermit, a
   merchant, a knight or a child. They give advice, a gift, a heal or a sale.
   The door behind you takes you back to the same spot. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof makeItem !== 'function' || typeof drawBackground !== 'function') return;

  const CHANCE = 0.45;        // about one level in two hides a room
  const ROOM = 'The Hidden Room';

  const ADVICE = [
    'ROLL THROUGH THE BIG SWING. IT COSTS LESS THAN A HIT.',
    'A FLASK IS WORTH MORE THAN GOLD. BUY THE FLASK.',
    'THE KEEPER ONLY COMES AFTER A BOSS FALLS.',
    'HIT ONCE, STEP BACK. MOST THINGS SWING TWICE.',
    'THE PITS ARE NARROW. A RUNNING JUMP CLEARS THEM.',
    'YOUR GEAR WAITS WHERE YOU FELL. WALK BACK FOR IT.',
    'A HEAVY BLOW BREAKS A GUARD. A LIGHT ONE IS FASTER.',
    'REST AT THE EMBER. IT FILLS THE FLASKS.',
    'GOLD BUYS NOTHING IN THE DARK. SPEND IT AT A KEEPER.',
    'IF THE GROUND SHAKES, MOVE. DO NOT TRADE BLOWS.'
  ];

  const NPCS = [
    { id: 'hermit', name: 'The Hermit', role: 'advice' },
    { id: 'merchant', name: 'The Merchant', role: 'shop' },
    { id: 'knight', name: 'The Lost Knight', role: 'gift' },
    { id: 'child', name: 'The Child', role: 'advice' }
  ];

  let inRoom = false;
  let back = null;
  let roomRef = null;         // the room state of the door in use
  let npc = null;             // { id, name, role, x, talked, sold }
  let chest = null;           // { x, opened }
  let stock = null;           // the merchant's one item
  let price = 0;
  let advice = '';
  let hint = 0;
  let camFix = null;           // a camera to put back after the frame moves it

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.4, color: c || '#e8bd63' };
  }

  // ------------------------------------------------------------- the doors
  // A level can hide more than one crack. Each door keeps its own room, so the
  // hermit you met at the first crack is still there at the same crack later.
  function placeDoors(lv) {
    if (!lv || !lv.grounds || !lv.grounds.length) return [];
    const segs = lv.grounds.filter(s => s.w > 90 && s.x > 120 && s.x + s.w < lv.arenaStart - 60);
    if (!segs.length) return [];
    const used = [];
    const doors = [];
    function spot() {
      for (let tries = 0; tries < 8; tries++) {
        const s = segs[Math.floor(Math.random() * segs.length)];
        const x = Math.round(s.x + s.w / 2);
        let clash = false;
        for (const u of used) if (Math.abs(u - x) < 500) clash = true;
        if (!clash) { used.push(x); return x; }
      }
      return null;
    }
    const first = spot();
    if (first !== null) doors.push({ x: first, y: lv.groundY, used: false, room: null });
    // a long level can hide a second one, far from the first
    if (lv.width > 2400 && Math.random() < 0.4) {
      const second = spot();
      if (second !== null) doors.push({ x: second, y: lv.groundY, used: false, room: null });
    }
    return doors;
  }

  function attachDoors(g, doors) {
    if (!g || !g.level || !Array.isArray(doors) || !doors.length) return false;
    g.level.secretDoors = doors;
    g.level.secretDoor = doors[0];
    return true;
  }

  function doorList(g) {
    const lv = g && g.level;
    if (!lv) return [];
    return lv.secretDoors || (lv.secretDoor ? [lv.secretDoor] : []);
  }

  function doorAt(g) {
    const list = doorList(g);
    const cx = g.player.x + g.player.w / 2;
    for (const d of list) if (d && Math.abs(d.x - cx) < 34) return d;
    return null;
  }

  // the room behind one door: made once, then kept with the door
  function makeRoom(g) {
    const pick = NPCS[Math.floor(Math.random() * NPCS.length)];
    const room = {
      made: true,
      npc: { id: pick.id, name: pick.name, role: pick.role, x: 330, talked: false, sold: false },
      chest: { x: 560, opened: false },
      advice: ADVICE[Math.floor(Math.random() * ADVICE.length)],
      stock: null,
      price: 0
    };
    if (pick.role === 'shop') {
      room.stock = makeItem(['weapon', 'armor', 'relic'][Math.floor(Math.random() * 3)], g.levelIndex, 0.8);
      room.price = 40 + g.levelIndex * 12;
    }
    return room;
  }

  function isMainLevel(lv) {
    if (!lv || !lv.def || typeof LEVELS === 'undefined') return false;
    for (const d of LEVELS) if (d.name === lv.def.name) return true;
    return false;
  }

  // ------------------------------------------------------------- the room
  function roomLevel(g) {
    const groundY = 300;
    const width = 760;
    const floor = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      { x: width + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: ROOM,
        sky: ['#1a1410', '#2a2018'],
        far: '#241c14', mid: '#2e241a',
        stone: '#5a4a38', stoneDark: '#332a20', top: '#a89070',
        accent: '#e8bd63'
      },
      width, arenaStart: width + 999, arenaW: 0, groundY,
      plats, grounds: [floor], deco: [],
      spawn: { x: 150, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      // a room has no campaign gate: the way out is its own door at EXIT_X
      gate: { x: -4000, y: groundY - 78 },
      gateOpen: false,
      boss: null,
      secretExit: { x: 54, y: groundY - 78 }
    };
  }

  function enterSecret(g, which) {
    if (inRoom || !g || !g.run || !g.player || !g.level) return false;
    if (window.__secret && window.__secret.disabled) return false;
    // the game passes nothing and the door under the knight is used; the dev
    // hook names a door (or the first one) so a test can open a room anywhere
    const door = which || doorAt(g);
    if (!door) return false;
    const p = g.player;
    door.used = true;
    // come out exactly where you stepped in, not at the crack
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      safeX: p.safeX, safeY: p.safeY, hp: p.hp, mp: p.mp, stam: p.stam, door
    };
    const lv = roomLevel(g);
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';

    if (!door.room || !door.room.made) door.room = makeRoom(g);
    roomRef = door.room;
    npc = roomRef.npc;
    chest = roomRef.chest;
    stock = roomRef.stock;
    price = roomRef.price;
    advice = roomRef.advice;
    hint = 0;
    inRoom = true;
    banner('A HIDDEN ROOM', npc.name.toUpperCase() + ' IS HERE  ·  THE OUT DOOR IS BEHIND YOU', '#e8bd63');
    say('level');
    return true;
  }

  function leaveSecret(g) {
    if (!inRoom) return false;
    const s = back;
    inRoom = false;
    back = null;
    roomRef = null;
    npc = null;
    chest = null;
    stock = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = s.enemies;
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      p.dead = false;
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      p.t = 0;
      p.safeX = (typeof s.safeX === 'number') ? s.safeX : p.x;
      p.safeY = (typeof s.safeY === 'number') ? s.safeY : p.y;
      g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
      camFix = g.cam.x;      // the frame would smooth it away: set it again after
    }
    p.iframes = 1.4;
    g.shake = 0;
    g.mode = 'play';
    banner('BACK IN THE PASSAGE', 'THE CRACK CLOSES BEHIND YOU', '#e8bd63');
    say('miss');
    return true;
  }

  // ------------------------------------------------------------- the room acts
  function giveItem(g, it, why) {
    if (!it) return;
    g.run.inventory.push(it);
    refreshStats();
    banner(why, it.name.toUpperCase() + '  ·  ' + itemDesc(it), '#e8bd63');
    spark(g, g.player.x + 8, g.player.y + 8, 18, '#ffd76a', 130, 0.7);
    say('pickup');
  }

  function talk(g) {
    if (!npc) return false;
    const p = g.player;
    if (npc.role === 'advice') {
      if (npc.id === 'hermit') {
        p.hp = p.maxHp;
        p.mp = p.maxMp;
        p.stam = p.maxStam;
        g.run.flasks = g.run.maxFlasks;
        banner('THE HERMIT SPEAKS', advice, '#e8bd63');
        spark(g, p.x + 8, p.y + 8, 16, '#9fe8c8', 110, 0.6);
        say('pickup');
      } else {
        if (!npc.talked) {
          npc.talked = true;
          const gold = 12 + g.levelIndex * 3;
          g.run.gold += gold;
          banner('THE CHILD SPEAKS', advice, '#e8bd63');
          floatText(g, p.x + 8, p.y - 10, '+' + gold + 'g', '#ffd76a', 8);
          say('pickup');
        } else {
          banner('THE CHILD', advice, '#e8bd63');
          say('swing');
        }
      }
      return true;
    }
    if (npc.role === 'gift') {
      if (!npc.talked) {
        npc.talked = true;
        giveItem(g, makeItem(['weapon', 'armor', 'relic'][Math.floor(Math.random() * 3)], g.levelIndex, 0.9), 'THE KNIGHT GIVES YOU THIS');
      } else {
        banner('THE LOST KNIGHT', 'TAKE IT. I HAVE NO USE FOR IT NOW.', '#e8bd63');
        say('swing');
      }
      return true;
    }
    if (npc.role === 'shop') {
      if (npc.sold) {
        banner('THE MERCHANT', 'THAT WAS MY LAST ONE. SAFE ROADS.', '#e8bd63');
        say('swing');
        return true;
      }
      if (g.run.gold < price) {
        banner('THE MERCHANT', 'THAT COSTS ' + price + ' GOLD. COME BACK RICHER.', '#d38b7c');
        say('miss');
        return true;
      }
      g.run.gold -= price;
      npc.sold = true;
      const it = stock;
      stock = null;
      if (roomRef) roomRef.stock = null;
      giveItem(g, it, 'BOUGHT FOR ' + price + ' GOLD');
      return true;
    }
    return false;
  }

  function openRoomChest(g) {
    if (!chest || chest.opened) return false;
    chest.opened = true;
    const kind = ['weapon', 'armor', 'relic'][Math.floor(Math.random() * 3)];
    // a secret chest never holds junk
    let it = makeItem(kind, g.levelIndex, 1.6);
    for (let i = 0; i < 6 && it.rarity < 2; i++) it = makeItem(kind, g.levelIndex, 1.6);
    giveItem(g, it, 'THE CHEST HOLDS SOMETHING GOOD');
    return true;
  }

  // ------------------------------------------------------------- art
  function drawDoor(g) {
    const list = g.level.secretDoors || (g.level.secretDoor ? [g.level.secretDoor] : []);
    const y = g.level.groundY;
    for (const d of list) {
      if (!d) continue;
      const x = Math.round(d.x - g.cam.x);
      if (x < -60 || x > W + 60) continue;
      // a crack in the wall, easy to miss
      rect(x - 14, y - 54, 28, 54, '#0c0d12');
      rect(x - 12, y - 52, 24, 52, '#15161d');
      rect(x - 2, y - 50, 2, 50, '#2a2c38');
      rect(x - 8, y - 40, 2, 12, '#2a2c38');
      rect(x + 5, y - 34, 2, 16, '#2a2c38');
      // a room already visited still glows: it can be entered again
      ctx.globalAlpha = 0.35 + Math.sin(g.time * 2.4 + d.x) * 0.15;
      rect(x - 1, y - 46, 2, 40, '#e8bd63');
      ctx.globalAlpha = 1;
      rect(x - 16, y - 58, 32, 4, '#3a3d4a');
      if (d.used) {
        ctx.globalAlpha = 0.20;
        rect(x - 14, y - 54, 28, 54, '#e8bd63');
        ctx.globalAlpha = 1;
      }
    }
  }

  // the way out of the room: a lit door in the left wall
  function drawExit(g) {
    const ex = (g.level.secretExit && g.level.secretExit.x) || 54;
    const x = Math.round(ex - g.cam.x);
    const y = g.level.groundY;
    rect(x - 26, y - 74, 52, 74, '#2a2018');
    rect(x - 22, y - 70, 44, 70, '#4a3520');
    rect(x - 22, y - 70, 44, 5, '#6a4c2c');
    rect(x - 1, y - 66, 2, 62, '#2a2018');
    // a lit gap under the door
    ctx.globalAlpha = 0.35 + Math.sin(g.time * 3) * 0.12;
    rect(x - 20, y - 8, 40, 4, '#ffd76a');
    ctx.globalAlpha = 1;
    // the sign over it
    rect(x - 30, y - 92, 60, 14, '#3a2c1c');
    text('OUT', x, y - 88, 7, '#ffd76a', 'center');
  }

  function drawRoomBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#241c14');
    grd.addColorStop(0.6, '#2e241a');
    grd.addColorStop(1, '#14100b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // stone blocks
    for (let y = 40; y < 260; y += 26) {
      for (let x = -20; x < W + 40; x += 52) {
        const off = (y / 26) % 2 ? 26 : 0;
        rect(x + off, y, 48, 22, '#3a2f24');
        rect(x + off, y, 48, 2, '#4a3c2c');
      }
    }

    // torches
    for (const tx of [150, 610]) {
      const x = Math.round(tx - g.cam.x * 0.9);
      rect(x, 150, 4, 26, '#4a3c2c');
      const f = 3 + Math.sin(g.time * 9 + tx) * 1.5;
      ctx.globalAlpha = 0.9;
      rect(x - 2, 140 - f, 8, 10 + f, '#ffb347');
      rect(x, 142 - f, 4, 6 + f, '#ffe9a8');
      ctx.globalAlpha = 0.10;
      rect(x - 40, 120, 84, 90, '#ffb347');
      ctx.globalAlpha = 1;
    }

    // rug
    rect(220, g.level.groundY - 4, 320, 4, '#6a2a2a');
    rect(230, g.level.groundY - 6, 300, 2, '#8a3a3a');

    // shelf with jars
    rect(660, 190, 70, 6, '#4a3c2c');
    for (let i = 0; i < 4; i++) {
      rect(666 + i * 16, 178, 10, 12, i % 2 ? '#5a7a4a' : '#7a5a3a');
      rect(668 + i * 16, 174, 6, 4, '#8a9a6a');
    }
  }

  function drawNpc(g) {
    if (!npc) return;
    const x = Math.round(npc.x - g.cam.x);
    const y = g.level.groundY;
    const bob = Math.round(Math.sin(g.time * 2.2) * 1);
    if (npc.id === 'hermit') {
      rect(x - 8, y - 34 + bob, 18, 34, '#4a3a2a');
      rect(x - 10, y - 40 + bob, 22, 10, '#5a4632');
      rect(x - 4, y - 32 + bob, 10, 8, '#1a1410');
      rect(x - 2, y - 30 + bob, 2, 2, '#ffd76a');
      rect(x + 2, y - 30 + bob, 2, 2, '#ffd76a');
      rect(x + 12, y - 46 + bob, 3, 46, '#6a5236');
      rect(x + 10, y - 50 + bob, 7, 6, '#8a6a3a');
    } else if (npc.id === 'merchant') {
      rect(x - 10, y - 30 + bob, 22, 30, '#2f5a3a');
      rect(x - 12, y - 34 + bob, 26, 8, '#3f7a4a');
      rect(x - 6, y - 44 + bob, 14, 12, '#e0b088');
      rect(x - 10, y - 48 + bob, 22, 5, '#6a4a2a');
      rect(x - 14, y - 26 + bob, 6, 22, '#5a3a1a');
      rect(x + 10, y - 26 + bob, 6, 22, '#5a3a1a');
      rect(x + 14, y - 20 + bob, 8, 12, '#8a6a3a');
    } else if (npc.id === 'knight') {
      rect(x - 8, y - 32 + bob, 18, 32, '#8a92a8');
      rect(x - 10, y - 40 + bob, 22, 12, '#a8b0c4');
      rect(x - 4, y - 36 + bob, 10, 4, '#1a1c22');
      rect(x - 2, y - 34 + bob, 2, 2, '#9fe8c8');
      rect(x + 2, y - 34 + bob, 2, 2, '#9fe8c8');
      rect(x + 10, y - 30 + bob, 3, 30, '#c8d2e2');
      rect(x - 12, y - 26 + bob, 4, 20, '#6a7288');
    } else {
      rect(x - 5, y - 20 + bob, 12, 20, '#c85a4a');
      rect(x - 6, y - 30 + bob, 14, 12, '#e8c09a');
      rect(x - 8, y - 34 + bob, 18, 5, '#d8a03a');
      rect(x - 3, y - 26 + bob, 2, 2, '#1a1a22');
      rect(x + 2, y - 26 + bob, 2, 2, '#1a1a22');
    }
  }

  function drawRoomChest(g) {
    if (!chest) return;
    const x = Math.round(chest.x - g.cam.x);
    const y = g.level.groundY;
    rect(x - 14, y - 18, 28, 18, '#6a4a22');
    rect(x - 14, y - 22, 28, 6, chest.opened ? '#4a3418' : '#8a6420');
    rect(x - 14, y - 22, 28, 2, '#c9971f');
    rect(x - 2, y - 16, 4, 6, '#ffd76a');
    if (!chest.opened) {
      ctx.globalAlpha = 0.25 + Math.sin(g.time * 3) * 0.12;
      rect(x - 16, y - 26, 32, 4, '#ffd76a');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (inRoom) {
      drawRoomBg(g);
      drawNpc(g);
      drawRoomChest(g);
      return;
    }
    baseDrawBackground(g);
    if (g && g.level && (g.level.secretDoor || g.level.secretDoors)) drawDoor(g);
  };

  // the exit lives in the room, above the floor and behind the knight
  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!inRoom || !g || !g.level) return;
    drawExit(g);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player || g.mode !== 'play') return;
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const use = touch ? 'USE  ·  ' : 'E  ·  ';
    if (inRoom) {
      const p = g.player;
      const px = p.x + p.w / 2;
      const nearExit = px < 120;
      const nearNpc = npc && Math.abs(npc.x - px) < 34;
      const nearChest = chest && !chest.opened && Math.abs(chest.x - px) < 30;
      let s = '';
      if (nearExit) s = use + 'LEAVE';
      else if (nearNpc) {
        if (npc.role === 'shop') s = npc.sold ? use + 'TALK' : use + 'BUY ' + price + 'g';
        else s = use + 'TALK';
      } else if (nearChest) s = use + 'OPEN THE CHEST';
      if (s) text(s, 14, H - 12, 7, '#ffe6a8');
      return;
    }
    if (touch) return;
    const d = doorAt(g);
    if (d) text('E  ·  A CRACK IN THE WALL', 14, H - 12, 7, '#e8bd63');
  };

  // ------------------------------------------------------------- hooks
  function applyCamFix() {
    if (camFix !== null && GAME && GAME.player && GAME.mode === 'play') {
      GAME.cam.x = camFix;
      camFix = null;
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (hint > 0) hint -= dt;

    if (g.mode === 'play' && g.player && g.level && typeof K !== 'undefined' && K.interact()) {
      const p = g.player;
      if (inRoom) {
        if (p.x < 120) {
          leaveSecret(g);
          endFrameInput();
          baseUpdate(dt);
          applyCamFix();
          return;
        }
        if (npc && Math.abs(npc.x - (p.x + p.w / 2)) < 34) {
          talk(g);
          endFrameInput();
          baseUpdate(dt);
          applyCamFix();
          return;
        }
        if (chest && !chest.opened && Math.abs(chest.x - (p.x + p.w / 2)) < 30) {
          openRoomChest(g);
          endFrameInput();
          baseUpdate(dt);
          applyCamFix();
          return;
        }
      } else if (doorAt(g)) {
        if (enterSecret(g)) {
          endFrameInput();
          baseUpdate(dt);
          applyCamFix();
          return;
        }
      }
    }

    baseUpdate(dt);
    // put the camera exactly where it was when the knight stepped in
    applyCamFix();
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inRoom) {
      leaveSecret(game);
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  // A room is exploration, not a level: the campaign transition must never
  // fire while one is open, and never from anything that is not a campaign
  // level. Every hidden room, now and later, goes through this door.
  const baseNextLevel = nextLevel;
  nextLevel = function (g) {
    const game = g || GAME;
    if (!game) return false;
    if (inRoom) {
      banner('A HIDDEN ROOM', 'THE WAY OUT IS THE DOOR BEHIND YOU', '#e8bd63');
      return false;
    }
    return baseNextLevel(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inRoom = false;
    back = null;
    roomRef = null;
    npc = null;
    chest = null;
    stock = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.level || !g.level.def) return;
    if (window.__secret && window.__secret.disabled) return;
    if (!isMainLevel(g.level)) return;
    // the same level keeps the same doors and the same spent rooms
    if (g.run && g.run.secretMap && g.run.secretMap[g.levelIndex]) {
      attachDoors(g, g.run.secretMap[g.levelIndex]);
      return;
    }
    // a level that was searched once is not searched again in the same run:
    // a reload changes neither the cracks nor their odds
    if (g.run && g.run.secretRolled && g.run.secretRolled[g.levelIndex]) return;
    if (window.__rift && window.__rift.active) return;
    if (window.__past && window.__past.active) return;
    if (window.__hunter && window.__hunter.active) return;
    if (window.__pirates && window.__pirates.active) return;
    if (window.__hell && window.__hell.active) return;
    if (window.__dragon && window.__dragon.active) return;
    if (window.__ufo && window.__ufo.active) return;
    if (window.__sea && window.__sea.active) return;
    if (window.__gb && window.__gb.active) return;
    if (window.__valhalla && window.__valhalla.stage) return;
    if (g.run) {
      if (!g.run.secretRolled) g.run.secretRolled = {};
      g.run.secretRolled[g.levelIndex] = true;
    }
    if (Math.random() >= CHANCE) return;
    const doors = placeDoors(g.level);
    if (!doors.length) return;
    if (g.run) {
      if (!g.run.secretMap) g.run.secretMap = {};
      g.run.secretMap[g.levelIndex] = doors;
    }
    attachDoors(g, doors);
  };

  window.__secret = {
    get chance() { return CHANCE; },
    get active() { return inRoom; },
    get npc() { return npc ? { id: npc.id, name: npc.name, role: npc.role, sold: npc.sold } : null; },
    get chest() { return chest ? { opened: chest.opened } : null; },
    get price() { return price; },
    get door() { return GAME.level && GAME.level.secretDoor ? GAME.level.secretDoor.x : null; },
    get doors() {
      const lv = GAME.level;
      if (!lv) return [];
      const list = lv.secretDoors || (lv.secretDoor ? [lv.secretDoor] : []);
      return list.map(d => ({ x: d.x, used: !!d.used, made: !!(d.room && d.room.made) }));
    },
    get back() {
      return back ? { index: back.index, x: back.x, y: back.y, cam: back.cam, level: back.level && back.level.def && back.level.def.name } : null;
    },
    get advice() { return advice; },
    enter: (which) => enterSecret(GAME, which || doorList(GAME)[0] || null),
    leave: () => leaveSecret(GAME),
    talk: () => talk(GAME),
    open: () => openRoomChest(GAME),
    addDoor: (x) => {
      const g = GAME;
      if (!g || !g.level || inRoom) return false;
      const d = { x: x || (g.player.x - 10), y: g.level.groundY, used: false, room: null };
      const list = g.level.secretDoors ? g.level.secretDoors.slice() : (g.level.secretDoor ? [g.level.secretDoor] : []);
      list.push(d);
      g.level.secretDoors = list;
      if (!g.level.secretDoor) g.level.secretDoor = d;
      if (g.run) {
        if (!g.run.secretMap) g.run.secretMap = {};
        g.run.secretMap[g.levelIndex] = list;
      }
      return true;
    }
  };
})();
