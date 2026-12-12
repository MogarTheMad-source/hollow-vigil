/* Hollow Vigil: the Bride's Revenge.
   A secret, optional questline. One run in a hundred, Beatrix Kiddo finds the
   knight and asks for help against the Deadly Viper Assassination Squad. Each
   viper is its own arena. After every win the player chooses: continue the hunt
   or return to the main game. Progress lives in the run (g.run.bride), so the
   quest survives a save and a load, and nobody has to repeat a fight.
   Beating Bill gives two things, once: Beatrix as a companion and her katana. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof createBoss !== 'function') return;
  if (typeof damageEnemy !== 'function' || typeof damageBoss !== 'function') return;

  const CHANCE = 0.01;          // discovery roll: once per run
  const RESUME = 0.01;          // each level load while the hunt is unfinished
  const WAIT = 1.3;             // seconds after a viper falls
  const COMPANION_STORE = 'hv-bride-v1';

  // ---------------------------------------------------------------- the vipers
  const VIPERS = [
    {
      id: 'vernita', name: 'Vernita Green', ai: 'duelist',
      hp: 340, dmg: 15, w: 44, h: 62,
      title: 'VERNITA GREEN', sub: 'THE FIRST VIPER  ·  A HOUSE IN THE SUBURBS',
      suit: '#3e6b48', hair: '#3a2418', accent: '#e8bd63',
      sky: ['#1a1016', '#3a2028'], far: '#241820', mid: '#332228',
      stone: '#4a3a34', stoneDark: '#2a201c', top: '#8a6a4a',
      deco: { type: 'house', count: 3 }
    },
    {
      id: 'oren', name: 'O-Ren Ishii', ai: 'duelist',
      hp: 520, dmg: 19, w: 44, h: 62,
      title: 'O-REN ISHII', sub: 'THE SECOND VIPER  ·  THE HOUSE OF BLUE LEAVES',
      suit: '#d8d2e0', hair: '#141018', accent: '#9aa8ff',
      sky: ['#070c18', '#1e2a44'], far: '#101a2c', mid: '#1a2740',
      stone: '#7a8496', stoneDark: '#3a4254', top: '#c8d4e6',
      deco: { type: 'lantern', count: 4 }
    },
    {
      id: 'budd', name: 'Budd', ai: 'brute',
      hp: 640, dmg: 23, w: 48, h: 64,
      title: 'BUDD', sub: 'THE THIRD VIPER  ·  A TRAILER IN THE DESERT',
      suit: '#5a4a3a', hair: '#6a5a3a', accent: '#c8a04a',
      sky: ['#1c1206', '#4a2c0c'], far: '#2a1a08', mid: '#3a2610',
      stone: '#5a4630', stoneDark: '#2e2214', top: '#a88448',
      deco: { type: 'cactus', count: 3 }
    },
    {
      id: 'elle', name: 'Elle Driver', ai: 'duelist',
      hp: 760, dmg: 26, w: 44, h: 62,
      title: 'ELLE DRIVER', sub: 'THE FOURTH VIPER  ·  THE HOSPITAL WING',
      suit: '#d8d8dc', hair: '#e0d090', accent: '#ff6a6a',
      sky: ['#08121a', '#22404c'], far: '#122630', mid: '#1a3440',
      stone: '#9aa8b0', stoneDark: '#46545c', top: '#d8e6ec',
      deco: { type: 'lamp', count: 4 }
    },
    {
      id: 'bill', name: 'Bill', ai: 'lord',
      hp: 1150, dmg: 30, w: 50, h: 66,
      title: 'BILL', sub: 'THE LAST VIPER  ·  THE HOUSE OF BILL',
      suit: '#e8e4dc', hair: '#20180f', accent: '#ffd76a',
      sky: ['#0a140c', '#20381e'], far: '#12200f', mid: '#1a3018',
      stone: '#5a6a4a', stoneDark: '#2c3624', top: '#a8c088',
      deco: { type: 'tree', count: 4 }
    }
  ];

  // ---------------------------------------------------------------- state
  let inQuest = false;         // true while a viper arena is loaded
  let back = null;             // the level we will return to
  let offer = null;            // { kind: 'meet' | 'choice' | 'end', choice }
  let ally = null;             // Beatrix, following in normal play
  let quest = null;            // { wait, t } after a viper falls

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ffd76a' };
  }

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* ignore */ }
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) {
        window.__journal.record(id);
      }
    } catch (e) { /* the journal is optional */ }
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function readCompanion() {
    const s = store();
    if (!s) return false;
    try { return s.getItem(COMPANION_STORE) === '1'; } catch (e) { return false; }
  }

  function setCompanion(v) {
    const s = store();
    if (!s) return;
    try { s.setItem(COMPANION_STORE, v ? '1' : '0'); } catch (e) { /* private mode */ }
  }

  // the quest record lives in the run: save.js stores the whole run
  function record(g) {
    if (!g || !g.run) return null;
    if (!g.run.bride) {
      g.run.bride = {
        met: false,
        stage: 0,          // index of the next viper (0..4), 5 when Bill is down
        done: false,
        plan: null         // { hit, at, fired } for the first discovery
      };
    }
    const q = g.run.bride;
    if (typeof q.stage !== 'number') q.stage = 0;
    if (typeof q.done !== 'boolean') q.done = false;
    if (typeof q.met !== 'boolean') q.met = false;
    return q;
  }

  function stageBoss(i) {
    const v = VIPERS[clamp(i, 0, VIPERS.length - 1)];
    return {
      name: v.name, ai: v.ai, color: v.accent,
      hp: v.hp, dmg: v.dmg, w: v.w, h: v.h,
      x: 720 + 300, y: 300 - v.h
    };
  }

  // ---------------------------------------------------------------- arenas
  function arena(i) {
    const v = VIPERS[clamp(i, 0, VIPERS.length - 1)];
    const groundY = 300;
    const width = 1500;
    const arenaStart = 720;
    const ground = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }, ground];
    const steps = [
      { x: 170, y: 262, w: 96, h: 14, oneway: true },
      { x: 320, y: 236, w: 90, h: 14, oneway: true },
      { x: 470, y: 266, w: 104, h: 14, oneway: true },
      { x: 610, y: 238, w: 90, h: 14, oneway: true },
      { x: 880, y: 258, w: 110, h: 14, oneway: true },
      { x: 1080, y: 232, w: 96, h: 14, oneway: true },
      { x: 1270, y: 258, w: 104, h: 14, oneway: true }
    ];
    for (const s of steps) plats.push(s);
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

    const deco = [];
    for (let k = 0; k < v.deco.count; k++) {
      deco.push({ x: 120 + k * 380 + (k % 2) * 40, type: v.deco.type, h: 140 + k * 12, w: 24 + (k % 2) * 8 });
    }

    return {
      index: back ? back.index : GAME.levelIndex,
      width, arenaStart, arenaW: width - arenaStart, groundY, plats, grounds: [ground], deco,
      def: {
        name: v.sub, accent: v.accent, vip: v.id,
        sky: v.sky, far: v.far, mid: v.mid,
        stone: v.stone, stoneDark: v.stoneDark, top: v.top
      },
      spawn: { x: 56, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: stageBoss(i)
    };
  }

  function goons(lv, i) {
    const list = [];
    const spots = [300, 420, 520, 610, 660];
    const count = 3 + (i > 1 ? 1 : 0) + (i > 3 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const e = createEnemy(k % 3 === 2 ? 'brute' : 'husk', spots[k % spots.length], lv.groundY, GAME.levelIndex);
      e.goon = true;
      e.w = 18;
      e.h = 30;
      e.x = spots[k % spots.length];
      e.y = lv.groundY - 30;
      e.hp = Math.round(e.hp * (1.2 + i * 0.25));
      e.maxHp = e.hp;
      e.dmg = Math.round(e.dmg * 1.3);
      e.gold = 10;
      e.color = k % 2 === 0 ? '#22262e' : '#3a3038';
      e.accent = VIPERS[clamp(i, 0, 4)].accent;
      list.push(e);
    }
    return list;
  }

  function loadArena(g, i) {
    const lv = arena(i);
    g.level = lv;
    g.levelIndex = back ? back.index : g.levelIndex;
    g.enemies = goons(lv, i);
    g.projectiles = [];
    g.particles = [];
    g.boss = createBoss(lv.boss, g.levelIndex);
    g.boss.vip = i;
    g.boss.vipId = VIPERS[i].id;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 1.6;
    const p = g.player;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.4;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    setBody('play');
    inQuest = true;
    quest = null;
    ally = null;

    const v = VIPERS[i];
    banner(v.title, v.sub, v.accent);
    say('boss');
  }

  // ---------------------------------------------------------------- return
  function wakeUp(g, fell) {
    if (!back) return;
    const s = back;
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss && !s.boss.dead ? s.boss : null;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies.filter(e => !e.dead);
    g.projectiles = [];
    g.particles = [];
    g.corpses = s.corpses;

    p.dead = false;
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.5;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    g.shake = 0;
    g.fogActive = false;
    g.bossIntro = 0;
    g.mode = 'play';
    setBody('play');

    inQuest = false;
    back = null;
    quest = null;
    offer = null;

    const q = record(g);
    if (fell) {
      banner('YOU FALL IN THE FIGHT', 'NOTHING IS LOST  ·  SHE WILL FIND YOU AGAIN', '#ff8a6a');
      return;
    }
    if (q && q.done) {
      banner('THE HUNT IS OVER', 'BEATRIX RIDES WITH YOU  ·  HER KATANA IS YOURS', '#ffd76a');
    } else if (q && q.stage > 0) {
      banner('BACK ON THE ROAD', 'THE HUNT WAITS  ·  SHE KNOWS WHERE TO FIND YOU', '#e8bd63');
    } else {
      banner('BACK ON THE ROAD', 'THE OFFER STAYS OPEN', '#e8bd63');
    }
  }

  // ---------------------------------------------------------------- rewards
  function brideKatanaItem() {
    return {
      uid: 900002, kind: 'weapon', rarity: 4, base: 'katana',
      name: "Beatrix's Katana", dmg: 34, spd: 1.24, reach: 1.14, beatrix: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'beatrix', kind: 'weapon', name: "Beatrix's Katana", source: 'THE BRIDE QUEST',
    desc: 'Sharp, light, and very rude to armour. The prize of the five vipers.', make: brideKatanaItem
  });

  function giveKatana(g) {
    if (!g || !g.run) return null;
    for (const it of g.run.inventory) if (it && it.beatrix) return it;
    const w = brideKatanaItem();
    g.run.inventory.push(w);
    g.run.equipped.weapon = w;
    try { refreshStats(); } catch (e) { /* ignore */ }
    return w;
  }

  function finishQuest(g) {
    const q = record(g);
    q.done = true;
    q.stage = 5;
    giveKatana(g);
    setCompanion(true);
    ally = null;
    note('bride-bill');
    note('bride-katana');
    note('bride-companion');
    note('bride-done');
    offer = { kind: 'end', choice: 0 };
    g.mode = 'bride';
    setBody('bride');
    say('chest');
  }

  // ---------------------------------------------------------------- offers
  function offers(kind) {
    if (kind === 'meet') {
      return [
        { id: 'help', label: 'HELP HER', note: 'FIVE NAMES  ·  YOU CAN LEAVE AFTER EACH ONE' },
        { id: 'later', label: 'WALK AWAY', note: 'SHE WILL FIND YOU AGAIN' }
      ];
    }
    if (kind === 'resume') {
      return [
        { id: 'help', label: 'RESUME THE HUNT', note: 'PICK UP WHERE YOU STOPPED' },
        { id: 'later', label: 'NOT NOW', note: 'YOUR PROGRESS IS KEPT' }
      ];
    }
    if (kind === 'end') {
      return [
        { id: 'home', label: 'RETURN TO HOLLOW VIGIL', note: 'BOTH GIFTS ARE YOURS' }
      ];
    }
    return [
      { id: 'next', label: 'CONTINUE THE HUNT', note: 'THE NEXT VIPER WAITS' },
      { id: 'home', label: 'RETURN TO HOLLOW VIGIL', note: 'YOUR PROGRESS IS KEPT' }
    ];
  }

  function openOffer(g, kind) {
    offer = { kind, choice: 0 };
    g.mode = 'bride';
    setBody('bride');
    say(kind === 'meet' ? 'cast' : 'swing');
  }

  function meet(g) {
    const q = record(g);
    if (!q || q.met || q.done) return false;
    q.met = true;
    note('bride-meet');
    openOffer(g, 'meet');
    return true;
  }

  function resume(g) {
    const q = record(g);
    if (!q || !q.met || q.done) return false;
    openOffer(g, 'resume');
    return true;
  }

  function snapshot(g) {
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, enemies: g.enemies, boss: g.boss,
      bossDefeated: g.bossDefeated, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
  }

  function startStage(g) {
    const q = record(g);
    if (!q || q.done) return false;
    if (!inQuest) snapshot(g);
    offer = null;
    loadArena(g, clamp(q.stage, 0, 4));
    return true;
  }

  // ---------------------------------------------------------------- hooks
  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    const which = (g && b && g.boss === b && b.vip !== undefined) ? b.vip : null;
    const keepIndex = g ? g.levelIndex : 0;
    if (which !== null) g.levelIndex = -1;            // no keeper in an arena
    baseBossDie(g, b);
    if (which !== null) g.levelIndex = keepIndex;

    if (which === null || !inQuest) return;
    const q = record(g);
    if (!q) return;

    const id = VIPERS[which].id;
    note('bride-' + id);
    q.stage = which + 1;

    if (which >= 4) {
      finishQuest(g);
      return;
    }
    note('bride-defeated-' + id);
    quest = { wait: WAIT, t: 0 };
    for (const e of g.enemies) e.dead = true;
    banner(VIPERS[which].title + ' IS DEAD', 'CHOOSE: THE HUNT OR THE ROAD HOME', VIPERS[which].accent);
    say('bossdie');
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    if (inQuest) {
      // a fall in an arena costs nothing: you wake where you were taken
      wakeUp(g, true);
      return;
    }
    basePlayerDie(g);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inQuest = false;
    back = null;
    offer = null;
    quest = null;
    ally = null;
    baseLoadLevel(i, fresh);

    const g = GAME;
    if (!g || !g.run || !g.player || g.mode !== 'play') return;
    if (window.__bride && window.__bride.disabled) return;

    const q = record(g);
    if (!q) return;

    const busy = () => {
      if (window.__pirates && window.__pirates.active) return true;
      if (window.__rift && window.__rift.active) return true;
      if (window.__past && window.__past.active) return true;
      if (window.__hunter && window.__hunter.active) return true;
      if (window.__valhalla && window.__valhalla.stage) return true;
      if (window.__hell && window.__hell.active) return true;
      if (window.__dragon && window.__dragon.active) return true;
      return false;
    };

    if (!q.met) {
      if (!q.plan) {
        q.plan = {
          hit: Math.random() < ngChance(CHANCE),
          at: 1 + Math.floor(Math.random() * 12),
          fired: false
        };
      }
      if (!q.plan.hit || q.plan.fired) return;
      if (i !== q.plan.at) return;
      if (busy()) { q.plan.at = i + 1; return; }
      q.plan.fired = true;
      meet(g);
      return;
    }

    if (q.done) return;
    // the hunt is open: she may find you again on the road
    if (Math.random() >= RESUME) return;
    if (busy()) return;
    resume(g);
  };

  // ---------------------------------------------------------------- companion
  function spawnAlly(g) {
    const p = g.player;
    ally = { x: p.x - 22, y: p.y, cool: 0.6, atk: 0, face: 1, wind: 0, hitDone: true, target: null };
    return ally;
  }

  function updateAlly(g, dt) {
    const wanted = !!(window.__summon ? window.__summon.allows('beatrix') : true);
    if (inQuest || !readCompanion() || !wanted) { ally = null; return; }
    if (!g || !g.player || g.mode !== 'play') return;
    if (!ally) spawnAlly(g);
    const p = g.player;
    const a = ally;
    if (!p) { ally = null; return; }
    a.atk = Math.max(0, a.atk - dt);
    a.cool -= dt;
    const side = p.face >= 0 ? -1 : 1;
    const tx = p.x + side * 26;
    a.x += (tx - a.x) * Math.min(1, dt * 4);
    a.y += ((p.y + 2) - a.y) * Math.min(1, dt * 6);
    a.face = p.face;

    // the blade lands on its frame, not on the key press
    if (a.wind > 0) {
      a.wind -= dt;
      if (a.wind <= 0 && a.target && !a.hitDone) {
        a.hitDone = true;
        const t = a.target;
        if (t.dead) { a.target = null; }
        else {
          const dmg = 11 + g.levelIndex * 2;
          if (t === g.boss) damageBoss(g, t, dmg, a.x + 8, false);
          else damageEnemy(g, t, dmg, a.x + 8, false);
          spark(g, t.x + t.w / 2, t.y + t.h / 2, 7, '#ffe6a8', 100, 0.28);
          say('hit');
        }
      }
      if (a.wind > 0) return;
    }
    if (a.cool > 0) return;
    let best = null;
    let bd = 1e9;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const dist = Math.abs(e.x - p.x);
      if (dist < 300 && dist < bd) { bd = dist; best = e; }
    }
    if (!best && g.boss && !g.boss.dead && Math.abs(g.boss.x - p.x) < 340) best = g.boss;
    if (!best) { a.cool = 0.3; return; }
    a.cool = 1.05;
    a.atk = 0.42;                 // the swing: wind up, cut, recover
    a.wind = 0.17;
    a.hitDone = false;
    a.target = best;
    say('swing');
  }

  // a katana leaves a white arc in the air
  const baseStartAttack = startAttack;
  startAttack = function (g, p, type) {
    const w = g && g.run && g.run.equipped.weapon;
    baseStartAttack(g, p, type);
    if (w && w.beatrix && g && g.player) {
      spark(g, p.x + p.w / 2 + (p.face >= 0 ? 14 : -14), p.y + p.h * 0.4, 5, '#fff6d0', 70, 0.18);
    }
  };

  // ---------------------------------------------------------------- update
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;

    if (g.mode === 'bride' && offer) {
      const rows = offers(offer.kind);
      const n = rows.length;
      if (just.ArrowUp || just.KeyW) { offer.choice = (offer.choice + n - 1) % n; say('swing'); }
      else if (just.ArrowDown || just.KeyS) { offer.choice = (offer.choice + 1) % n; say('swing'); }
      else if (mouse.justDown || K.confirm() || just.KeyE) {
        if (mouse.justDown) {
          const r = offerRow(offer.kind, mouse.y);
          if (r >= 0) offer.choice = r;
          else { endFrameInput(); return; }
        }
        const pickRow = rows[offer.choice];
        if (pickRow.id === 'home' || pickRow.id === 'later') {
          if (offer.kind === 'end') {
            wakeUp(g, false);
          } else if (offer.kind === 'meet' || offer.kind === 'resume') {
            offer = null;
            g.mode = 'play';
            setBody('play');
            banner('SHE NODS AND LEAVES', 'THE HUNT WAITS  ·  SHE WILL FIND YOU AGAIN', '#e8bd63');
          } else {
            wakeUp(g, false);
          }
        } else {
          startStage(g);
        }
      }
      endFrameInput();
      return;
    }

    baseUpdate(dt);

    const g2 = GAME;
    if (quest) {
      quest.t += dt;
      if (quest.t >= quest.wait) {
        quest = null;
        if (g2 && inQuest) openOffer(g2, 'choice');
      }
    }
    updateAlly(g2, dt);
  };

  // ---------------------------------------------------------------- drawing
  function drawBeatrixAt(x, y, face, atk) {
    const swinging = atk > 0;
    const k = typeof atk === 'number' && atk > 0 ? clamp(atk / 0.42, 0, 1) : 0;   // 1 = blade high
    const step = Math.sin((swinging ? 0 : 1) * 6) * 1.5;
    const suit = '#e8c02a';
    rect(x + 2, y + 12 + step, 4, 12, suit);
    rect(x + 9, y + 12 - step, 4, 12, suit);
    rect(x + 1, y + 18, 13, 2, '#1a1a1a');
    rect(x + 2, y + 4, 11, 10, suit);
    rect(x + 2, y + 4, 11, 1, '#f4d456');
    rect(x + 3, y - 2, 9, 6, '#e0bd94');
    rect(x + 2, y - 3, 11, 3, '#1a1612');
    rect(x + 10, y + 0, 2, 2, '#1a1612');
    const arm = swinging ? 8 : 3;
    rect(x + (face >= 0 ? 12 : -3), y + 6, 4, 3, '#e0bd94');
    rect(x + (face >= 0 ? 15 : -8), y + 6 - arm, 3, 10, '#c8d4e0');
    if (swinging) {
      // the katana: the blade rides high, then sweeps down through the cut
      const bx = x + (face >= 0 ? 14 : -6);
      const lift = Math.round(k * 12);
      for (let i = 0; i < 10; i++) {
        const px = bx + face * (4 + i);
        const py = y + 1 + lift - i * (k > 0.45 ? 1 : 2);
        rect(px, py, 2, 2, i > 6 ? '#ffffff' : '#d8e4f0');
      }
      ctx.globalAlpha = 0.55;
      rect(x + (face >= 0 ? 16 : -24), y + 2, 20, 2, '#ffffff');
      ctx.globalAlpha = 0.28;
      rect(x + (face >= 0 ? 18 : -28), y + 8, 22, 2, '#ffffff');
      ctx.globalAlpha = 1;
    }
    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + 7, y + 24, 12, 2, 0.3);
  }

  function drawViper(g, b) {
    const v = VIPERS[clamp(b.vip || 0, 0, 4)];
    const x = Math.round(b.x);
    const y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const suit = hurt ? '#ffffff' : v.suit;
    const hair = hurt ? '#ffffff' : v.hair;
    const skin = hurt ? '#ffffff' : '#e0bd94';
    const face = b.face >= 0 ? 1 : -1;
    const w = b.w;
    const h = b.h;
    const tell = b.state === 'tell' || b.state === 'wind' || b.state === 'intro';

    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + w / 2, y + h, w * 0.55, 3, 0.35);
    if (typeof hvGlow === 'function') hvGlow(x + w / 2, y + h / 2, w * 1.5, v.accent, b.enraged ? 0.2 : 0.1);

    ctx.save();
    ctx.translate(x + (face > 0 ? 0 : w), y);
    ctx.scale(face, 1);

    // legs
    rect(9, h - 20, 10, 20, '#22242a');
    rect(w - 19, h - 20, 10, 20, '#22242a');
    rect(7, h - 5, 13, 5, '#14161a');
    rect(w - 21, h - 5, 13, 5, '#14161a');
    // suit
    rect(6, 14, w - 12, h - 32, suit);
    rect(6, 14, w - 12, 2, 'rgba(255,255,255,0.25)');
    rect(6, h - 22, w - 12, 2, 'rgba(0,0,0,0.3)');
    rect(w / 2 - 1, 16, 2, h - 38, 'rgba(0,0,0,0.25)');
    // arms
    rect(2, 16, 6, 18, suit);
    rect(w - 8, 16, 6, 18, suit);
    // head
    rect(w / 2 - 8, 0, 16, 15, skin);
    rect(w / 2 - 8, 0, 16, 4, hair);
    rect(w / 2 - 10, -2, 20, 4, hair);
    rect(w / 2 - 6, 5, 3, 2, '#1a1612');
    rect(w / 2 + 2, 5, 3, 2, '#1a1612');
    // the katana, held low or high
    const lift = tell ? -12 : 0;
    rect(w - 4, 20 + lift, 3, 14, '#e0bd94');
    rect(w - 2, -18 + lift, 2, 42, '#c8d4e0');
    rect(w - 5, 22 + lift, 8, 2, '#6b5a3a');
    if (tell) {
      ctx.globalAlpha = 0.3;
      rect(w - 14, -24 + lift, 22, 58, v.accent);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (b.enraged && typeof hvGlow === 'function') {
      hvGlow(x + w / 2, y + h / 2, 26, '#ff4d3d', 0.18);
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.goon && e.hurt > 0) {
      const x = Math.round(e.x), y = Math.round(e.y);
      baseDrawEnemy(g, e);
      ctx.globalAlpha = 0.3;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
      return;
    }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.vip !== undefined) { drawViper(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (ally && !inQuest && g.mode === 'play') {
      drawBeatrixAt(Math.round(ally.x), Math.round(ally.y), ally.face, ally.atk > 0);
    }
    baseDrawPlayer(g, p);
  };

  // ---------------------------------------------------------------- offer art
  function offerRow(kind, y) {
    const PY = 62;
    const rows = offers(kind);
    const i = Math.floor((y - (PY + 86)) / 62);
    return i >= 0 && i < rows.length ? i : -1;
  }

  function drawOffer(g) {
    const kind = offer.kind;
    const rows = offers(kind);
    const PX = 92, PY = 62, PW = 456, PH = 236;
    const q = record(g) || { stage: 0 };

    rect(0, 0, W, H, 'rgba(6,4,2,0.78)');
    panel(PX, PY, PW, PH);
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.6)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.65)');
    }

    text("THE BRIDE'S REVENGE", PX + 22, PY + 12, 18, '#ffd76a');
    let sub = 'A SECRET OFFER';
    if (kind === 'meet') sub = 'BEATRIX KIDDO  ·  SHE HAS FIVE NAMES FOR YOU';
    else if (kind === 'resume') sub = 'THE HUNT IS STILL OPEN  ·  VIPER ' + (q.stage + 1) + ' OF 5';
    else if (kind === 'end') sub = 'BILL IS DEAD  ·  THE HUNT IS OVER';
    else sub = 'VIPER ' + clamp(q.stage, 1, 5) + ' OF 5 IS DOWN  ·  CHOOSE YOUR ROAD';
    text(sub, PX + 22, PY + 38, 7, '#d8c39a');
    rect(PX + 22, PY + 56, PW - 44, 1, 'rgba(232,189,99,0.3)');

    const RX = PX + 22, RW = PW - 44, RH = 54;
    for (let i = 0; i < rows.length; i++) {
      const y = PY + 70 + i * (RH + 8);
      const on = i === offer.choice;
      rect(RX, y, RW, RH, on ? 'rgba(232,189,99,0.14)' : 'rgba(255,255,255,0.03)');
      if (on) rect(RX, y, 3, RH, '#e8bd63');
      text((on ? '> ' : '  ') + rows[i].label, RX + 12, y + 9, 12, on ? '#ffe6b0' : '#c3cad8');
      text(rows[i].note, RX + 12, y + 30, 7, '#8b93a6');
    }

    if (kind === 'meet') {
      text('"I HAVE FIVE NAMES. I CAN DO IT ALONE."', PX + 22, PY + PH - 50, 7, '#8b93a6');
      text('SHE CANNOT. OBVIOUSLY.', PX + 22, PY + PH - 38, 7, '#c8a04a');
    }
    text(TOUCH_UI ? 'TAP TO CHOOSE' : 'UP / DOWN PICK  ·  ENTER CHOOSE',
      PX + PW / 2, PY + PH - 16, 7, '#7b8497', 'center');
  }

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g) return;
    if (g.mode === 'bride' && offer) { drawOffer(g); return; }
    if (g.mode === 'play' && inQuest && g.boss && !g.boss.dead && g.boss.vip !== undefined) {
      const v = VIPERS[clamp(g.boss.vip, 0, 4)];
      text('VIPER ' + (g.boss.vip + 1) + ' OF 5  ·  ' + v.title, W / 2, 26, 7, v.accent, 'center');
      return;
    }
    if (g.mode !== 'play' || g.player.dead) return;
    if (readCompanion() && !inQuest && typeof TOUCH_UI !== 'undefined' && !TOUCH_UI) {
      text('BEATRIX FIGHTS BESIDE YOU', W - 14, 70, 6, '#c8a04a', 'right');
    }
  };

  // ---------------------------------------------------------------- reset
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    inQuest = false;
    back = null;
    offer = null;
    quest = null;
    ally = null;
    baseStartNewGame();
    const q = record(GAME);
    if (q && !q.met) {
      q.plan = { hit: Math.random() < ngChance(CHANCE), at: 1 + Math.floor(Math.random() * 12), fired: false };
      q.stage = 0;
    }
  };

  window.__bride = {
    chance: CHANCE,
    resume: RESUME,
    vipers: VIPERS.map(v => ({ id: v.id, name: v.name })),
    get met() { return !!(GAME.run && GAME.run.bride && GAME.run.bride.met); },
    get stage() { return (GAME.run && GAME.run.bride && GAME.run.bride.stage) || 0; },
    get done() { return !!(GAME.run && GAME.run.bride && GAME.run.bride.done); },
    get active() { return inQuest; },
    get offer() { return offer ? { kind: offer.kind, choice: offer.choice } : null; },
    get ally() { return ally; },
    get companion() { return readCompanion(); },
    spawn: () => {
      if (!ally && GAME.player && GAME.level) spawnAlly(GAME);
      if (ally && GAME.run) GAME.run.pal = 'beatrix';
      return ally;
    },
    dismiss: () => { ally = null; return true; },
    get katana() { return !!(GAME.run && GAME.run.inventory && GAME.run.inventory.some(it => it && it.beatrix)); },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    meet: () => meet(GAME),
    resume: () => resume(GAME),
    enter: () => startStage(GAME),
    choose: (i) => { if (offer) offer.choice = i; },
    leave: () => wakeUp(GAME, false),
    setCompanion: (v) => setCompanion(!!v),
    giveKatana: () => giveKatana(GAME),
    reset: () => {
      if (GAME.run) GAME.run.bride = null;
      inQuest = false; back = null; offer = null; quest = null; ally = null;
    }
  };
})();
