/* Hollow Vigil: the hoard chest.
   Three chests in a hundred are a trap: the lid opens and the knight falls into
   a world of gold. Goblins guard the piles; the hoard dragon guards the rest.
   Cut the dragon to half his health and he throws the knight back out, but he
   remembers. From then on he is a friend: R calls him once per level to fight
   at your side, and the next chest that pulls you in is peaceful. Once the
   dragon is confirmed in the summons book, the event is complete for that
   player and the chest stops rolling for it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof openChest !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const CHANCE = 0.03;      // three chests in one hundred
  const SWAP_AT = 0.5;      // the dragon throws you out at half health
  const EJECT_WAIT = 1.6;   // seconds of roar before the throw
  const SUMMON_TIME = 20;   // seconds the friend fights
  const FRIEND_STORE = 'hv-dragon-v1';
  const DONE_STORE = 'hv-dragon-done-v1';   // per save slot, by player number

  let inHoard = false;      // inside the chest world
  let back = null;          // where the knight opened the chest
  let eject = null;         // { t, boss } while the dragon roars
  let ally = null;          // the summoned friend
  let summonUsed = false;   // one summon per level
  let friend = readFriend();

  // the dragon is a friend of one save slot, not of the whole browser
  function slotNo() {
    try {
      const sv = window.__save;
      return (sv && sv.active) ? (sv.active() | 0) : 0;
    } catch (e) { return 0; }
  }

  function friendKey() { return FRIEND_STORE + '-s' + slotNo(); }
  function doneKey() { return DONE_STORE + '-s' + slotNo(); }

  // true only when this slot's book already holds the dragon page
  function bookHasDragon() {
    try {
      const j = window.__journal;
      return !!(j && j.has && j.has('dragon'));
    } catch (e) { return false; }
  }

  function readFriend() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const own = localStorage.getItem(friendKey());
      if (own === '1') return true;
      if (own === '0') return false;
      // an older build kept one flag for the whole browser: it only carries
      // over into a slot that has already met the dragon
      if (localStorage.getItem(FRIEND_STORE) === '1' && bookHasDragon()) {
        localStorage.setItem(friendKey(), '1');
        return true;
      }
      return false;
    } catch (e) { return false; }
  }

  // a slot change happens without a page reload, so look again when the key moves
  let seenKey = null;
  function syncFriend() {
    const k = friendKey();
    if (k !== seenKey) { seenKey = k; friend = readFriend(); }
    return friend;
  }

  function setFriend(v) {
    friend = !!v;
    seenKey = friendKey();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(friendKey(), friend ? '1' : '0');
        localStorage.setItem(FRIEND_STORE, friend ? '1' : '0');
      }
    } catch (e) { /* private mode */ }
  }

  // ---------------------------------------------------------------- completion
  // A saved completion belongs to one player in one save slot. The dragon is
  // only ever in Player 1's summons book, so a co-op partner is never marked
  // complete just because Player 1 finished the fight.
  let doneBy = {};
  let seenDoneKey = null;
  let hoardWho = 1;             // the player who opened this chest

  function readDone() {
    const out = {};
    try {
      if (typeof localStorage === 'undefined') return out;
      const raw = localStorage.getItem(doneKey());
      const d = raw ? JSON.parse(raw) : null;
      if (d && typeof d === 'object') {
        for (const w of [1, 2, 3, 4]) if (d[w] === true || d[String(w)] === true) out[w] = true;
      }
    } catch (e) { /* broken record: no completion is safer than a false one */ }
    return out;
  }

  function syncDone() {
    const k = doneKey();
    if (k !== seenDoneKey) { seenDoneKey = k; doneBy = readDone(); }
    return doneBy;
  }

  function isDone(who) {
    syncDone();
    return !!doneBy[clamp(who | 0, 1, 4)];
  }

  function markDone(who) {
    syncDone();
    const w = clamp(who | 0, 1, 4);
    if (doneBy[w]) return false;             // never register the same reward twice
    const next = Object.assign({}, doneBy);
    next[w] = true;
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(doneKey(), JSON.stringify(next));
    } catch (e) { return false; }
    doneBy = next;
    return true;
  }

  function clearDone() {
    doneBy = {};
    seenDoneKey = doneKey();
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(doneKey()); } catch (e) { /* private mode */ }
  }

  function playerNo(g, p) {
    try {
      if (window.__party && window.__party.whoOf) {
        const w = window.__party.whoOf(g, p);
        if (w) return clamp(w, 1, 4);
      }
    } catch (e) { /* older build */ }
    return 1;
  }

  // the only proof that the dragon was added to a player's summons book
  function summonHasDragon(who) {
    try {
      const s = window.__summon;
      if (!s || typeof s.listFor !== 'function') return false;
      const list = s.listFor(clamp(who | 0, 1, 4)) || [];
      return list.indexOf('dragon') >= 0;
    } catch (e) { return false; }
  }

  function completeFromSummons(who) {
    const w = clamp(who | 0, 1, 4);
    if (!summonHasDragon(w)) return false;
    return markDone(w);
  }

  // an older save can already own the dragon. Repair its completion only when
  // the summons book really lists it; never hand out a second dragon.
  function repairDone() {
    syncFriend();
    if (!friend) return false;
    return completeFromSummons(1);
  }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.8, color: c || '#ffd76a' };
  }

  // ---------------------------------------------------------------- the hoard
  function hoardLevel() {
    const groundY = 300;
    const width = 1700;
    const ground = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 220, y: 260, w: 90, h: 14, oneway: true },
      { x: 420, y: 238, w: 84, h: 14, oneway: true },
      { x: 640, y: 262, w: 100, h: 14, oneway: true },
      { x: 860, y: 242, w: 90, h: 14, oneway: true },
      { x: 1090, y: 260, w: 96, h: 14, oneway: true },
      { x: width + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 120; x < width; x += 190) {
      deco.push({ x, type: 'arch', h: 120 + (x % 70), w: 34 });
    }
    const piles = [];
    for (const x of [180, 340, 520, 700, 880, 1040, 1200, 1330]) {
      piles.push({ x, y: groundY, taken: false });
    }
    return {
      index: GAME.levelIndex,
      def: {
        name: 'The Hoard',
        sky: ['#2a1a06', '#0e0903'],
        far: '#241705', mid: '#33220a',
        stone: '#5a4420', stoneDark: '#33260f', top: '#a8823a',
        accent: '#ffd76a'
      },
      width, arenaStart: width, arenaW: 0, groundY,
      plats, grounds: [ground], deco,
      spawn: { x: 56, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: null,
      piles
    };
  }

  function goblins(lv, g) {
    const spots = [330, 470, 620, 780, 950, 1120, 1280];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy(i % 3 === 2 ? 'brute' : 'husk', spots[i], lv.groundY, g.levelIndex);
      e.goblin = true;
      e.hp = Math.round(e.hp * 1.1);
      e.maxHp = e.hp;
      e.gold = 9 + g.levelIndex;
      e.color = '#4a6a24';
      e.accent = '#a8d45c';
      list.push(e);
    }
    return list;
  }

  // the wyrm only has to be hurt to half, so his pool is sized for half a
  // fight: a sword at the level's gear can get there before the flasks run out
  function dragonDef(g, friendly) {
    return {
      name: friendly ? 'Hoard Dragon' : 'Hoard Dragon', ai: 'flyer', color: '#b8481e',
      hp: 260 + g.levelIndex * 30, dmg: 14 + g.levelIndex,
      w: 66, h: 54, x: 1430, y: 300 - 54
    };
  }

  function enterHoard(g, who) {
    if (inHoard || !g || !g.run || !g.player || !g.level) return false;
    if (window.__dragon && window.__dragon.disabled) return false;
    hoardWho = clamp(who | 0, 1, 4) || 1;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = hoardLevel();
    g.level = lv;
    g.enemies = goblins(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = friend ? null : createBoss(dragonDef(g, false), g.levelIndex);
    if (g.boss) {
      g.boss.dragon = true;
      // The fish can end this staged fight too. The usual throw-out is the
      // dragon's normal completion, so it leaves with the friend and the gold.
      g.boss.fishResolve = (game, boss) => {
        if (!inHoard || boss !== g.boss) return false;
        boss.dead = true;
        boss.hp = 0;
        return leaveHoard(game || g, 'eject');
      };
    }
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = friend ? 0 : 1.6;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.5;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    inHoard = true;
    eject = null;
    ally = null;
    if (friend) {
      banner('THE HOARD REMEMBERS YOU', 'THE DRAGON IS A FRIEND  ·  TAKE THE GOLD', '#ffd76a');
      say('level');
    } else {
      banner('YOU FALL INTO THE CHEST', 'A WORLD OF GOLD  ·  SOMETHING BIG IS SLEEPING HERE', '#ff8a3d');
      say('boss');
    }
    return true;
  }

  function leaveHoard(g, kind) {
    if (!inHoard) return false;
    const s = back;
    inHoard = false;
    back = null;
    eject = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = s.enemies.filter(e => !e.dead);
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
      p.safeX = p.x;
      p.safeY = p.y;
      g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    }
    p.iframes = 1.6;
    g.shake = 0;
    g.mode = 'play';
    if (kind === 'eject') {
      setFriend(true);
      // the fight only counts once the dragon is really in this player's book
      completeFromSummons(hoardWho);
      banner('THE DRAGON THROWS YOU OUT', 'HE WILL REMEMBER YOU  ·  R SUMMONS HIM ONCE A LEVEL', '#ff8a3d');
      say('bossdie');
    } else {
      banner('THE DRAGON LETS YOU OUT', 'THE GOLD IS YOURS  ·  R SUMMONS HIM ONCE A LEVEL', '#ffd76a');
      say('level');
    }
    return true;
  }

  // a death inside the chest is a real death: stand the knight back at the chest
  function backToChest(g) {
    const s = back;
    inHoard = false;
    back = null;
    eject = null;
    if (!s) return;
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies;
    g.corpses = s.corpses;
    g.projectiles = [];
    g.particles = [];
    if (p) {
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
    }
    g.cam.x = s.cam;
  }

  // ---------------------------------------------------------------- summon
  function summon(g) {
    syncFriend();
    if (inHoard || !friend || !g || !g.player || g.mode !== 'play' || g.player.dead) return false;
    summonUsed = true;
    ally = { t: 0, cool: 0.5, atk: 0, x: g.player.x, y: g.player.y - 62, face: 1, wind: 0, hitDone: true, target: null };
    if (g.run) g.run.pal = 'dragon';
    banner('THE DRAGON ANSWERS', 'HE FIGHTS AT YOUR SIDE', '#ff8a3d');
    say('boss');
    return true;
  }

  function updateAlly(g, dt) {
    if (!ally) return;
    const p = g.player;
    if (!p) { ally = null; return; }
    ally.t += dt;
    ally.cool -= dt;
    ally.atk = Math.max(0, ally.atk - dt);
    const side = p.face >= 0 ? 1 : -1;
    ally.face = side;
    const tx = p.x + side * 18 - 26;
    const ty = p.y - 60;
    ally.x += (tx - ally.x) * Math.min(1, dt * 5);
    ally.y += (ty - ally.y) * Math.min(1, dt * 5);

    // the breath lands mid-claw, not on the button press
    if (ally.wind > 0) {
      ally.wind -= dt;
      if (ally.wind <= 0 && ally.target && !ally.hitDone) {
        ally.hitDone = true;
        const t = ally.target;
        if (t.dead) { ally.target = null; }
        else {
          const dmg = 18 + g.levelIndex * 3;
          if (t === g.boss) damageBoss(g, t, dmg, ally.x, false);
          else damageEnemy(g, t, dmg, ally.x, false);
          spark(g, t.x + t.w / 2, t.y + t.h / 2, 10, '#ff8a3d', 120, 0.4);
          say('cast');
        }
      }
      if (ally.wind > 0) { if (ally.t > SUMMON_TIME) ally = null; return; }
    }
    if (ally.cool <= 0) {
      let best = null;
      let bd = 1e9;
      let onBoss = false;
      for (const e of g.enemies) {
        if (e.dead) continue;
        const d = Math.abs(e.x - p.x);
        if (d < 320 && d < bd) { bd = d; best = e; onBoss = false; }
      }
      // the friend also takes the boss, or he would do nothing in every duel
      if (g.boss && !g.boss.dead) {
        const d = Math.abs(g.boss.x - p.x);
        if (d < 320 && d < bd) { bd = d; best = g.boss; onBoss = true; }
      }
      if (best) {
        ally.cool = 0.9;
        ally.atk = 0.42;                 // wings back, then the breath
        ally.wind = 0.18;
        ally.hitDone = false;
        ally.target = best;
      } else {
        ally.cool = 0.3;
      }
    }
    if (ally.t > SUMMON_TIME) ally = null;
  }

  // ---------------------------------------------------------------- hooks
  // one event at a time: no other world may be open behind the chest
  function eventBusy() {
    const worlds = [
      '__pirates', '__hell', '__rift', '__past', '__hunter', '__ufo', '__sea',
      '__gb', '__pizza', '__kraken', '__pelican', '__mimic', '__giant',
      '__leprechaun', '__clover', '__bride', '__wasteland', '__rancor',
      '__godzilla', '__heaven'
    ];
    for (const n of worlds) {
      const a = window[n];
      if (!a) continue;
      if (a.active === true) return true;
      // "none" and "idle" are the resting stage of some worlds
      if (typeof a.stage === 'string' && a.stage && a.stage !== 'none' && a.stage !== 'idle') return true;
    }
    if (window.__valhalla && window.__valhalla.stage) return true;
    return false;
  }

  const baseOpenChest = openChest;
  openChest = function (g, c, who) {
    if (c && c.opened) return;          // an empty chest is not a new chance
    baseOpenChest(g, c, who);
    if (!g || !g.player || g.mode !== 'play' || inHoard || !g.level) return;
    const opener = who || g.player;
    const n = playerNo(g, opener);
    repairDone();                        // old saves that already own the dragon
    if (isDone(n)) return;               // this player has finished the event
    if (window.__dragon && window.__dragon.disabled) return;
    if (eventBusy()) return;
    if (Math.random() >= ngChance(CHANCE)) return;
    enterHoard(g, n);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inHoard) {
      backToChest(game);
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  // a hit that would kill the dragon only brings the throw-out closer
  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.dragon && !b.dead) {
      b.hp = Math.max(1, Math.round(b.maxHp * SWAP_AT));
      if (inHoard && !eject && g && g.player) {
        eject = { t: 0, boss: b };
        g.bossIntro = 0;
        g.shake = 10;
        g.player.iframes = Math.max(g.player.iframes, EJECT_WAIT + 0.5);
        banner('THE DRAGON ROARS', 'IT HAS HAD ENOUGH OF YOU', '#ff5c2b');
        say('bossdie');
      }
      return;
    }
    baseBossDie(g, b);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inHoard = false;
    back = null;
    eject = null;
    ally = null;
    summonUsed = false;
    hoardWho = 1;
    baseLoadLevel(i, fresh);
    syncDone();
    repairDone();
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player) return;
    updateAlly(g, dt);

    if (!inHoard) return;
    if (g.mode !== 'play') return;
    const p = g.player;

    // gold piles
    for (const pile of g.level.piles || []) {
      if (pile.taken || Math.abs(p.x + p.w / 2 - pile.x) > 24) continue;
      pile.taken = true;
      const amount = 14 + Math.floor(Math.random() * 12) + g.levelIndex * 2;
      g.run.gold += amount;
      floatText(g, pile.x, pile.y - 18, '+' + amount + 'g', '#ffd76a', 8);
      spark(g, pile.x, pile.y - 8, 8, '#ffd76a', 80, 0.4);
      say('pickup');
    }

    if (g.boss && g.boss.dragon && !g.boss.dead) {
      // keep the wyrm over the hoard instead of pinned to the far wall, and
      // low enough that a sword on the ground can reach him
      g.boss.x = clamp(g.boss.x, 940, 1360);
      g.boss.y = clamp(g.boss.y, 220, 244);
    }

    if (eject) {
      eject.t += dt;
      if (eject.t >= EJECT_WAIT) leaveHoard(g, 'eject');
      return;
    }

    if (g.boss && g.boss.dragon && !g.boss.dead && g.boss.hp <= g.boss.maxHp * SWAP_AT) {
      eject = { t: 0, boss: g.boss };
      g.bossIntro = 0;
      g.shake = 10;
      p.iframes = Math.max(p.iframes, EJECT_WAIT + 0.5);
      banner('THE DRAGON ROARS', 'IT HAS HAD ENOUGH OF YOU', '#ff5c2b');
      say('bossdie');
      return;
    }

    // the friendly dragon waits at the far end and lets you out
    if (friend && !g.boss && p.x > 1380) leaveHoard(g, 'friend');
  };

  // ---------------------------------------------------------------- drawing
  function drawPile(g, pile) {
    if (pile.taken) return;
    const x = Math.round(pile.x - g.cam.x);
    if (x < -40 || x > W + 40) return;
    const y = g.level.groundY;
    rect(x - 22, y - 8, 44, 8, '#8a6420');
    rect(x - 18, y - 14, 36, 7, '#c9971f');
    rect(x - 12, y - 19, 24, 6, '#ffd76a');
    rect(x - 6, y - 22, 12, 4, '#ffe9a8');
    for (let i = 0; i < 4; i++) rect(x - 12 + i * 7, y - 17 - (i % 2) * 3, 2, 2, '#fff4cc');
  }

  // a dragon in local coordinates: 66 wide, 54 tall
  function dragonArt(friendly, hurt, breathing) {
    const body = hurt ? '#ffffff' : (friendly ? '#a8561e' : '#b8481e');
    const dark = hurt ? '#ffffff' : (friendly ? '#6a3410' : '#7a2a10');
    const belly = hurt ? '#ffffff' : '#e0b070';
    const wing = hurt ? '#ffffff' : (friendly ? '#8a4414' : '#932f10');
    const bone = hurt ? '#ffffff' : '#f0e0b0';

    // wings, behind the body
    for (const s of [1, -1]) {
      const wy = 12 + (s > 0 ? 0 : 4);
      for (let i = 0; i < 4; i++) {
        rect(20 + i * 6, wy - i * 2, 6, 22 - i * 2, wing);
        rect(20 + i * 6, wy - i * 2, 2, 22 - i * 2, dark);
      }
    }
    // tail
    rect(0, 30, 18, 6, dark);
    rect(0, 34, 6, 5, bone);
    // body
    rect(14, 22, 32, 16, body);
    rect(18, 32, 26, 9, belly);
    rect(16, 26, 24, 3, dark);
    // back spikes
    for (let i = 0; i < 5; i++) {
      rect(16 + i * 6, 16 - (i % 2) * 2, 4, 7, bone);
    }
    // neck and head
    rect(42, 12, 12, 18, body);
    rect(44, 14, 8, 3, dark);
    rect(48, 4, 16, 14, body);
    rect(48, 4, 16, 3, dark);
    rect(50, 16, 12, 5, body);
    rect(52, 18, 10, 2, belly);
    // horns and eye
    rect(52, -4, 4, 8, bone);
    rect(59, -4, 4, 8, bone);
    rect(58, 8, 4, 3, friendly ? '#ffd76a' : '#ff5c2d');
    // claws
    rect(20, 38, 5, 4, bone);
    rect(36, 38, 5, 4, bone);
    // teeth
    rect(58, 18, 2, 2, bone);
    rect(62, 18, 2, 2, bone);
    // fire
    if (breathing) {
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 5; i++) {
        rect(64 + i * 6, 12 + (i % 2) * 3, 7, 6 - i, i < 2 ? '#ffd76a' : '#ff8a3d');
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawDragonAt(g, x, y, s, face, friendly, hurt, breathing) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(s * (face < 0 ? -1 : 1), s);
    dragonArt(friendly, hurt, breathing);
    ctx.restore();
  }

  function drawHoard(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#241605');
    grd.addColorStop(0.6, '#3a2408');
    grd.addColorStop(1, '#0e0903');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // glow off the gold
    const glow = ctx.createLinearGradient(0, 230, 0, H);
    glow.addColorStop(0, 'rgba(255,215,106,0)');
    glow.addColorStop(1, 'rgba(255,215,106,0.14)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 230, W, H - 230);

    // gold dust in the air
    for (let i = 0; i < 26; i++) {
      const x = ((i * 151) % (W + 40)) - 20;
      const y = ((i * 83 + g.time * (8 + (i % 4) * 3)) % (H - 60)) + 20;
      ctx.globalAlpha = 0.35 + (i % 3) * 0.15;
      rect(x, y, 2, 2, '#ffe9a8');
    }
    ctx.globalAlpha = 1;

    for (const pile of g.level.piles || []) drawPile(g, pile);

    if (friend && !g.boss) {
      drawDragonAt(g, 1380 - g.cam.x, 244, 1, 1, true, false, false);
    }
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inHoard) { baseDrawBackground(g); return; }
    drawHoard(g);
  };

  function drawGoblin(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#6a8a3c';
    const cloth = hurt ? '#ffffff' : '#4a3418';
    const step = e.state === 'idle' ? Math.sin(e.anim * 8) * 1.4 : 0;
    rect(x + 3, y + 14 + step, 4, 9, cloth);
    rect(x + 9, y + 14 - step, 4, 9, cloth);
    rect(x + 2, y + 6, 12, 9, cloth);
    rect(x + 3, y + 2, 10, 6, skin);
    rect(x + 0, y + 2, 3, 3, skin);      // ears
    rect(x + 13, y + 2, 3, 3, skin);
    const eye = e.face > 0 ? x + 10 : x + 5;
    rect(eye, y + 3, 2, 2, '#ffd76a');
    rect(x + 5, y + 9, 6, 2, '#a8d45c');
    const ax = e.face > 0 ? x + 14 : x - 3;
    rect(ax, y + 9, 5, 2, '#c8b89a');
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.16;
      rect(x - 3, y, e.w + 6, e.h, '#ffd0a0');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.goblin) { drawGoblin(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.dragon) {
      drawDragonAt(g, b.x, b.y, 1, b.face || 1, false, b.hurt > 0, b.state === 'tell' || b.state === 'shoot');
      return;
    }
    baseDrawBoss(g, b);
  };

  // the friend rides behind the knight
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (ally) drawDragonAt(g, ally.x, ally.y, 0.62, ally.face, true, false, ally.atk > 0);
    baseDrawPlayer(g, p);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player || g.mode !== 'play') return;
  };

  // ---------------------------------------------------------------- export
  window.__dragon = {
    get chance() { return CHANCE; },
    get active() { return inHoard; },
    get friend() { return friend; },
    get ally() { return ally; },
    get used() { return summonUsed; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get completed() { return isDone(1); },
    completedFor: who => isDone(who),
    get who() { return hoardWho; },
    enter: () => enterHoard(GAME, 1),
    leave: () => leaveHoard(GAME, 'friend'),
    summon: () => summon(GAME),
    setFriend: v => setFriend(!!v),
    sync: () => { syncFriend(); syncDone(); repairDone(); return friend; },
    dismiss: () => { ally = null; return true; },
    reset: () => { setFriend(false); clearDone(); summonUsed = false; ally = null; hoardWho = 1; }
  };
})();
