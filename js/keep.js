/* Hollow Vigil: THE HOLLOW KEEP, the knight's home.
   A castle hall with seven places to visit. The hall is a real, walkable
   level: the knight walks it with the game's own player code, speaks to each
   keeper through the game's own banner dialogue, and steps into an arch.
   Nothing here is decoration. Each keeper opens a system the game already has:

     THE VIGIL GATE   the campaign: enter, resume, or begin a new vigil
     BLACKSMITH       Godsbane, the sword that killed a god
     JOURNAL ROOM     the knight's journal
     TROPHY ROOM      a walkable hall of every New Game+ deed
     COMPANION HALL   the friends, and which one answers the call
     MERCHANT         the wayfarer's wares, bought with the run's gold
     GOLD VAULT       protected storage, safe from death and the road
     TRAINING GROUNDS a post to strike, to test a weapon without a reward

   The Keep works on the active save slot's run: its gold, its pack, its
   unlocked friends. Leaving writes that run back, so each slot keeps its own
   Keep. The Godsbane unlock is a profile key, so it is per slot as well. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const GODSBANE_KEY = 'hv-godsbane-v1';
  const GODSBANE_PRICE = 1000000;
  const GODSBANE_DMG = 1500;
  // the top tier added in js/items.js: above Relic, so nobody can roll it
  const MYTHIC = (typeof RARITY !== 'undefined' && RARITY.length) ? RARITY.length - 1 : 5;
  const POST_HP = 320;

  function fmtGold(n) {
    return String(Math.max(0, Math.round(n | 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const STATIONS = [
    { id: 'gate', label: 'THE VIGIL GATE', sub: 'THE ROAD BEYOND', x: 240 },
    { id: 'smith', label: 'BLACKSMITH', sub: 'THE FORGE', x: 580 },
    { id: 'journal', label: 'JOURNAL ROOM', sub: 'THE BOOK', x: 920 },
    { id: 'trophy', label: 'TROPHY ROOM', sub: 'THE LONG HALL', x: 1260 },
    { id: 'gathering', label: 'GATHERING HALL', sub: 'FRIENDS \u00b7 PETS \u00b7 PC', x: 1600 },
    { id: 'merchant', label: 'MERCHANT', sub: 'WARES', x: 1940 },
    { id: 'vault', label: 'GOLD VAULT', sub: 'PROTECTED GOLD', x: 2280 },
    { id: 'training', label: 'TRAINING GROUNDS', sub: 'THE DRILL', x: 2620 }
  ];

  const ACCENT = {
    gate: '#ffb35c', smith: '#ff8a4d', journal: '#8fd8ff', trophy: '#e8bd63',
    gathering: '#7fd2a0', friends: '#7fd2a0', merchant: '#c8a03a',
    vault: '#ffd76a', training: '#c88f8f'
  };

  // hall layout: one long room the knight walks from end to end
  const HALL_W = 2940;
  const FLOOR_Y = 300;
  const ARCH = { w: 96, h: 176, y: 104 };
  const EXIT_X = 2886;          // the door out, and the way back to the road
  const REACH = 54;             // how near a keeper the knight must stand
  // On touch the camera can look a little past the last arch, so the door
  // out and the knight stay left of the thumb pad.
  const CAM_PAN = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 180 : 0;

  // panel layout
  const P = { x: 72, y: 36, w: 496, h: 292 };
  const BACK = { x: P.x + P.w - 96, y: P.y + P.h - 26, w: 82, h: 18 };
  const NAME_BTN = { x: 402, y: H - 20, w: 88, h: 16 };
  const RETURN_BTN = { x: 496, y: H - 20, w: 128, h: 16 };
  const SMITH_X = P.x + 116, SMITH_W = P.w - 132;
  const SMITH_GOD_Y = P.y + 52, SMITH_GOD_H = 34;
  const SMITH_ROW_Y = P.y + 90, SMITH_ROW_H = 18;

  let open = false;
  let panel = null;            // station id or null
  let t = 0;                   // the Keep's own clock
  let hadRun = false;
  let talk = null;             // { id, page } while a keeper is speaking
  let returnState = null;   // the live game put aside while the knight is home
  let notice = '';
  let noticeT = 0;

  // smith
  let smithLine = 0;
  let smithMsg = '';
  let smithMsgT = 0;
  let smithIdx = 0;             // 0 = Godsbane, 1..n = rotating stock

  // merchant
  let shopIdx = 0;
  let shopMsg = '';
  let shopMsgT = 0;
  let shopStub = null;

  // companions
  let friendSel = 0;

  // gold vault
  let vaultWho = 1;             // 1..4: the knight whose vault is open
  let vaultMode = 'deposit';    // 'deposit' or 'withdraw'
  let vaultAmount = '';
  let vaultMsg = '';
  let vaultMsgT = 0;

  // training
  let postHp = POST_HP;
  let postHits = 0;
  let postTotal = 0;
  let postLast = 0;
  let postT = 0;
  let postFlash = 0;

  // gate
  let quests = false;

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

  function say2(msg) { notice = msg; noticeT = 2.6; }

  function wrap(str, max, size) {
    const words = String(str).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, size) : test.length * 4;
      if (width > max && line) { out.push(line); line = w; }
      else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  // ---------------------------------------------------------------- godsbane
  // The forge remembers the blade per save slot, so two knights keep their own
  // deed. The old browser-wide key still counts, so a current player keeps it.
  function activeSlot() {
    const sv = window.__save;
    try { return (sv && sv.active) ? (sv.active() | 0) : 0; } catch (e) { return 0; }
  }

  function bladeKey() {
    const n = activeSlot();
    return n ? GODSBANE_KEY + '-s' + n : GODSBANE_KEY;
  }

  function ownsGodsbane() {
    try {
      if (localStorage.getItem(bladeKey()) === '1') return true;
      // an older save unlocked it for the whole browser: honour that once
      return activeSlot() > 0 && localStorage.getItem(GODSBANE_KEY) === '1';
    } catch (e) { return false; }
  }

  function setGodsbane() {
    try {
      localStorage.setItem(bladeKey(), '1');
    } catch (e) { /* private mode */ }
  }

  function godsbaneItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 9000),
      kind: 'weapon', rarity: MYTHIC, base: 'godsbane',
      name: 'Godsbane', dmg: GODSBANE_DMG, spd: 0.95, reach: 1.12, keepsake: true,
      mythic: true, permanent: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'godsbane', kind: 'weapon', name: 'Godsbane', source: 'THE HOLLOW KEEP FORGE',
    desc: 'The smith forged it to kill a god, and it worked.', make: godsbaneItem
  });

  function noteBlade() {
    try { if (window.__journal && window.__journal.record) window.__journal.record('godsbane', true); } catch (e) { /* no book */ }
  }

  function carried() {
    const run = GAME.run;
    if (!run || !run.inventory) return null;
    for (const it of run.inventory) if (it && it.base === 'godsbane') return it;
    return null;
  }

  // ---------------------------------------------------------------- run state
  function starterRun() {
    const kit = starterKit();
    return {
      boons: { hp: 0, mana: 0, dmg: 0 },
      inventory: kit.inventory,
      equipped: kit.equipped,
      gold: 0, vaultGold: 0, flasks: 3, maxFlasks: 3, spells: 1
    };
  }

  // The vault lives on the same run record as the purse. A purse can be lost
  // on death; this number is never touched by the road. Older saves have no
  // field, so a missing vault simply starts empty.
  function vaultOf(run) {
    const n = Number(run && run.vaultGold);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }

  function walletOf(run) {
    const n = Number(run && run.gold);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }

  function vaultKnights() {
    const out = [];
    const party = window.__party;
    for (let who = 1; who <= 4; who++) {
      const p = (party && party.playerOf) ? party.playerOf(GAME, who) : (who === 1 ? GAME.player : null);
      // An old second knight may have gear but no pack of its own. Never lend
      // that knight Player 1's purse: the vault tab simply does not appear.
      const run = who === 1 ? GAME.run : (p && p.run ? p.run : null);
      if (p && run) out.push({ who, name: p.name || ('PLAYER ' + who), run });
    }
    if (!out.length && GAME.run) out.push({ who: 1, name: 'PLAYER 1', run: GAME.run });
    return out;
  }

  function vaultRun() {
    const list = vaultKnights();
    let pick = list.find(k => k.who === vaultWho);
    if (!pick) pick = list[0];
    if (!pick) return null;
    vaultWho = pick.who;
    return pick.run;
  }

  // the hall is a real level: same floors, same collision, same player code
  function hallLevel() {
    const groundY = FLOOR_Y;
    const floor = { x: 0, y: groundY, w: HALL_W, h: 74, g: true };
    return {
      index: 0,
      def: {
        name: 'THE HOLLOW KEEP',
        sky: ['#0b0d14', '#141622'], far: '#12141d', mid: '#1c2030',
        stone: '#3d4356', stoneDark: '#22262f', top: '#8b93a6',
        accent: '#e8bd63'
      },
      width: HALL_W, arenaStart: HALL_W + 400, arenaW: 0, groundY,
      plats: [
        { x: -80, y: -400, w: 80, h: H + 800, wall: true },
        floor,
        { x: 700, y: 252, w: 110, h: 12, oneway: true },
        { x: 1060, y: 248, w: 120, h: 12, oneway: true },
        { x: 1810, y: 256, w: 100, h: 12, oneway: true },
        // the door frame is solid: the knight stops at the threshold
        { x: EXIT_X + 36, y: -400, w: 40, h: H + 800, wall: true },
        { x: HALL_W + 40, y: -400, w: 80, h: H + 800, wall: true }
      ],
      grounds: [floor], deco: [],
      spawn: { x: 210, y: groundY - 40 },
      ember: { x: -4000, y: groundY - 24, used: true },
      chests: [],
      gate: { x: -4000, y: groundY - 78 }, gateOpen: false,
      boss: null
    };
  }

  function openKeep(fromGame) {
    fromGame = fromGame === true;
    if (open) return false;
    const sv = window.__save;
    if (!sv) { say2('NO SAVE SYSTEM'); return false; }

    let p = null;
    if (fromGame) {
      if (!returnState) return false;
      hadRun = true;
      GAME.levelIndex = clamp(returnState.levelIndex | 0, 0, LEVEL_TOTAL - 1);
      GAME.deaths = returnState.deaths || 0;
      GAME.kills = returnState.kills || 0;
      // the live run stays live: the hall shops and forges onto it directly
      if (!GAME.run) GAME.run = starterRun();
      p = returnState.player;
    } else {
      const snap = sv.currentRun ? sv.currentRun() : null;
      hadRun = !!snap;
      GAME.deaths = (snap && snap.deaths) || 0;
      GAME.kills = (snap && snap.kills) || 0;
      GAME.levelIndex = snap ? clamp(snap.level | 0, 0, LEVEL_TOTAL - 1) : 0;
      GAME.run = snap ? JSON.parse(JSON.stringify(snap.run)) : starterRun();
    }
    if (!GAME.run.boons) GAME.run.boons = { hp: 0, mana: 0, dmg: 0 };
    if (!GAME.run.inventory) GAME.run.inventory = [];
    if (!GAME.run.equipped) GAME.run.equipped = { weapon: null, armor: null, relic: null };
    GAME.run.vaultGold = vaultOf(GAME.run);

    // a home has no foes, no fog and nothing to fall from
    GAME.level = hallLevel();
    GAME.boss = null;
    GAME.bossDefeated = false;
    GAME.fogActive = false;
    GAME.enemies = [];
    GAME.projectiles = [];
    GAME.particles = [];
    GAME.corpses = [];
    refreshStats();
    if (!p) p = createPlayer(GAME);
    GAME.player = p;
    p.dead = false;
    p.x = GAME.level.spawn.x;
    p.y = GAME.level.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.face = 1;
    p.safeX = p.x;
    p.safeY = p.y;
    GAME.banner = null;
    GAME.cam.x = clamp(p.x - W * 0.45, 0, HALL_W + CAM_PAN - W);

    // every successful entry is a return: the smith turns over his stock here
    // and nowhere else. Saving, loading or walking inside the hall never rolls.
    if (window.__smith && window.__smith.rotate) window.__smith.rotate();
    smithIdx = 0;
    open = true;
    panel = null;
    talk = null;
    quests = false;
    friendSel = 0;
    vaultWho = 1;
    vaultMode = 'deposit';
    vaultAmount = '';
    vaultMsg = '';
    smithMsg = '';
    saleStep = -1;
    try { if (window.__journal && window.__journal.record) window.__journal.record('hollow-keep', true); } catch (e) { /* no book */ }
    shopMsg = '';
    postHp = POST_HP;
    postHits = 0;
    postTotal = 0;
    postT = 0;
    shopIdx = 0;
    GAME.mode = 'keep';
    setBody('keep');
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'hidden'; } catch (e) { /* ignore */ }
    say('cast');
    return true;
  }

  // pause menu: step out of the running game without losing one step of it
  function visitFromGame() {
    if (open || returnState) return false;
    const g = GAME;
    if (!g || !g.level || !g.player || g.player.dead) return false;
    if (g.mode !== 'paused' && g.mode !== 'play') return false;
    if (g.boss && !g.boss.dead) { say2('THE KEEP WAITS UNTIL THE FIGHT ENDS'); return false; }
    // a safety save at the exact spot: even a closed tab can find the road
    try { if (window.__save && window.__save.saveQuiet) window.__save.saveQuiet(); } catch (e) { /* no save */ }
    returnState = {
      level: g.level, levelIndex: g.levelIndex, player: g.player,
      p2: g.p2, p3: g.p3, p4: g.p4,
      boss: g.boss, bossDefeated: !!g.bossDefeated,
      enemies: g.enemies, projectiles: g.projectiles, particles: g.particles,
      corpses: g.corpses, deaths: g.deaths, kills: g.kills,
      camX: g.cam ? g.cam.x : 0, shake: g.shake, banner: g.banner,
      fogActive: !!g.fogActive, run: g.run,
      x: g.player.x, y: g.player.y, vx: g.player.vx, vy: g.player.vy,
      face: g.player.face, state: g.player.state,
      safeX: g.player.safeX, safeY: g.player.safeY,
      hp: g.player.hp, mp: g.player.mp, stam: g.player.stam, iframes: g.player.iframes
    };
    if (!openKeep(true)) { returnState = null; return false; }
    const party = (window.__party && window.__party.alive) ? window.__party.alive(g).length : 1;
    if (party > 1) say2('THE WHOLE PARTY TRAVELS TOGETHER');
    return true;
  }

  // the exact road the knight left: same level, same spot, same foes
  function returnToGame() {
    const r = returnState;
    if (!r) return false;
    saveHere();
    r.run = GAME.run || r.run;
    GAME.run = r.run;
    GAME.level = r.level;
    GAME.levelIndex = r.levelIndex;
    GAME.player = r.player;
    GAME.p2 = r.p2; GAME.p3 = r.p3; GAME.p4 = r.p4;
    GAME.boss = r.boss;
    GAME.bossDefeated = r.bossDefeated;
    GAME.enemies = r.enemies || [];
    GAME.projectiles = r.projectiles || [];
    GAME.particles = r.particles || [];
    GAME.corpses = r.corpses || [];
    GAME.deaths = r.deaths || 0;
    GAME.kills = r.kills || 0;
    if (r.player) {
      const p = r.player;
      p.x = r.x;
      p.y = r.y;
      p.vx = r.vx || 0;
      p.vy = r.vy || 0;
      p.face = r.face || 1;
      p.state = r.state || 'idle';
      p.t = 0;
      p.dead = false;
      p.safeX = (typeof r.safeX === 'number') ? r.safeX : p.x;
      p.safeY = (typeof r.safeY === 'number') ? r.safeY : p.y;
      if (typeof r.hp === 'number') p.hp = r.hp;
      if (typeof r.mp === 'number') p.mp = r.mp;
      if (typeof r.stam === 'number') p.stam = r.stam;
      if (typeof r.iframes === 'number') p.iframes = r.iframes;
    }
    GAME.cam.x = r.camX || 0;
    GAME.shake = 0;
    GAME.banner = r.banner || null;
    GAME.fogActive = !!r.fogActive;
    GAME.mode = 'play';
    open = false;
    panel = null;
    returnState = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    setBody('play');
    try { refreshStats(); } catch (e) { /* ignore */ }
    say('level');
    return true;
  }

  function closeKeep() {
    if (!open) return;
    if (returnState) { returnToGame(); return; }
    leaveTo(null);
  }

  function leaveTo(mode) {
    saveHere();
    open = false;
    panel = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    GAME.mode = mode || 'title';
    setBody(GAME.mode);
    if (GAME.mode === 'title') { GAME.level = null; }
    say('miss');
  }

  function saveHere() {
    const sv = window.__save;
    if (sv && sv.saveKeep) sv.saveKeep();
  }

  // ---------------------------------------------------------------- layout
  function folkX(s) { return s.x + 24; }

  function archX(i) { return STATIONS[i] ? STATIONS[i].x : 0; }

  function archBox(i) {
    const s = STATIONS[i];
    return { x: (s ? s.x : 0) - ARCH.w / 2, y: ARCH.y, w: ARCH.w, h: ARCH.h };
  }

  function stationAt(x, y) {
    if (y < ARCH.y - 10 || y > FLOOR_Y - 4) return -1;
    for (let i = 0; i < STATIONS.length; i++) {
      const b = archBox(i);
      if (x >= b.x && x <= b.x + b.w) return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------- campaign
  function enterCampaign(fresh) {
    const sv = window.__save;
    saveHere();
    open = false;
    panel = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    if (fresh || !hadRun) {
      GAME.mode = 'title';
      GAME.level = null;
      startNewGame();
    } else if (!sv.load()) {
      GAME.mode = 'title';
      GAME.level = null;
      startNewGame();
    }
    say('level');
  }

  // ---------------------------------------------------------------- smith
  const SMITH_LINES = [
    "You've come a long way to buy something that'll probably get you killed.",
    "That blade? No. You're not ready.",
    "I've forged weapons for kings, monsters, and fools. You're looking like the third.",
    'Some things cannot be killed with ordinary steel.'
  ];

  // the forge talks after the sale, one line at a time
  const SALE_LINES = [
    { who: 'BLACKSMITH', text: "Been a long time since I've had to forge a blade like this. Last time, it was to kill a god." },
    { who: 'KNIGHT', text: 'Did it work?' },
    { who: 'BLACKSMITH', text: 'The god is dead. The sword is still hungry.' }
  ];
  let saleStep = -1;        // -1: no talk · 0..2: the line on show

  function buyGodsbane() {
    const run = GAME.run;
    if (!run) return false;
    if (ownsGodsbane()) {
      if (carried()) { smithMsg = 'IT IS ALREADY ON YOUR BACK'; smithMsgT = 2.2; say('miss'); return false; }
      const it = godsbaneItem();
      run.inventory.push(it);
      run.equipped.weapon = it;
      try { refreshStats(); } catch (e) { /* ignore */ }
      smithMsg = 'TAKE IT. IT WAS ALWAYS YOURS.';
      smithMsgT = 2.8;
      say('pickup');
      noteBlade();
      saveHere();
      return true;
    }
    if ((run.gold || 0) < GODSBANE_PRICE) {
      smithMsg = 'NOT ENOUGH GOLD  \u00b7  ' + fmtGold(GODSBANE_PRICE) + ' NEEDED';
      smithMsgT = 2.6;
      say('miss');
      return false;
    }
    // one purchase, one blade: the flag is written before the gold moves
    run.gold -= GODSBANE_PRICE;
    setGodsbane();
    const it = godsbaneItem();
    run.inventory.push(it);
    run.equipped.weapon = it;
    try { refreshStats(); } catch (e) { /* ignore */ }
    smithMsg = 'GODSBANE IS FORGED. IT IS YOURS FOR GOOD.';
    smithMsgT = 3;
    saleStep = 0;
    say('level');
    noteBlade();
    saveHere();
    return true;
  }

  function nextSaleLine() {
    if (saleStep < 0) return false;
    saleStep++;
    if (saleStep >= SALE_LINES.length) saleStep = -1;
    say('swing');
    return saleStep >= 0;
  }

  function smithList() {
    const s = window.__smith;
    return (s && s.stock) ? s.stock() : [];
  }

  function smithRowAt(mx, my) {
    if (mx >= SMITH_X && mx <= SMITH_X + SMITH_W && my >= SMITH_GOD_Y && my <= SMITH_GOD_Y + SMITH_GOD_H) return 0;
    const n = smithList().length;
    const rel = my - SMITH_ROW_Y;
    if (mx >= SMITH_X && mx <= SMITH_X + SMITH_W && rel >= 0 && rel < n * SMITH_ROW_H) return 1 + Math.floor(rel / SMITH_ROW_H);
    return -1;
  }

  function buySmith(i) {
    if (i <= 0) return buyGodsbane();
    const list = smithList();
    const s = list[i - 1];
    if (!s || !window.__smith) return false;
    const res = window.__smith.buy(s.base);
    smithMsg = res.msg || '';
    smithMsgT = 2.8;
    if (res.ok) {
      smithIdx = i;
      saleStep = -1;
      say('pickup');
      saveHere();
      return true;
    }
    say('miss');
    return false;
  }

  // ---------------------------------------------------------------- merchant
  function openShop() {
    const shop = window.__shop;
    const run = GAME.run;
    if (!shop || !run) return false;
    // the keeper needs a place by a gate; the hall's own gate will do
    // the keeper only needs a gate to stand by; the pack behind it is the run's
    shopStub = { level: { gate: { x: 0, y: 0 }, groundY: 0 }, levelIndex: GAME.levelIndex, run };
    shop.spawn(shopStub);
    shopIdx = 0;
    return true;
  }

  function shopStock() {
    const shop = window.__shop;
    return (shop && shop.stock) ? shop.stock : [];
  }

  function buyStock(i) {
    const shop = window.__shop;
    const o = shopStock()[i];
    if (!shop || !o) return false;
    if (!shopStub || shopStub.run !== GAME.run) openShop();
    // the shop always reads GAME, so lend it the hall's stand-in for a moment
    const lvl = GAME.level;
    GAME.level = shopStub.level;
    try { shop.buy(i); } finally { GAME.level = lvl; }
    shopMsg = shop.feedback || '';
    shopMsgT = 2.2;
    if (o.sold) saveHere();
    return true;
  }

  // ---------------------------------------------------------------- gold vault
  function vaultMsgShow(text) {
    vaultMsg = text || '';
    vaultMsgT = 3;
  }

  function openVault() {
    vaultMode = 'deposit';
    vaultAmount = '';
    vaultMsg = '';
    vaultWho = 1;
    const list = vaultKnights();
    const mine = (window.__party && (window.__party.menuWho | 0)) || 1;
    if (list.some(k => k.who === mine)) vaultWho = mine;
    say('cast');
    return true;
  }

  function vaultSelect(who) {
    const list = vaultKnights();
    if (!list.some(k => k.who === who)) return false;
    vaultWho = who;
    vaultAmount = '';
    vaultMsg = '';
    say('swing');
    return true;
  }

  function vaultSetAmount(text) {
    const raw = String(text == null ? '' : text).replace(/[^0-9]/g, '').slice(0, 9);
    vaultAmount = raw;
    vaultMsg = '';
    return vaultAmount;
  }

  function vaultNumber() {
    const n = parseInt(vaultAmount, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  // a pad cannot type digits: the D-pad sets the amount in steps, X takes the
  // whole balance and Y swaps between deposit and withdraw
  function vaultStep(n) {
    const next = Math.max(0, Math.min(999999999, vaultNumber() + n));
    vaultSetAmount(String(next));
    say('swing');
  }

  function vaultTransfer(kind, amount) {
    const run = vaultRun();
    if (!run) { vaultMsgShow('NO KNIGHT OWNS THIS VAULT'); return false; }
    const n = Math.floor(Number(amount));
    if (!Number.isFinite(n) || n <= 0) { vaultMsgShow('TYPE AN AMOUNT FIRST'); say('miss'); return false; }
    const wallet = walletOf(run);
    const stored = vaultOf(run);
    if (kind === 'withdraw') {
      if (n > stored) { vaultMsgShow('THE VAULT HOLDS ONLY ' + stored + ' GOLD'); say('miss'); return false; }
      run.vaultGold = stored - n;
      run.gold = wallet + n;
    } else {
      if (n > wallet) { vaultMsgShow('THE PURSE HOLDS ONLY ' + wallet + ' GOLD'); say('miss'); return false; }
      run.gold = wallet - n;
      run.vaultGold = stored + n;
    }
    vaultAmount = '';
    vaultMsgShow((kind === 'withdraw' ? 'WITHDREW ' : 'STORED ') + n + ' GOLD');
    say('pickup');
    saveHere();
    return true;
  }

  function vaultDeposit(n) { vaultMode = 'deposit'; return vaultTransfer('deposit', n); }
  function vaultWithdraw(n) { vaultMode = 'withdraw'; return vaultTransfer('withdraw', n); }

  function vaultKeyInput() {
    for (let i = 0; i <= 9; i++) {
      if (just['Digit' + i] || just['Numpad' + i]) {
        vaultSetAmount(vaultAmount + String(i));
        say('swing');
        return true;
      }
    }
    if (just.Backspace) {
      vaultSetAmount(vaultAmount.slice(0, -1));
      say('swing');
      return true;
    }
    return false;
  }

  function updateVault() {
    if (vaultMsgT > 0) vaultMsgT = Math.max(0, vaultMsgT - (1 / 60));

    // the pad sets the amount without a number row
    const ps = (window.__pad && window.__pad.state) ? window.__pad.state : null;
    if (ps) {
      if (ps.nextTab) { vaultStep(100); return; }
      if (ps.prevTab) { vaultStep(-100); return; }
      if (ps.light) {
        const run = vaultRun();
        if (run) { vaultSetAmount(String(vaultMode === 'withdraw' ? vaultOf(run) : walletOf(run))); say('swing'); }
        return;
      }
      if (ps.cast) {
        vaultMode = vaultMode === 'withdraw' ? 'deposit' : 'withdraw';
        vaultSetAmount('');
        say('swing');
        return;
      }
    }
    if (just.ArrowUp) { vaultStep(1); return; }
    if (just.ArrowDown) { vaultStep(-1); return; }
    if (just.ArrowLeft) { vaultStep(-10); return; }
    if (just.ArrowRight) { vaultStep(10); return; }

    // mouse and touch: every control on the panel is a real target
    if (mouse.justDown) {
      const L = vaultLayout();
      for (const tab of L.tabs) {
        if (inRect(mouse.x, mouse.y, tab)) { vaultSelect(tab.who); return; }
      }
      if (inRect(mouse.x, mouse.y, L.deposit)) { vaultMode = 'deposit'; say('swing'); return; }
      if (inRect(mouse.x, mouse.y, L.withdraw)) { vaultMode = 'withdraw'; say('swing'); return; }
      if (inRect(mouse.x, mouse.y, L.all)) {
        const run = vaultRun();
        if (run) vaultSetAmount(String(vaultMode === 'withdraw' ? vaultOf(run) : walletOf(run)));
        say('swing');
        return;
      }
      if (inRect(mouse.x, mouse.y, L.confirm)) { vaultTransfer(vaultMode, vaultNumber()); return; }
      for (const k of vaultKeys()) {
        if (!inRect(mouse.x, mouse.y, k)) continue;
        if (k.value === 'clear') vaultSetAmount('');
        else if (k.value === 'all') {
          const run = vaultRun();
          if (run) vaultSetAmount(String(vaultMode === 'withdraw' ? vaultOf(run) : walletOf(run)));
        } else vaultSetAmount(vaultAmount + String(k.value));
        say('swing');
        return;
      }
    }

    if (just.KeyD) { vaultMode = 'deposit'; say('swing'); return; }
    if (just.KeyW) { vaultMode = 'withdraw'; say('swing'); return; }
    if (just.BracketLeft) { vaultSelect(vaultWho > 1 ? vaultWho - 1 : 4); return; }
    if (just.BracketRight) { vaultSelect(vaultWho < 4 ? vaultWho + 1 : 1); return; }
    if (vaultKeyInput()) return;
    if (just.KeyA) {
      const run = vaultRun();
      if (run) vaultSetAmount(String(vaultMode === 'withdraw' ? vaultOf(run) : walletOf(run)));
      return;
    }
    if (just.Enter || just.Space) { vaultTransfer(vaultMode, vaultNumber()); return; }
  }

  // ---------------------------------------------------------------- friends
  const FRIEND_NAME = {
    dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC HOLLIDAY', chief: 'MASTER CHIEF'
  };
  const FRIEND_NOTE = {
    dragon: 'Burns what you point at. One call in a level.',
    beatrix: 'Fights at your side. Does not miss.',
    doc: 'Rides with you and shoots. Complains.',
    chief: 'Toggles in and out of the fight.'
  };

  function friends() {
    // the hall is for companions; caught creatures are called from the panel
    const list = (window.__summon && window.__summon.list) ? window.__summon.list.slice() : [];
    return list.filter(id => id.indexOf('gb:') !== 0);
  }

  function pickFriend() {
    const list = friends();
    if (!list.length) return false;
    const s = window.__summon;
    s.pick = Math.max(0, Math.min(friendSel, list.length - 1));
    say('pickup');
    notice = (FRIEND_NAME[list[friendSel]] || 'FRIEND') + ' ANSWERS YOUR CALL';
    noticeT = 2.6;
    return true;
  }

  // ---------------------------------------------------------------- training
  function swing() {
    const run = GAME.run;
    if (!run) return false;
    let st = null;
    try { st = computeStats(run); } catch (e) { st = null; }
    const base = st ? st.dmg : 6;
    const dmg = Math.max(1, Math.round(base * (0.92 + Math.random() * 0.16)));
    postLast = dmg;
    postTotal += dmg;
    postHits++;
    postT = Math.max(0.2, postT + 0.55);
    postFlash = 0.18;
    postHp -= dmg;
    if (postHp <= 0) {
      postHp = POST_HP;
      postHits = 0;
      notice = 'THE POST IS SPLINTERED  ·  A FRESH ONE IS RAISED';
      noticeT = 2.4;
    }
    say('hit');
    return true;
  }

  function cycleWeapon(dir) {
    const run = GAME.run;
    if (!run || !run.inventory) return false;
    const list = run.inventory.filter(it => it && it.kind === 'weapon');
    if (!list.length) return false;
    let at = list.indexOf(run.equipped.weapon);
    if (at < 0) at = 0;
    at = (at + (dir < 0 ? -1 : 1) + list.length) % list.length;
    run.equipped.weapon = list[at];
    try { refreshStats(); } catch (e) { /* ignore */ }
    say('swing');
    return true;
  }

  // ---------------------------------------------------------------- trophies
  function felled() {
    const h = (typeof window !== 'undefined') ? window.__helmets : null;
    return (h && h.bosses) ? h.bosses.slice() : [];
  }

  function kings() {
    const out = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      const l = (typeof LEVELS !== 'undefined') ? LEVELS[i] : null;
      out.push({ i, name: l ? String(l.boss.name) : 'BOSS ' + (i + 1), dead: felled().indexOf(i) >= 0 });
    }
    return out;
  }

  function journalCount(id) {
    const j = window.__journal;
    if (!j || !j.counts) return { got: 0, total: 0 };
    const c = j.counts().filter(x => x.id === id)[0];
    return c || { got: 0, total: 0 };
  }

  function foundWeapons() {
    const j = window.__journal;
    if (!j || !j.entries || !j.has) return [];
    return j.entries.filter(e => e.cat === 'weapons' && j.has(e.id));
  }

  // ---------------------------------------------------------------- input
  function panelBack() {
    panel = null;
    say('miss');
  }

  function stationNear() {
    const p = GAME.player;
    if (!p) return null;
    const px = p.x + p.w / 2;
    let best = null, bd = REACH;
    for (const s of STATIONS) {
      const d = Math.abs(folkX(s) - px);
      if (d <= bd) { bd = d; best = s; }
    }
    return best;
  }

  function atExit() {
    const p = GAME.player;
    if (!p) return false;
    return Math.abs(EXIT_X - (p.x + p.w / 2)) < REACH;
  }

  function usePressed() {
    return !!(just.KeyE || just.Enter || (typeof K !== 'undefined' && K.interact && K.interact()));
  }

  function startTalk(s) {
    if (!s) return false;
    talk = { id: s.id, page: 0 };
    showTalkLine();
    say('swing');
    if (s.id === 'smith') {
      try { if (window.__journal && window.__journal.record) window.__journal.record('blacksmith', true); } catch (e) { /* no book */ }
    }
    return true;
  }

  function showTalkLine() {
    if (!talk) return;
    const f = FOLK[talk.id];
    if (!f) return;
    const line = f.lines[Math.min(talk.page, f.lines.length - 1)];
    GAME.banner = { text: line.who, sub: line.text, t: 8, color: ACCENT[talk.id] || '#e8bd63' };
  }

  function updateTalk() {
    const f = FOLK[talk.id];
    if (!f) { talk = null; return; }
    if (just.Escape || just.Backspace) { talk = null; say('miss'); return; }
    if (!usePressed() && !just.Space) return;
    talk.page++;
    if (talk.page >= f.lines.length) {
      const id = talk.id;
      talk = null;
      openPanel(id);
      return;
    }
    showTalkLine();
    say('swing');
  }

  function updatePanel() {
    const id = panel;
    if (just.Escape || just.Backspace) { panelBack(); return; }
    if (mouse.justDown && inRect(mouse.x, mouse.y, BACK)) { panelBack(); return; }

    if (id === 'gate') {
      if (returnState) {
        if (just.Enter || just.Space || K.interact && K.interact()) { returnToGame(); return; }
        if (just.KeyN) { say2('RETURN TO THE ROAD FIRST'); }
        return;
      }
      if (just.Enter || just.Space || K.interact && K.interact()) { enterCampaign(false); return; }
      if (just.KeyN) { enterCampaign(true); return; }
      if (just.KeyT || just.KeyQ) { quests = !quests; say('swing'); }
      return;
    }

    if (id === 'smith') {
      // right after a sale the smith has three more things to say
      if (saleStep >= 0) {
        if (just.Enter || just.Space || just.KeyR || (K.interact && K.interact())) { nextSaleLine(); }
        return;
      }
      const rows = 1 + smithList().length;
      if (smithIdx >= rows) smithIdx = Math.max(0, rows - 1);
      if (just.ArrowUp || just.KeyW) { smithIdx = (smithIdx + rows - 1) % rows; say('swing'); return; }
      if (just.ArrowDown || just.KeyS) { smithIdx = (smithIdx + 1) % rows; say('swing'); return; }
      if (mouse.justDown) {
        const hit = smithRowAt(mouse.x, mouse.y);
        if (hit >= 0) { smithIdx = hit; say('swing'); return; }
      }
      if (just.Enter || just.Space) { buySmith(smithIdx); return; }
      if (just.ArrowRight || just.ArrowLeft || just.KeyR) {
        smithLine = (smithLine + 1) % SMITH_LINES.length;
        say('swing');
      }
      return;
    }

    if (id === 'journal') {
      if (just.Enter || just.Space) { openJournal(); return; }
      return;
    }

    if (id === 'trophy') {
      return;
    }

    if (id === 'friends') {
      const list = friends();
      if (!list.length) return;
      if (just.ArrowUp || just.KeyW) { friendSel = (friendSel + list.length - 1) % list.length; say('swing'); }
      if (just.ArrowDown || just.KeyS) { friendSel = (friendSel + 1) % list.length; say('swing'); }
      if (just.Enter || just.Space) { pickFriend(); return; }
      return;
    }

    if (id === 'vault') {
      updateVault();
      return;
    }

    if (id === 'merchant') {
      const stock = shopStock();
      if (!stock.length) return;
      if (just.ArrowUp || just.KeyW) { shopIdx = (shopIdx + stock.length - 1) % stock.length; say('swing'); }
      if (just.ArrowDown || just.KeyS) { shopIdx = (shopIdx + 1) % stock.length; say('swing'); }
      if (just.Enter || just.Space) { buyStock(shopIdx); return; }
      return;
    }

    if (id === 'training') {
      if (just.Enter || just.Space || just.KeyJ) { swing(); return; }
      if (just.ArrowUp || just.KeyW) { cycleWeapon(-1); return; }
      if (just.ArrowDown || just.KeyS) { cycleWeapon(1); return; }
      if (just.KeyR) { postHp = POST_HP; postHits = 0; postTotal = 0; postT = 0; say('pickup'); }
      return;
    }
  }

  function openJournal() {
    if (window.__journal && window.__journal.open) {
      window.__journal.open();
      say('cast');
    }
  }

  function openPanel(id) {
    if (id === 'journal') { openJournal(); return true; }
    // the Trophy Room and the Gathering Hall are places, not panels:
    // step through the arch and walk the room itself.
    if (id === 'trophy' && window.__ngrewards && window.__ngrewards.enter) {
      if (window.__ngrewards.enter()) return true;
    }
    if (id === 'gathering' && window.__gatheringhall && window.__gatheringhall.enter) {
      if (window.__gatheringhall.enter()) return true;
      return false;
    }
    if (id === 'merchant') openShop();
    if (id === 'smith') { smithMsg = ''; saleStep = -1; smithIdx = 0; }
    if (id === 'friends') friendSel = 0;
    if (id === 'vault') openVault();
    if (id === 'training') { postFlash = 0; }
    panel = id;
    say('cast');
    return true;
  }

  function updateKeep(dt) {
    const g = GAME;
    t += dt;
    g.time += dt;
    if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);
    if (noticeT > 0) { noticeT = Math.max(0, noticeT - dt); }
    if (smithMsgT > 0) { smithMsgT = Math.max(0, smithMsgT - dt); }
    if (shopMsgT > 0) { shopMsgT = Math.max(0, shopMsgT - dt); }
    if (postFlash > 0) postFlash = Math.max(0, postFlash - dt);

    if (panel) {
      // the journal takes the screen; the Keep waits behind it
      if (GAME.mode === 'journal') return;
      if (panel === 'journal') { panel = null; return; }
      updatePanel();
      return;
    }

    // a keeper who is speaking has the floor
    if (talk) { updateTalk(); return; }

    if (returnState && just.KeyR) { returnToGame(); return; }
    if (just.KeyN || (mouse.justDown && inRect(mouse.x, mouse.y, NAME_BTN))) { rename(); return; }
    if (just.Escape || just.Backspace) { closeKeep(); return; }

    if (mouse.justDown && inRect(mouse.x, mouse.y, RETURN_BTN)) {
      if (returnState) returnToGame();
      else closeKeep();
      return;
    }

    if (atExit() && usePressed()) { closeKeep(); return; }
    const near = stationNear();
    if (near && usePressed()) { startTalk(near); return; }

    // a tap on a keeper the knight already stands beside starts the same talk
    if (mouse.justDown) {
      const wx = mouse.x + (g.cam ? g.cam.x : 0);
      const px = g.player ? g.player.x + g.player.w / 2 : -9999;
      for (const s of STATIONS) {
        if (Math.abs(wx - folkX(s)) < 50 && Math.abs(px - folkX(s)) < REACH + 60) {
          startTalk(s);
          return;
        }
      }
    }

    // the same walk, gravity, jump and collision the campaign uses
    const p = g.player;
    if (p) {
      updatePlayer(g, dt);
      const target = clamp(p.x + p.w / 2 - W * 0.45, 0, Math.max(0, g.level.width - W + CAM_PAN));
      g.cam.x = lerp(g.cam.x, target, 1 - Math.pow(0.0016, dt));
    }
    updateParticles(g, dt);
  }

  // the knight's name: set here, kept with the slot, never a reset
  function knightName() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    return (nm && nm.text) ? String(nm.text) : 'The Tarnished';
  }

  function rename() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    if (!nm || !nm.from) { notice = 'THE NAME IS NOT AVAILABLE HERE'; noticeT = 3; say('miss'); return; }
    if (nm.from('keep', { fresh: false })) { say('cast'); return; }
    notice = 'THE NAME IS NOT AVAILABLE HERE';
    noticeT = 3;
    say('miss');
  }

  // ---------------------------------------------------------------- art
  // the wall of the hall, drawn in world space so it scrolls with the knight
  function hallWall() {
    const cam = GAME.cam.x;
    const x0 = Math.max(-40, Math.floor(cam / 48) * 48 - 48);
    const x1 = Math.min(HALL_W + 48, cam + W + 48);
    for (let y = 44; y < FLOOR_Y; y += 22) {
      const off = (Math.floor(y / 22) % 2) * 24;
      for (let x = x0; x < x1; x += 48) {
        rect(x + off, y, 46, 20, 'rgba(255,255,255,0.012)');
        rect(x + off, y + 20, 46, 1, 'rgba(0,0,0,0.32)');
        rect(x + off + 46, y, 2, 21, 'rgba(0,0,0,0.22)');
      }
    }
    rect(x0, 40, x1 - x0, 6, 'rgba(0,0,0,0.5)');
    rect(x0, 96, x1 - x0, 2, 'rgba(60,66,84,0.7)');
  // the long carpet from the gate to the door out
    rect(140, FLOOR_Y - 3, EXIT_X - 140, 3, 'rgba(120,32,32,0.30)');
    rect(140, FLOOR_Y - 3, EXIT_X - 140, 1, 'rgba(200,80,80,0.35)');
  }

  // the solid wall past the door out, so the hall still ends in stone when
  // the camera pans past the last arch
  function endWall() {
    const x0 = EXIT_X + 40;
    const x1 = x0 + 640;
    rect(x0, 0, x1 - x0, H, '#0a0c12');
    for (let y = 46; y < FLOOR_Y; y += 22) {
      const off = (Math.floor(y / 22) % 2) * 24;
      for (let x = x0 + off; x < x1; x += 48) {
        rect(x, y, 46, 20, 'rgba(255,255,255,0.018)');
        rect(x, y + 20, 46, 1, 'rgba(0,0,0,0.30)');
        rect(x + 46, y, 2, 21, 'rgba(0,0,0,0.22)');
      }
    }
    rect(x0, 0, 7, H, '#151824');
    rect(x0, 0, 1, H, '#2a2e3c');
    rect(x0 + 7, 96, x1 - x0 - 7, 2, 'rgba(60,66,84,0.6)');
    rect(x0, FLOOR_Y - 3, x1 - x0, 3, '#14161e');
  }

  function torch(x, y) {
    const f = Math.sin(t * 7 + x) * 1.2;
    rect(x - 1, y, 2, 9, '#3a2d20');
    rect(x - 3, y - 2, 6, 3, '#4a3423');
    rect(x - 2, y - 8 + f, 4, 7, '#ff8a3d');
    rect(x - 1, y - 10 + f, 2, 6, '#ffd76a');
    try { hvGlow(x, y - 6, 26, '#ffb35c', 0.16); } catch (e) { /* ignore */ }
  }


  function icon(id, cx, cy, k, lit) {
    const c = lit ? ACCENT[id] : '#5a6070';
    const dark = lit ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.5)';
    const p = (x, y, w, h, col) => rect(cx + x * k, cy + y * k, w * k, h * k, col);
    if (id === 'gate') {
      p(-11, -12, 4, 24, '#3a3e4e'); p(7, -12, 4, 24, '#3a3e4e');
      p(-11, -14, 22, 4, '#3a3e4e'); p(-7, -6, 14, 18, dark);
      for (let i = 0; i < 4; i++) p(-6 + i * 4, -4, 1, 14, c + '99');
      p(-2, -2, 4, 4, c);
    } else if (id === 'smith') {
      p(-11, 2, 22, 5, c); p(-6, -3, 12, 5, c); p(-2, -12, 4, 9, '#6b4a2f');
      p(4, -13, 7, 4, '#8a8a98'); p(-11, 7, 22, 3, dark);
    } else if (id === 'journal') {
      p(-12, -8, 24, 16, '#3a2d20'); p(-11, -7, 10, 14, '#e6ddc8'); p(1, -7, 10, 14, '#e6ddc8');
      p(-1, -8, 2, 16, '#6b4a2f');
      p(-8, -3, 5, 1, '#8a8172'); p(-8, 0, 5, 1, '#8a8172'); p(3, -3, 5, 1, '#8a8172'); p(3, 0, 5, 1, '#8a8172');
    } else if (id === 'trophy') {
      p(-8, -10, 16, 8, c); p(-8, -12, 3, 4, c); p(5, -12, 3, 4, c);
      p(-3, -2, 6, 6, c); p(-7, 4, 14, 3, '#8a6a1e'); p(-9, 7, 18, 3, '#6b4a2f');
      p(-2, -8, 4, 4, '#ffe9a8');
    } else if (id === 'gathering' || id === 'friends') {
      // a fire, a table, and a small green screen at the back of the room
      p(-12, -4, 24, 3, '#5a3d28'); p(-8, -1, 2, 8, '#3a2818'); p(6, -1, 2, 8, '#3a2818');
      p(-3, -13, 6, 9, '#ff8a3d'); p(-2, -15, 4, 5, '#ffd76a');
      p(9, -9, 6, 6, '#12241a'); p(11, -7, 3, 2, c);
      p(-10, -10, 5, 5, c); p(2, -10, 5, 5, c);
    } else if (id === 'merchant') {
      p(-10, -4, 10, 10, '#c8a03a'); p(-7, -1, 4, 4, '#6b4a1e');
      p(2, -10, 9, 16, '#6b4a2f'); p(3, -12, 7, 3, '#8a6a3a'); p(5, -9, 1, 12, '#8a6a3a');
    } else if (id === 'vault') {
      p(-12, -10, 24, 20, '#4a3a22'); p(-9, -7, 18, 14, '#2a2418');
      p(-4, -3, 8, 8, c); p(-1, -1, 2, 2, '#fff2c0');
      p(-14, 8, 28, 3, '#8a6a1e'); p(-10, 3, 2, 6, '#8a8a98'); p(8, 3, 2, 6, '#8a8a98');
    } else if (id === 'training') {
      p(-1, -14, 3, 20, '#c8d0e0'); p(-5, 5, 11, 2, '#8a6a3a'); p(-2, 7, 5, 5, '#4a3018');
      p(6, -2, 3, 14, '#6b4a2f'); p(4, -6, 7, 5, '#8a6a3a');
    }
  }

  // the bonfire by the gate: a real log pile with its feet on the floor
  function bonfireAt(cx, feet) {
    const f = Math.sin(t * 6) * 1.8;
    rect(cx - 18, feet - 6, 36, 6, '#2a231c');
    rect(cx - 15, feet - 12, 30, 7, '#3a2d20');
    rect(cx - 12, feet - 16, 24, 5, '#4a3423');
    for (let i = 0; i < 5; i++) {
      rect(cx - 17 + i * 8, feet - 9, 6, 4, i % 2 ? '#6b4a2f' : '#54402a');
    }
    rect(cx - 8, feet - 32, 16, 18, '#ff6a2b');
    rect(cx - 5, feet - 38 + f * 0.6, 10, 22, '#ff8a3d');
    rect(cx - 3, feet - 46 + f, 6, 20, '#ffd76a');
    rect(cx - 1, feet - 40, 2, 12, '#fff2c0');
    try { hvGlow(cx, feet - 24, 74, '#ff9a4d', 0.26); } catch (e) { /* ignore */ }
    for (let i = 0; i < 7; i++) {
      const a = t * 0.8 + i * 1.3;
      const x = cx + Math.cos(a) * 18;
      const y = feet - 48 - ((t * 20 + i * 13) % 40);
      rect(x, y, 1, 1, i % 2 ? '#ffd76a' : '#ff8a3d');
    }
  }


  // a small diorama inside every recess: the arch is a door onto its place
  function archScene(id, b, on) {
    const x = b.x + 5, y = b.y + 8, w = b.w - 10, h = b.h - 14;
    const dim = on ? 1 : 0.55;
    const a = (v) => Math.round(255 * v * dim);
    if (id === 'gate') {
      // the courtyard beyond: night sky, towers, a raised portcullis
      rect(x, y, w, h, 'rgba(10,14,26,' + (0.85 * dim) + ')');
      rect(x + w - 22, y + 10, 10, 10, 'rgba(232,221,180,' + (0.25 * dim) + ')');
      rect(x + 6, y + 26, 14, h - 26, 'rgba(24,28,40,' + (0.9 * dim) + ')');
      rect(x + w - 18, y + 30, 12, h - 30, 'rgba(20,24,36,' + (0.9 * dim) + ')');
      for (let i = 0; i < 6; i++) rect(x + 6 + i * 10, y + h - 26, 2, 26, 'rgba(120,126,146,' + (0.35 * dim) + ')');
      rect(x + 4, y + h - 26, w - 8, 2, 'rgba(140,146,166,' + (0.4 * dim) + ')');
      rect(x + 8, y + h - 8, w - 16, 8, 'rgba(48,50,60,' + (0.7 * dim) + ')');
    } else if (id === 'smith') {
      rect(x, y, w, h, 'rgba(20,12,8,' + (0.9 * dim) + ')');
      const fl = Math.sin(t * 7 + 1) * 1.4;
      rect(x + w / 2 - 10, y + h - 46, 20, 30, 'rgba(255,106,43,' + (0.35 * dim) + ')');
      rect(x + w / 2 - 6, y + h - 52 + fl, 12, 26, 'rgba(255,138,61,' + (0.5 * dim) + ')');
      rect(x + w / 2 - 3, y + h - 58 + fl, 6, 22, 'rgba(255,215,106,' + (0.7 * dim) + ')');
      rect(x + 6, y + h - 20, 20, 5, 'rgba(58,62,78,' + (0.9 * dim) + ')');
      rect(x + 12, y + 14, 2, 18, 'rgba(138,138,152,' + (0.5 * dim) + ')');
    } else if (id === 'journal') {
      rect(x, y, w, h, 'rgba(14,12,10,' + (0.9 * dim) + ')');
      for (let r = 0; r < 4; r++) {
        const sy = y + 14 + r * 26;
        rect(x + 4, sy + 18, w - 8, 2, 'rgba(90,70,44,' + (0.8 * dim) + ')');
        for (let k = 0; k < 7; k++) {
          const bh = 10 + ((r * 7 + k * 3) % 7);
          rect(x + 7 + k * 8, sy + 18 - bh, 5, bh, 'rgba(' + a(0.55) + ',' + a(0.45) + ',' + a(0.3) + ',0.9)');
        }
      }
    } else if (id === 'trophy') {
      rect(x, y, w, h, 'rgba(16,13,10,' + (0.9 * dim) + ')');
      const dead = felled();
      for (let i = 0; i < 3; i++) {
        const bx2 = x + 8 + i * 20;
        const lit = dead.length > i;
        rect(bx2, y + 6, 2, 6, 'rgba(120,110,90,' + (0.6 * dim) + ')');
        rect(bx2 - 2, y + 12, 15, 34, lit ? 'rgba(232,189,99,' + (0.45 * dim) + ')' : 'rgba(70,66,60,' + (0.5 * dim) + ')');
        rect(bx2 + 3, y + 20, 5, 5, lit ? 'rgba(255,235,180,' + (0.7 * dim) + ')' : 'rgba(40,38,34,0.6)');
      }
      rect(x + 8, y + h - 16, w - 16, 4, 'rgba(90,70,44,' + (0.8 * dim) + ')');
    } else if (id === 'gathering' || id === 'friends') {
      rect(x, y, w, h, 'rgba(18,13,9,' + (0.9 * dim) + ')');
      const fl = Math.sin(t * 5) * 1.2;
      // the hearth at the centre of the room
      rect(x + w / 2 - 16, y + h - 44, 32, 31, 'rgba(74,53,39,' + (0.9 * dim) + ')');
      rect(x + w / 2 - 10, y + h - 34, 20, 15, 'rgba(255,120,49,' + (0.28 * dim) + ')');
      rect(x + w / 2 - 6, y + h - 42 + fl, 12, 16, 'rgba(255,176,90,' + (0.5 * dim) + ')');
      // a table with two friends at it
      rect(x + 8, y + h - 26, 30, 3, 'rgba(90,61,40,' + (0.9 * dim) + ')');
      for (let i = 0; i < 2; i++) {
        const fx = x + 10 + i * 16;
        rect(fx, y + h - 38, 8, 12, 'rgba(42,46,60,' + (0.9 * dim) + ')');
        rect(fx + 1, y + h - 44, 6, 6, 'rgba(160,140,118,' + (0.7 * dim) + ')');
      }
      // the creature PC at the back, green screen lit
      rect(x + w - 24, y + h - 26, 16, 18, 'rgba(34,30,26,' + (0.95 * dim) + ')');
      rect(x + w - 22, y + h - 32, 12, 7, 'rgba(18,36,26,' + (0.95 * dim) + ')');
      rect(x + w - 20, y + h - 30, 6, 2, 'rgba(127,232,160,' + (0.85 * dim) + ')');
    } else if (id === 'merchant') {
      rect(x, y, w, h, 'rgba(16,14,10,' + (0.9 * dim) + ')');
      for (let i = 0; i < 2; i++) {
        const lx = x + 12 + i * 28;
        rect(lx, y + 8, 1, 10, 'rgba(120,110,90,' + (0.6 * dim) + ')');
        rect(lx - 4, y + 18, 9, 8, 'rgba(255,196,110,' + (0.55 * dim) + ')');
      }
      rect(x + 8, y + h - 26, 24, 20, 'rgba(90,70,44,' + (0.7 * dim) + ')');
      rect(x + 34, y + h - 20, 18, 14, 'rgba(70,56,36,' + (0.7 * dim) + ')');
    } else if (id === 'vault') {
      rect(x, y, w, h, 'rgba(18,14,8,' + (0.95 * dim) + ')');
      // a round iron door with gold light under it
      const cx = x + w / 2, cy = y + h / 2 + 8;
      rect(cx - 24, cy - 28, 48, 52, 'rgba(58,46,28,' + (0.95 * dim) + ')');
      rect(cx - 18, cy - 22, 36, 40, 'rgba(24,20,14,' + (0.95 * dim) + ')');
      rect(cx - 12, cy - 16, 24, 28, 'rgba(74,58,30,' + (0.8 * dim) + ')');
      rect(cx - 5, cy - 8, 10, 10, 'rgba(255,215,106,' + (0.8 * dim) + ')');
      rect(cx - 2, cy - 5, 4, 4, 'rgba(255,242,192,' + (0.9 * dim) + ')');
      rect(cx - 22, cy + 26, 44, 5, 'rgba(138,106,30,' + (0.7 * dim) + ')');
      for (let i = 0; i < 5; i++) rect(cx - 18 + i * 9, cy + 21, 5, 4, 'rgba(232,189,99,' + (0.7 * dim) + ')');
      try { hvGlow(cx, cy, 60, '#ffd76a', 0.18 * dim); } catch (e) { /* ignore */ }
    } else if (id === 'training') {
      rect(x, y, w, h, 'rgba(14,16,18,' + (0.9 * dim) + ')');
      rect(x + 8, y + h - 34, w - 16, 2, 'rgba(120,110,90,' + (0.45 * dim) + ')');
      rect(x + 8, y + h - 20, w - 16, 2, 'rgba(120,110,90,' + (0.3 * dim) + ')');
      rect(x + w / 2 - 2, y + h - 46, 4, 30, 'rgba(90,58,34,' + (0.85 * dim) + ')');
      rect(x + w / 2 - 7, y + h - 43, 14, 10, 'rgba(200,188,164,' + (0.7 * dim) + ')');
    }
  }

  // the deeds of the vigil, hung along the top wall

  // slow dust in the torchlight, so the hall is never still

  // the friends stand in the hall once they have joined the vigil
  function hallFolk() {
    const list = friends();
    if (!list.length) return;
    const baseX = folkX(STATIONS[4]);
    for (let i = 0; i < Math.min(3, list.length); i++) {
      const x = baseX - 74 + i * 40;
      const bob = Math.round(Math.sin(t * 1.8 + i) * 1.2);
      try { hvShadowBlob(x, FLOOR_Y, 11, 2.8, 0.35); } catch (e) { /* ignore */ }
      friendSprite(list[i], x - 9, FLOOR_Y - 26 + bob);
    }
  }

  // the finished blade on show beside its maker, hung at eye level
  function bladeCase() {
    if (!ownsGodsbane()) return;
    const x = folkX(STATIONS[1]) + 62, y = FLOOR_Y - 118;
    const mc = mythicColor();
    rect(x, y, 20, 34, 'rgba(24,16,10,0.9)');
    rect(x, y, 20, 1, mc + '99');
    rect(x + 8, y + 4, 2, 24, '#ffd9a0');
    rect(x + 6, y + 3, 6, 3, mc);
    rect(x + 5, y + 28, 9, 2, '#8a6a3a');
    try { hvGlow(x + 9, y + 16, 30, mc, 0.16); } catch (e) { /* ignore */ }
  }

  function drawKeep() {
    const g = GAME;
    const cam = g.cam ? g.cam.x : 0;
    // the night behind the hall
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0b0d14');
    grd.addColorStop(0.55, '#141622');
    grd.addColorStop(1, '#0a0b11');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // far columns, slower than the hall, so the room has depth
    for (let i = 0; i < 12; i++) {
      const x = Math.round(i * 300 - cam * 0.32);
      if (x < -120 || x > W + 120) continue;
      rect(x, 52, 46, FLOOR_Y - 52, '#10121a');
      rect(x, 52, 46, 5, '#191c27');
      rect(x + 9, 64, 28, FLOOR_Y - 76, '#0a0c13');
    }

    const sx = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
    ctx.save();
    ctx.translate(Math.round(-cam + sx), 0);

    hallWall();
    endWall();
    for (let i = 0; i < 9; i++) torch(120 + i * 300, 150);
    drawPlats(g);
    const near = stationNear();
    for (const s of STATIONS) drawStation(s, near === s);
    drawExitArch();
    bonfireAt(120, FLOOR_Y);
    hallFolk();
    bladeCase();
    for (const s of STATIONS) drawFolk(s.id, folkX(s), FLOOR_Y, near === s);
    drawWorldPrompts();
    if (g.player) drawPlayer(g, g.player);
    drawParticles(g);
    ctx.restore();

    if (g.player) drawHUD(g);
    drawHallUI();
    dialogueBanner(g);
    if (panel) drawPanel();
  }

  // the game's own banner is the game's own dialogue, but its art only draws
  // in play mode: lend it that mode for this frame and put the Keep back
  function dialogueBanner(g) {
    if (!g.banner) return;
    const mode = g.mode;
    g.mode = 'play';
    try { drawBanner(g); } finally { g.mode = mode; }
  }

  // ---------------------------------------------------------------- keepers
  // The keepers speak through the same banner the hidden rooms use, and the
  // same "E · TALK" prompt. A talk ends at the service the keeper offers.
  const FOLK = {
    gate: {
      name: 'THE GATEKEEPER',
      lines: [
        { who: 'THE GATEKEEPER', text: 'The road is where you left it. It has not moved an inch.' },
        { who: 'THE GATEKEEPER', text: 'Say the word and the gate puts you back on that exact stone.' }
      ]
    },
    smith: {
      name: 'THE BLACKSMITH',
      lines: [
        { who: 'THE BLACKSMITH', text: "You've come a long way to buy something that'll probably get you killed." },
        { who: 'THE BLACKSMITH', text: 'The forge is hot. Let me show you what the coals can do.' }
      ]
    },
    journal: {
      name: 'THE SCRIBE',
      lines: [
        { who: 'THE SCRIBE', text: 'Every king you fell is a page. Every death is a stain I keep.' },
        { who: 'THE SCRIBE', text: 'The book is open. Read what the vigil has written.' }
      ]
    },
    trophy: {
      name: 'THE HERALD',
      lines: [
        { who: 'THE HERALD', text: 'They will not remember your name. The hall will.' },
        { who: 'THE HERALD', text: 'Walk through. Every cycle leaves a trophy on its plinth.' }
      ]
    },
    gathering: {
      name: 'THE HALL WARDEN',
      lines: [
        { who: 'THE HALL WARDEN', text: 'Every friend in this hall came to you on the road, and stayed.' },
        { who: 'THE HALL WARDEN', text: 'The fire is lit, the pets have a rug, and the creature PC waits at the back.' }
      ]
    },
    friends: {
      name: 'THE WARDEN',
      lines: [
        { who: 'THE WARDEN', text: 'Every friend in this hall came to you on the road, and stayed.' },
        { who: 'THE WARDEN', text: 'Choose who answers your call. The rest still fight beside you.' }
      ]
    },
    merchant: {
      name: 'THE WAYFARER',
      lines: [
        { who: 'THE WAYFARER', text: 'Gold is heavy. Wares are light. Let me help you with that.' },
        { who: 'THE WAYFARER', text: 'The stall is open. Everything here was carried a long way.' }
      ]
    },
    vault: {
      name: 'THE VAULT KEEPER',
      lines: [
        { who: 'THE VAULT KEEPER', text: 'The road takes a purse. It has never taken this door.' },
        { who: 'THE VAULT KEEPER', text: 'Put the heavy gold inside. Come back for it when the road is kinder.' }
      ]
    },
    training: {
      name: 'THE MASTER-AT-ARMS',
      lines: [
        { who: 'THE MASTER-AT-ARMS', text: 'Strike the post. The post does not strike back, and it does not lie.' },
        { who: 'THE MASTER-AT-ARMS', text: 'Show me the weapon. I will tell you what it is worth.' }
      ]
    }
  };

  const FOLK_LOOK = {
    gate: { body: '#3a4054', trim: '#8fd8ff', helm: true, prop: 'spear' },
    smith: { body: '#4a3428', trim: '#ff8a4d', helm: false, prop: 'hammer' },
    journal: { body: '#2c2a3a', trim: '#8fd8ff', helm: false, prop: 'book' },
    trophy: { body: '#3a2c1c', trim: '#e8bd63', helm: true, prop: 'pennant' },
    gathering: { body: '#3a2c20', trim: '#ffb35c', helm: false, prop: 'lantern' },
    friends: { body: '#243428', trim: '#7fd2a0', helm: false, prop: 'lantern' },
    merchant: { body: '#2f5a3a', trim: '#c8a03a', helm: false, prop: 'pack' },
    vault: { body: '#3a3222', trim: '#ffd76a', helm: true, prop: 'key' },
    training: { body: '#3a3030', trim: '#c88f8f', helm: true, prop: 'sword' }
  };

  // one keeper, drawn with the same block art as the rest of the game
  function drawFolk(id, x, feet, lit) {
    const look = FOLK_LOOK[id] || FOLK_LOOK.gate;
    const bob = Math.sin(t * 1.9 + x * 0.01) * 1.2;
    const y = feet - 42 + bob;
    try { hvShadowBlob(x, feet, 13, 3.2, 0.38); } catch (e) { /* ignore */ }
    rect(x - 6, y + 30, 4, 12, '#141722');
    rect(x + 2, y + 30, 4, 12, '#141722');
    rect(x - 7, y + 41, 6, 2, '#0c0e14');
    rect(x + 1, y + 41, 6, 2, '#0c0e14');
    rect(x - 8, y + 12, 16, 20, look.body);
    rect(x - 8, y + 12, 16, 1, look.trim + 'aa');
    rect(x - 8, y + 24, 16, 3, 'rgba(0,0,0,0.35)');
    rect(x - 11, y + 15, 3, 14, look.body);
    rect(x + 8, y + 15, 3, 14, look.body);
    if (look.helm) {
      rect(x - 6, y, 12, 12, '#8a92a8');
      rect(x - 6, y + 5, 12, 2, '#1a1c22');
      rect(x + 1, y + 6, 2, 2, look.trim);
    } else {
      rect(x - 5, y + 2, 10, 10, '#c8a07a');
      rect(x - 6, y, 12, 4, look.body);
      rect(x + 2, y + 6, 2, 2, '#14161e');
    }
    if (look.prop === 'spear') {
      rect(x + 12, y - 18, 2, 60, '#6b4a2f');
      rect(x + 10, y - 22, 6, 5, '#c8d2e2');
    } else if (look.prop === 'hammer') {
      rect(x + 11, y + 14, 3, 22, '#6b4a2f');
      rect(x + 7, y + 10, 11, 6, '#8a8a98');
    } else if (look.prop === 'book') {
      rect(x - 16, y + 18, 9, 12, '#3a2d20');
      rect(x - 15, y + 19, 7, 10, '#e6ddc8');
    } else if (look.prop === 'pennant') {
      rect(x + 12, y + 2, 2, 40, '#6b4a2f');
      rect(x + 14, y + 2, 12, 8, look.trim + 'cc');
    } else if (look.prop === 'lantern') {
      rect(x + 11, y + 20, 6, 9, '#3a3e4e');
      rect(x + 12, y + 22, 4, 5, '#ffd76a');
      try { hvGlow(x + 14, y + 24, 26, '#ffd76a', 0.18); } catch (e) { /* ignore */ }
    } else if (look.prop === 'pack') {
      rect(x - 17, y + 10, 8, 22, '#5a3a1a');
      rect(x + 9, y + 12, 5, 18, '#4a3018');
    } else if (look.prop === 'sword') {
      rect(x + 12, y + 6, 2, 30, '#c8d0e0');
      rect(x + 10, y + 34, 6, 2, '#8a6a3a');
    } else if (look.prop === 'key') {
      rect(x + 12, y + 18, 2, 18, '#c8a03a');
      rect(x + 10, y + 14, 6, 6, '#ffd76a');
      rect(x + 16, y + 31, 5, 2, '#c8a03a');
      rect(x + 16, y + 26, 3, 2, '#c8a03a');
    }
    if (lit) { try { hvGlow(x, feet - 6, 34, look.trim, 0.10); } catch (e) { /* ignore */ } }
  }

  // one doorway of the hall, with its diorama, sigil and name
  function drawStation(s, near) {
    const cx = s.x;
    const b = { x: cx - ARCH.w / 2, y: ARCH.y, w: ARCH.w, h: ARCH.h };
    const c = ACCENT[s.id];
    rect(b.x - 8, b.y - 14, b.w + 16, b.h + 14, 'rgba(8,9,14,0.85)');
    rect(b.x, b.y, b.w, b.h, near ? '#191b24' : '#13141b');
    archScene(s.id, { x: b.x + 6, y: b.y + 10, w: b.w - 12, h: b.h - 16 }, near);
    rect(b.x - 6, b.y, 6, b.h, '#20222e');
    rect(b.x + b.w, b.y, 6, b.h, '#20222e');
    rect(b.x - 6, b.y, 1, b.h, '#3a3e4e');
    rect(b.x + b.w + 5, b.y, 1, b.h, '#3a3e4e');
    rect(b.x - 2, b.y - 8, b.w + 4, 8, '#2a2d3a');
    rect(b.x + 14, b.y - 14, b.w - 28, 6, '#2a2d3a');
    rect(b.x, b.y, b.w, 1, near ? c : '#2a2d3a');
    // the pennant over the door
    rect(cx - 12, 32, 24, 30, 'rgba(0,0,0,0.4)');
    rect(cx - 9, 32, 18, 24, c + '55');
    rect(cx - 9, 32, 18, 1, c + 'cc');
    // the name hangs on the door itself, clear of the HUD
    rect(cx - 46, b.y + 2, 92, 20, 'rgba(6,7,11,0.82)');
    rect(cx - 46, b.y + 2, 92, 1, near ? c : 'rgba(255,255,255,0.10)');
    text(s.label, cx, b.y + 5, s.label.length > 14 ? 5 : 6, near ? '#ffe6a8' : '#9aa3b2', 'center');
    text(s.sub, cx, b.y + 13, 5, near ? c : '#5f6879', 'center');
    icon(s.id, cx, b.y + 96, 2.2, near);
    try { hvGlow(cx, FLOOR_Y - 4, 62, c, near ? 0.12 : 0.05); } catch (e) { /* ignore */ }
  }

  // the door at the far end: the road out, or the way back to the fight
  function drawExitArch() {
    const x = EXIT_X;
    const y = FLOOR_Y;
    const back = !!returnState;
    rect(x - 36, y - 122, 72, 122, '#0a0b12');
    rect(x - 30, y - 116, 60, 116, back ? '#1b2a1c' : '#161820');
    rect(x - 30, y - 116, 60, 4, back ? '#7fd2a0' : '#3a3e4e');
    ctx.globalAlpha = 0.26 + Math.sin(t * 2.2) * 0.1;
    rect(x - 24, y - 108, 48, 104, back ? '#9fe86a' : '#ffd76a');
    ctx.globalAlpha = 1;
    rect(x - 34, y - 128, 68, 12, '#241e16');
    rect(x - 34, y - 128, 68, 1, back ? '#b6ff9a' : '#e8bd63');
    text(back ? 'RETURN TO THE GAME' : 'THE ROAD OUT', x, y - 126, 5, back ? '#b6ff9a' : '#e8bd63', 'center');
    try { hvGlow(x, y - 20, 46, back ? '#9fe86a' : '#ffd76a', 0.12); } catch (e) { /* ignore */ }
  }

  function promptKey() {
    return (window.__input && window.__input.pad && window.__input.pad()) ? 'LB' : 'E';
  }

  function drawWorldPrompts() {
    const near = stationNear();
    if (near) {
      rect(folkX(near) - 12, FLOOR_Y - 82, 24, 10, 'rgba(6,8,12,0.75)');
      text(promptKey(), folkX(near), FLOOR_Y - 81, 7, '#ffe6a8', 'center');
    }
    if (atExit()) {
      rect(EXIT_X - 12, FLOOR_Y - 148, 24, 10, 'rgba(6,8,12,0.75)');
      text(promptKey(), EXIT_X, FLOOR_Y - 147, 7, '#b6ff9a', 'center');
    }
  }

  // the screen furniture: what can be used here, the way out, the name
  function drawHallUI() {
    const g = GAME;
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const use = touch ? 'USE' : promptKey();
    const near = stationNear();
    let prompt = '';
    if (talk) prompt = (touch ? 'TAP USE' : hvKey('enter')) + '  ·  SAY MORE';
    else if (atExit()) prompt = use + '  ·  ' + (returnState ? 'RETURN TO THE GAME' : 'LEAVE THE KEEP');
    else if (near) prompt = use + '  ·  TALK TO ' + FOLK[near.id].name;
    if (prompt) {
      const w = (typeof textWidth === 'function' ? textWidth(prompt, 7) : 160) + 16;
      const py = (touch && window.__hudShift && window.__hudShift.promptY) ? window.__hudShift.promptY : H - 50;
      rect(8, py, w, 18, 'rgba(6,8,12,0.86)');
      rect(8, py, 2, 18, '#e8bd63');
      text(prompt, 14, py + 5, 7, '#ffe6a8');
    }

    // the knight's own name, over the hall, so the Keep knows who it holds
    const who = knightName().toUpperCase();
    const whoW = (typeof textWidth === 'function' ? textWidth(who, 6) : who.length * 6) + 22;
    rect(W / 2 - whoW / 2, 44, whoW, 14, 'rgba(6,8,12,0.72)');
    rect(W / 2 - whoW / 2, 44, whoW, 1, 'rgba(143,216,255,0.55)');
    text(who, W / 2, 47, 7, '#cfe4ff', 'center');

    if (!touch) {
      rect(18, H - 22, W - 36, 1, 'rgba(120,132,156,0.2)');
      const hint = returnState
        ? ('ESC RETURNS TO LEVEL ' + ((g.levelIndex | 0) + 1) + '  ·  THE DOOR OUT IS AT THE FAR END')
        : (window.__input && window.__input.pad && window.__input.pad())
            ? 'D-PAD WALK   LB TALK   Y RENAME   B LEAVE'
            : 'A / D WALK   E TALK   ESC LEAVE';
      text(hint, 18, H - 15, 6, returnState ? '#ffd76a' : '#6f7a90');

      rect(NAME_BTN.x, NAME_BTN.y, NAME_BTN.w, NAME_BTN.h, 'rgba(143,216,255,0.10)');
      rect(NAME_BTN.x, NAME_BTN.y, NAME_BTN.w, 1, 'rgba(143,216,255,0.5)');
      text((window.__input && window.__input.pad && window.__input.pad()) ? 'NAME  Y' : 'NAME  N', NAME_BTN.x + NAME_BTN.w / 2, NAME_BTN.y + 5, 6, '#8fd8ff', 'center');
      if (returnState) {
        rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, RETURN_BTN.h, 'rgba(159,232,106,0.16)');
        rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, 1, 'rgba(159,232,106,0.75)');
        text('RETURN TO GAME', RETURN_BTN.x + RETURN_BTN.w / 2, RETURN_BTN.y + 5, 6, '#b6ff9a', 'center');
      } else {
        rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, RETURN_BTN.h, 'rgba(232,189,99,0.12)');
        rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, 1, 'rgba(232,189,99,0.5)');
        text('LEAVE THE KEEP  ' + hvKey('back'), RETURN_BTN.x + RETURN_BTN.w / 2, RETURN_BTN.y + 5, 6, '#e8bd63', 'center');
      }
    }

    if (noticeT > 0 && notice) {
      const w = (typeof textWidth === 'function' ? textWidth(notice, 7) : 140) + 20;
      rect(W / 2 - w / 2, H - 76, w, 15, 'rgba(6,8,12,0.9)');
      rect(W / 2 - w / 2, H - 76, w, 1, '#e8bd63');
      text(notice, W / 2, H - 72, 7, '#ffe6a8', 'center');
    }
  }

  // ---------------------------------------------------------------- panels
  function panelHead(title, sub) {
    rect(0, 0, W, H, 'rgba(3,4,8,0.82)');
    rect(P.x, P.y, P.w, P.h, 'rgba(12,10,8,1)');
    rect(P.x, P.y, P.w, 1, 'rgba(232,189,99,0.55)');
    rect(P.x, P.y + P.h - 1, P.w, 1, 'rgba(0,0,0,0.85)');
    rect(P.x, P.y, 1, P.h, 'rgba(232,189,99,0.2)');
    rect(P.x + P.w - 1, P.y, 1, P.h, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[P.x, P.y], [P.x + P.w - 3, P.y], [P.x, P.y + P.h - 3], [P.x + P.w - 3, P.y + P.h - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }
    text(title, P.x + 18, P.y + 10, 16, '#f0cd7c');
    text(sub, P.x + 18, P.y + 30, 6, '#8b93a6');
    rect(P.x + 16, P.y + 40, P.w - 32, 1, 'rgba(232,189,99,0.3)');
    rect(BACK.x, BACK.y, BACK.w, BACK.h, 'rgba(232,189,99,0.12)');
    rect(BACK.x, BACK.y, BACK.w, 1, 'rgba(232,189,99,0.5)');
    text('BACK  ESC', BACK.x + BACK.w / 2, BACK.y + 6, 6, '#e8bd63', 'center');
  }

  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  function mythicColor() {
    return (typeof RARITY !== 'undefined' && RARITY[MYTHIC]) ? RARITY[MYTHIC].color : '#ff8a2b';
  }

  function drawSmithIcon(base, color, x, y, scale) {
    if (typeof hvWeaponVisual !== 'function') return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.72);
    ctx.scale(scale || 0.8, scale || 0.8);
    hvWeaponVisual(base, { reach: 17, idle: true, gem: color, accent: color });
    ctx.restore();
  }

  function drawSmith() {
    panelHead('THE BLACKSMITH', 'HE HAS BEEN AT THIS FORGE LONGER THAN THE CASTLE HAS STOOD');
    const list = smithList();
    const bx = P.x + 14, by = P.y + 52;

    // ---- the forge and the smith, kept as the same corner of the shop
    rect(bx, by, 94, 138, 'rgba(0,0,0,0.45)');
    rect(bx, by, 94, 1, 'rgba(232,189,99,0.35)');
    rect(bx + 58, by + 2, 28, 100, '#17131a');
    rect(bx + 60, by + 2, 24, 1, '#2c2430');
    const fl = Math.sin(t * 8) * 1.6;
    rect(bx + 60, by + 86, 24, 24, '#241610');
    rect(bx + 62, by + 94 + fl, 20, 14, '#ff6a2b');
    rect(bx + 66, by + 88 + fl, 12, 18, '#ff8a3d');
    rect(bx + 69, by + 82 + fl, 6, 16, '#ffd76a');
    rect(bx + 71, by + 90, 3, 8, '#fff2c0');
    try { hvGlow(bx + 72, by + 96, 46, '#ff8a4d', 0.24); } catch (e) { /* ignore */ }
    // tools
    rect(bx + 6, by + 10, 2, 18, '#5a4632'); rect(bx + 2, by + 6, 10, 4, '#7b8497');
    rect(bx + 16, by + 18, 14, 2, '#6b4a2f'); rect(bx + 28, by + 14, 4, 8, '#8a8a98');
    // the smith
    rect(bx + 20, by + 24, 34, 22, '#3a2f28');
    rect(bx + 24, by + 42, 26, 44, '#4a3a30');
    rect(bx + 26, by + 28, 22, 16, '#0b0d13');
    rect(bx + 30, by + 33, 5, 3, '#ffb35c');
    rect(bx + 40, by + 33, 5, 3, '#ffb35c');
    rect(bx + 31, by + 41, 13, 2, '#2a1e18');
    rect(bx + 20, by + 66, 34, 34, '#2a2e3c');
    rect(bx + 20, by + 66, 34, 1, '#3a3e4e');
    rect(bx + 20, by + 80, 34, 3, '#6b4a2f');
    rect(bx + 54, by + 48, 4, 26, '#6b4a2f');
    rect(bx + 46, by + 42, 18, 7, '#8a8a98');
    rect(bx + 52, by + 42, 4, 7, '#5f6879');
    // anvil and cooling blade
    rect(bx + 6, by + 108, 26, 7, '#3a3e4e');
    rect(bx + 12, by + 115, 14, 10, '#2a2e38');
    rect(bx + 10, by + 102, 18, 2, '#ffb14a');
    try { hvGlow(bx + 19, by + 103, 18, mythicColor(), 0.2); } catch (e) { /* ignore */ }

    // ---- one line from the smith, then two kinds of stock
    const dw = P.w - 148;
    if (saleStep >= 0) {
      const s = SALE_LINES[saleStep];
      text(s.who, bx + 102, P.y + 34, 6, s.who === 'KNIGHT' ? '#8fd8ff' : '#ffb35c');
      const lines = wrap(s.text, dw, 6);
      text(lines[0] || '', bx + 102, P.y + 44, 6, '#e8e0d0');
      text('ENTER  \u00b7  GO ON', bx + 102, P.y + 54, 6, '#5f6879');
    } else {
      const lines = wrap(SMITH_LINES[smithLine], dw, 7);
      text(lines[0] || '', bx + 102, P.y + 34, 7, '#c8d0e0');
      text('R  \u00b7  ANOTHER WORD', bx + 102, P.y + 44, 7, '#5f6879');
    }

    // ---- Godsbane never leaves the bench
    const mc = mythicColor();
    const gOwned = ownsGodsbane();
    const gSel = smithIdx === 0;
    rect(SMITH_X, SMITH_GOD_Y, SMITH_W, SMITH_GOD_H, gSel ? 'rgba(60,34,8,0.9)' : 'rgba(30,16,6,0.62)');
    rect(SMITH_X, SMITH_GOD_Y, 2, SMITH_GOD_H, mc);
    if (gSel) rect(SMITH_X, SMITH_GOD_Y, SMITH_W, 1, mc);
    drawSmithIcon('godsbane', mc, SMITH_X + 13, SMITH_GOD_Y + 23, 0.72);
    text('GODSBANE', SMITH_X + 28, SMITH_GOD_Y + 3, 8, mc);
    text('MYTHIC  \u00b7  PERMANENT', SMITH_X + 28, SMITH_GOD_Y + 14, 6, '#b08a3a');
    text('DMG ' + fmtGold(GODSBANE_DMG), SMITH_X + 142, SMITH_GOD_Y + 4, 7, '#e8d6b8');
    text(gOwned ? (carried() ? 'IN PACK' : 'OWNED \u00b7 FREE') : fmtGold(GODSBANE_PRICE) + ' GOLD',
      SMITH_X + SMITH_W - 6, SMITH_GOD_Y + 4, 7, gOwned ? '#7fd2a0' : '#ffd76a', 'right');
    text(gOwned ? 'ENTER \u00b7 TAKE IT' : 'ENTER \u00b7 FORGE IT', SMITH_X + SMITH_W - 6, SMITH_GOD_Y + 20, 6, '#e8bd63', 'right');

    // ---- rotating exclusive stock, four to six blades
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const ry = SMITH_ROW_Y + i * SMITH_ROW_H;
      const on = smithIdx === i + 1;
      if (on) {
        rect(SMITH_X - 2, ry - 1, SMITH_W + 4, SMITH_ROW_H - 1, 'rgba(232,189,99,0.10)');
        rect(SMITH_X - 2, ry - 1, 2, SMITH_ROW_H - 1, s.tierColor);
      }
      rect(SMITH_X, ry + 2, 2, SMITH_ROW_H - 6, s.tierColor);
      drawSmithIcon(s.base, s.color, SMITH_X + 14, ry + 10, 0.52);
      text(s.name, SMITH_X + 28, ry + 3, 8, on ? '#ffe6a8' : s.tierColor);
      text(s.tier, SMITH_X + 166, ry + 5, 6, s.tierColor);
      text('DMG ' + fmtGold(s.dmg), SMITH_X + 252, ry + 5, 7, '#c3cad8');
      text(s.owned ? 'OWNED' : fmtGold(s.price) + 'g', SMITH_X + SMITH_W - 4, ry + 5, 7, s.owned ? '#7fd2a0' : '#ffd76a', 'right');
    }
    if (!list.length) text('THE ROTATING RACK IS EMPTY', SMITH_X + 6, SMITH_ROW_Y + 8, 7, '#8b93a6');

    // ---- the chosen blade in detail
    const sel = smithIdx === 0 ? {
      name: 'Godsbane', tier: 'MYTHIC', tierColor: mc, dmg: GODSBANE_DMG, spd: 0.95, reach: 1.12,
      ability: 'FORGED TO KILL A GOD', abilityDesc: 'The smith will not say which god.',
      desc: 'It hangs warm by the forge. It is the only Mythic blade in the world.',
      price: GODSBANE_PRICE, owned: gOwned
    } : list[smithIdx - 1];
    const ox = P.x + 18, oy = P.y + 202, ow = P.w - 36;
    rect(ox, oy, ow, 56, 'rgba(10,12,18,0.86)');
    rect(ox, oy, ow, 1, sel ? sel.tierColor : '#2a2f3c');
    if (sel) {
      text(sel.name.toUpperCase(), ox + 8, oy + 4, 9, sel.tierColor);
      text(sel.tier + '  \u00b7  DMG ' + fmtGold(sel.dmg) + '  \u00b7  ' + fmtGold(sel.price) + 'g',
        ox + ow - 8, oy + 6, 6, sel.owned ? '#7fd2a0' : '#9aa3b2', 'right');
      text(sel.owned ? 'ABILITY  \u00b7  ' + sel.ability + '  \u00b7  OWNED' : 'ABILITY  \u00b7  ' + sel.ability,
        ox + 8, oy + 20, 7, sel.tierColor);
      const dl = wrap(sel.abilityDesc, ow - 16, 7);
      text(dl[0] || '', ox + 8, oy + 31, 7, '#c8d0e0');
      const de = wrap(sel.desc, ow - 16, 7);
      text(de[0] || '', ox + 8, oy + 42, 7, '#8b93a6');
      if (sel.owned) text('OWNED  \u00b7  NO SECOND COPY', ox + ow - 8, oy + 50, 6, '#7fd2a0', 'right');
      else text(fmtGold(sel.price) + ' GOLD', ox + ow - 8, oy + 50, 6, (GAME.run.gold | 0) >= sel.price ? '#ffd76a' : '#ff9a6a', 'right');
    }

    if (smithMsgT > 0 && smithMsg) text(smithMsg, P.x + P.w / 2, P.y + 268, 8, '#ffd76a', 'center');
    else text('GOLD  ' + fmtGold(GAME.run.gold | 0) + '     \u00b7     \u2191\u2193 CHOOSE     ENTER BUY', P.x + 18, P.y + 268, 7, '#7b8497');
  }

  function drawGate() {
    panelHead('THE VIGIL GATE', returnState ? 'THE ROAD IS STILL WAITING WHERE YOU LEFT IT' : 'THE ROAD LEAVES FROM THIS HALL');
    const lv = clamp(GAME.levelIndex | 0, 0, LEVEL_TOTAL - 1);
    const area = (typeof LEVELS !== 'undefined' && LEVELS[lv]) ? String(LEVELS[lv].name) : 'THE ROAD';
    text('LEVEL ' + (lv + 1) + '  ·  ' + area.toUpperCase(), P.x + 18, P.y + 58, 12, '#ffe6a8');
    text(returnState ? 'YOUR VIGIL IS PAUSED, NOT LOST.' : (hadRun ? 'YOUR VIGIL IS WAITING ON THE ROAD.' : 'NO VIGIL STARTED. THE ROAD IS OPEN.'), P.x + 18, P.y + 78, 6, '#8b93a6');

    const rows = [
      ['GOLD', String(GAME.run.gold | 0)],
      ['KINGS FELLED', felled().length + ' / ' + LEVEL_TOTAL],
      ['DEATHS', String(GAME.deaths | 0)],
      ['PACK', (GAME.run.inventory || []).length + ' ITEMS']
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = P.y + 102 + i * 22;
      text(rows[i][0], P.x + 20, ry, 7, '#8b93a6');
      text(rows[i][1], P.x + 200, ry, 7, '#e8edf7', 'right');
      rect(P.x + 20, ry + 13, 180, 1, 'rgba(120,132,156,0.14)');
    }

    // quest ledger
    if (quests) {
      text('SIDE QUESTS', P.x + 224, P.y + 102, 7, '#f0cd7c');
      const sq = window.__journal;
      let y = P.y + 118;
      if (sq && sq.entries) {
        const list = sq.entries.filter(e => e.cat === 'sidequests');
        for (const e of list) {
          const on = sq.has(e.id);
          text((on ? '\u2022 ' : '\u00b7 ') + (on ? e.title : '???'), P.x + 224, y, 6, on ? '#c8d0e0' : '#4a5266');
          y += 10;
        }
      }
      text('QUESTS OPEN ON THE ROAD, AS THEY ALWAYS HAVE.', P.x + 224, P.y + 216, 5, '#5f6879');
    } else {
      rect(P.x + 224, P.y + 102, 250, 120, 'rgba(0,0,0,0.25)');
      text('THE ROAD', P.x + 234, P.y + 110, 8, '#f0cd7c');
      text('13 levels. 13 kings. One vigil.', P.x + 234, P.y + 126, 6, '#8b93a6');
      text('Random events open on the way,', P.x + 234, P.y + 140, 6, '#8b93a6');
      text('and side quests open with them.', P.x + 234, P.y + 150, 6, '#8b93a6');
      text('T  ·  READ THE QUEST LEDGER', P.x + 234, P.y + 172, 6, '#e8bd63');
    }

    text(returnState ? 'ENTER  ·  RETURN TO THE GAME' : (hadRun ? 'ENTER  ·  RESUME THE VIGIL' : 'ENTER  ·  BEGIN THE VIGIL'), P.x + 18, P.y + 214, 9, returnState ? '#b6ff9a' : '#e8bd63');
    text(returnState ? 'THE LEVEL, THE ROOM AND EVERY FOE ARE AS YOU LEFT THEM.' : 'N  ·  BEGIN A NEW RUN  (THE OLD ROAD IS LEFT BEHIND)', P.x + 18, P.y + 232, 6, '#8b93a6');
    text('YOUR GOLD, PACK AND UNLOCKS TRAVEL WITH YOU.', P.x + 18, P.y + 248, 6, '#5f6879');
  }

  function drawTrophy() {
    panelHead('THE TROPHY HALL', 'WHAT THE KNIGHT HAS DONE, AND WHO PAID FOR IT');
    const list = kings();
    const peace = (GAME.run && GAME.run.peace) ? GAME.run.peace : [];
    text('THE THIRTEEN', P.x + 18, P.y + 52, 7, '#f0cd7c');
    let y = P.y + 66;
    for (let i = 0; i < list.length; i++) {
      const k = list[i];
      const col = i < 7 ? 0 : 1;
      const row = i < 7 ? i : i - 7;
      const x = P.x + 18 + col * 172;
      const ry = P.y + 68 + row * 15;
      rect(x, ry - 3, 162, 13, k.dead ? 'rgba(232,189,99,0.10)' : 'rgba(255,255,255,0.02)');
      text(String(i + 1).padStart(2, '0'), x + 4, ry, 6, '#6f7a90');
      const nm = k.name.toUpperCase();
      text(nm.length > 20 ? nm.slice(0, 18) + '..' : nm, x + 20, ry + 1, 5, k.dead ? '#e8edf7' : '#4a5266');
      rect(x + 150, ry + 1, 8, 6, k.dead ? '#e8bd63' : (peace.indexOf(i) >= 0 ? '#a8ecff' : 'rgba(255,255,255,0.07)'));
      if (y < ry) y = ry;
    }
    text(felled().length + ' OF ' + LEVEL_TOTAL + ' KINGS FELLED', P.x + 18, P.y + 184, 8, '#e8bd63');
    text((peace.length ? peace.length + ' PARLEYED  ·  ' : '') + 'A GOLD MARK IS A KING WHO FELL', P.x + 18, P.y + 200, 6, '#5f6879');
    if (peace.length) text('A BLUE MARK IS A KING WHO LISTENED', P.x + 18, P.y + 210, 6, '#5f6879');

    // discoveries
    const dx = P.x + 360;
    text('DISCOVERIES', dx, P.y + 52, 7, '#f0cd7c');
    const cats = [
      ['main', 'KINGS'], ['eventbosses', 'EVENT BOSSES'], ['weapons', 'FINDINGS'],
      ['companions', 'FRIENDS'], ['events', 'EVENTS'], ['discoveries', 'SECRETS']
    ];
    let ry = P.y + 68;
    for (const [id, label] of cats) {
      const c = journalCount(id);
      text(label, dx, ry, 6, '#8b93a6');
      text(c.got + ' / ' + c.total, dx + 160, ry, 6, '#e8edf7', 'right');
      rect(dx, ry + 10, 160, 2, 'rgba(255,255,255,0.05)');
      rect(dx, ry + 10, 160 * (c.total ? c.got / c.total : 0), 2, '#7fd2a0');
      ry += 20;
    }
    // the pack's best arms stand on the wall, so the hall shows what was won
    text('ON DISPLAY', dx, ry + 2, 7, '#f0cd7c');
    const arms = (GAME.run.inventory || []).filter(it => it && (it.kind === 'weapon' || it.kind === 'armor'))
      .slice().sort((a, b) => itemScore(b) - itemScore(a)).slice(0, 2);
    if (!arms.length) text('NONE YET', dx, ry + 16, 6, '#4a5266');
    for (let i = 0; i < arms.length; i++) {
      const it = arms[i];
      const ax = dx + 2 + i * 58, ay = ry + 16;
      rect(ax, ay - 4, 54, 46, 'rgba(255,255,255,0.03)');
      rect(ax, ay + 40, 54, 1, itemColor(it));
      try { itemIcon(it, ax + 27, ay, 28); } catch (e) { /* no art */ }
      text(String(it.name).toUpperCase().slice(0, 8), ax + 27, ay + 44, 5, itemColor(it), 'center');
    }
    const relics = foundWeapons();
    if (relics.length) text(relics.length + ' FINDINGS IN THE BOOK', dx, ry + 68, 6, '#8b93a6');
    text('THIS HALL FILLS ITSELF AS YOU PLAY.', P.x + 18, P.y + 252, 6, '#5f6879');
  }

  // each friend has its own small portrait, so the hall shows who joined
  function friendSprite(id, x, y) {
    if (id === 'dragon') {
      rect(x + 2, y + 6, 14, 12, '#5a3a26');
      rect(x + 4, y + 2, 10, 6, '#6b4a30');
      rect(x + 5, y + 4, 2, 2, '#ffd76a');
      rect(x + 11, y + 4, 2, 2, '#ffd76a');
      rect(x - 2, y + 8, 4, 9, '#3a2a20');
      rect(x + 16, y + 8, 4, 9, '#3a2a20');
      rect(x + 6, y + 18, 2, 4, '#3a2a20');
      rect(x + 11, y + 18, 2, 4, '#3a2a20');
      rect(x + 6, y + 8, 6, 2, '#ff8a3d');
    } else if (id === 'beatrix') {
      rect(x + 2, y + 8, 14, 12, '#3a2a44');
      rect(x + 3, y + 2, 12, 8, '#4a3a5a');
      rect(x + 5, y + 5, 3, 2, '#c8a0ff');
      rect(x + 10, y + 5, 3, 2, '#c8a0ff');
      rect(x + 15, y + 2, 2, 16, '#8a8a98');
      rect(x + 13, y + 1, 6, 2, '#c8d0e0');
    } else if (id === 'doc') {
      rect(x + 3, y + 4, 14, 5, '#6b4a2f');
      rect(x + 5, y + 9, 10, 3, '#8a6a3a');
      rect(x + 4, y + 12, 12, 8, '#2a2e3c');
      rect(x + 6, y + 14, 2, 2, '#8fd8ff');
      rect(x + 11, y + 14, 2, 2, '#8fd8ff');
      rect(x + 15, y + 6, 3, 10, '#4a4a56');
      rect(x + 14, y + 14, 5, 2, '#6b4a2f');
    } else if (id === 'chief') {
      rect(x + 2, y + 4, 15, 16, '#2a4436');
      rect(x + 3, y + 3, 13, 5, '#3a6a4a');
      rect(x + 4, y + 8, 11, 3, '#8fd8a0');
      rect(x + 5, y + 12, 3, 2, '#ffd76a');
      rect(x + 11, y + 12, 3, 2, '#ffd76a');
      rect(x + 18, y + 8, 2, 10, '#8b93a6');
    } else {
      rect(x + 3, y + 3, 12, 17, '#2a2e3c');
      rect(x + 5, y + 5, 8, 7, '#10141c');
      rect(x + 6, y + 7, 2, 2, '#ffd76a');
      rect(x + 10, y + 7, 2, 2, '#ffd76a');
    }
  }

  function drawFriends() {
    panelHead('COMPANION HALL', 'THE FRIENDS THE VIGIL HAS GIVEN YOU');
    const list = friends();
    if (!list.length) {
      text('NO FRIEND HAS JOINED YOU YET.', P.x + 18, P.y + 70, 9, '#8b93a6');
      text('THEY COME FROM THE EVENTS: THE HOARD, THE BRIDE, THE WEST, THE SHIP.',
        P.x + 18, P.y + 92, 6, '#5f6879');
      text('THEY WILL FIND YOU ON THE ROAD.', P.x + 18, P.y + 104, 6, '#5f6879');
      return;
    }
    if (friendSel >= list.length) friendSel = 0;
    const called = (window.__summon && typeof window.__summon.pick === 'number') ? window.__summon.pick : -1;
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      const ry = P.y + 58 + i * 34;
      const on = i === friendSel;
      rect(P.x + 18, ry - 6, P.w - 36, 30, on ? 'rgba(232,189,99,0.12)' : 'rgba(255,255,255,0.03)');
      if (on) rect(P.x + 18, ry - 6, 2, 30, '#e8bd63');
      // the friend itself, not a generic hood
      friendSprite(id, P.x + 30, ry - 4);
      text(FRIEND_NAME[id] || id.toUpperCase(), P.x + 52, ry, 9, on ? '#ffe6a8' : '#c8d0e0');
      text(FRIEND_NOTE[id] || '', P.x + 52, ry + 13, 6, '#7b8497');
      if (i === called) text('YOUR CALL', P.x + P.w - 30, ry + 4, 6, '#7fd2a0', 'right');
    }
    text('UP / DOWN PICK   ENTER SET THE CALL   \u00b7   IN THE FIELD: Y+X', P.x + 18, P.y + P.h - 46, 6, '#8b93a6');
    text('ONE FRIEND ANSWERS THE CALL. THE OTHERS STILL FIGHT BESIDE YOU.', P.x + 18, P.y + P.h - 34, 6, '#5f6879');
  }

  function drawMerchant() {
    panelHead("WAYFARER'S WARES", 'THE KEEPER TRADES IN THE HALL TONIGHT');
    const stock = shopStock();
    const gold = GAME.run.gold | 0;
    text(gold + ' GOLD', P.x + P.w - 18, P.y + 30, 8, '#e8bd63', 'right');
    if (!stock.length) { text('THE STALL IS EMPTY', P.x + 18, P.y + 70, 8, '#8b93a6'); return; }
    if (shopIdx >= stock.length) shopIdx = 0;
    for (let i = 0; i < stock.length; i++) {
      const o = stock[i];
      const ry = P.y + 54 + i * 42;
      const on = i === shopIdx;
      rect(P.x + 18, ry - 6, P.w - 36, 38, on ? 'rgba(232,189,99,0.10)' : 'rgba(255,255,255,0.03)');
      if (on) rect(P.x + 18, ry - 6, 2, 38, '#e8bd63');
      const name = o.kind === 'flask' ? o.name.toUpperCase() : o.item.name.toUpperCase();
      const col = o.kind === 'flask' ? '#7fd2a0' : (typeof itemColor === 'function' ? itemColor(o.item) : '#e8edf7');
      if (o.item && typeof window.itemIcon === 'function') {
        try { window.itemIcon(o.item, P.x + 30, ry + 4, 22); } catch (e) { /* no art */ }
      } else {
        rect(P.x + 34, ry + 6, 14, 14, o.sold ? '#2a2e3c' : '#7fd2a0');
      }
      text(name, P.x + 60, ry, 9, o.sold ? '#5f6879' : col);
      const desc = o.kind === 'flask' ? o.desc : (typeof itemDesc === 'function' ? itemDesc(o.item) : '');
      text(String(desc).toUpperCase(), P.x + 60, ry + 14, 6, o.sold ? '#3f4657' : '#8b93a6');
      text(o.sold ? 'SOLD' : o.price + ' GOLD', P.x + P.w - 30, ry + 4,
        7, o.sold ? '#4a5266' : (gold >= o.price ? '#e8bd63' : '#c06060'), 'right');
    }
    if (shopMsgT > 0 && shopMsg) text(shopMsg, P.x + P.w / 2, P.y + P.h - 46, 7, '#ffd76a', 'center');
    text('UP / DOWN PICK   ENTER BUY   \u00b7   SOLD ITEMS STAY SOLD TONIGHT', P.x + 18, P.y + P.h - 34, 6, '#5f6879');
  }

  function vaultKeys() {
    const x = P.x + 314, y = P.y + 112, w = 52, h = 30, gap = 4;
    const defs = [
      ['1', 1], ['2', 2], ['3', 3],
      ['4', 4], ['5', 5], ['6', 6],
      ['7', 7], ['8', 8], ['9', 9],
      ['CLEAR', 'clear'], ['0', 0], ['ALL', 'all']
    ];
    return defs.map((d, i) => ({
      label: d[0], value: d[1],
      x: x + (i % 3) * (w + gap), y: y + Math.floor(i / 3) * (h + gap), w, h
    }));
  }

  function vaultLayout() {
    const x = P.x + 18;
    return {
      wallet: { x, y: P.y + 62, w: 138, h: 42 },
      stored: { x: x + 146, y: P.y + 62, w: 146, h: 42 },
      deposit: { x, y: P.y + 112, w: 138, h: 28 },
      withdraw: { x: x + 146, y: P.y + 112, w: 146, h: 28 },
      amount: { x, y: P.y + 142, w: 292, h: 32 },
      all: { x, y: P.y + 178, w: 70, h: 28 },
      confirm: { x: P.x + 314, y: P.y + 248, w: 164, h: 24 },
      tabs: []
    };
  }

  function drawVault() {
    panelHead('THE GOLD VAULT', 'SAFE FROM DEATH, THE ROAD AND EVERY KING');
    const run = vaultRun();
    if (!run) { text('NO KNIGHT OWNS THIS VAULT', P.x + 18, P.y + 70, 9, '#8b93a6'); return; }
    const L = vaultLayout();
    const list = vaultKnights();
    const wallet = walletOf(run);
    const stored = vaultOf(run);
    const max = vaultMode === 'withdraw' ? stored : wallet;

    // one tab for each knight in the party, each with its own purse and vault
    if (list.length > 1) {
      for (let i = 0; i < list.length; i++) {
        const k = list[i];
        const tx = P.x + 18 + i * 70;
        L.tabs.push({ who: k.who, x: tx, y: P.y + 42, w: 66, h: 18 });
        const on = k.who === vaultWho;
        rect(tx, P.y + 42, 66, 18, on ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.04)');
        if (on) rect(tx, P.y + 42, 2, 18, '#e8bd63');
        text(k.name.toUpperCase().slice(0, 10), tx + 33, P.y + 48, 6, on ? '#ffe6a8' : '#8b93a6', 'center');
      }
    }

    // both balances, always visible and always current
    rect(L.wallet.x, L.wallet.y, L.wallet.w, L.wallet.h, 'rgba(255,255,255,0.04)');
    rect(L.wallet.x, L.wallet.y, 2, L.wallet.h, '#e8bd63');
    text('IN THE PURSE', L.wallet.x + 9, L.wallet.y + 5, 6, '#8b93a6');
    text(String(wallet), L.wallet.x + 9, L.wallet.y + 15, 16, '#ffe6a8');
    rect(L.stored.x, L.stored.y, L.stored.w, L.stored.h, 'rgba(255,215,106,0.09)');
    rect(L.stored.x, L.stored.y, 2, L.stored.h, '#ffd76a');
    text('IN THE VAULT', L.stored.x + 9, L.stored.y + 5, 6, '#8b93a6');
    text(String(stored), L.stored.x + 9, L.stored.y + 15, 16, '#ffd76a');
    text('+', L.wallet.x + L.wallet.w - 12, L.wallet.y + 23, 9, '#5f6879');

    // mode
    const dep = vaultMode !== 'withdraw';
    rect(L.deposit.x, L.deposit.y, L.deposit.w, L.deposit.h, dep ? 'rgba(127,210,160,0.18)' : 'rgba(255,255,255,0.03)');
    rect(L.withdraw.x, L.withdraw.y, L.withdraw.w, L.withdraw.h, !dep ? 'rgba(232,189,99,0.18)' : 'rgba(255,255,255,0.03)');
    if (dep) rect(L.deposit.x, L.deposit.y + L.deposit.h - 2, L.deposit.w, 2, '#7fd2a0');
    else rect(L.withdraw.x, L.withdraw.y + L.withdraw.h - 2, L.withdraw.w, 2, '#e8bd63');
    text('D  ·  DEPOSIT', L.deposit.x + L.deposit.w / 2, L.deposit.y + 10, 6, dep ? '#b6ff9a' : '#6f7a90', 'center');
    text('W  ·  WITHDRAW', L.withdraw.x + L.withdraw.w / 2, L.withdraw.y + 10, 6, !dep ? '#ffe6a8' : '#6f7a90', 'center');

    // amount entry
    rect(L.amount.x, L.amount.y, L.amount.w, L.amount.h, 'rgba(0,0,0,0.45)');
    rect(L.amount.x, L.amount.y, L.amount.w, 1, 'rgba(232,189,99,0.35)');
    text('AMOUNT', L.amount.x + 8, L.amount.y + 5, 6, '#8b93a6');
    const shown = vaultAmount || '0';
    text(shown, L.amount.x + 8, L.amount.y + 13, 11, vaultAmount ? '#ffe6a8' : '#4a5266');
    if (Math.floor(t * 2) % 2 === 0) text('_', L.amount.x + 10 + (typeof textWidth === 'function' ? textWidth(shown, 11) : shown.length * 7), L.amount.y + 13, 11, '#e8bd63');
    text('MAX ' + max, L.amount.x + L.amount.w - 8, L.amount.y + 6, 6, '#8b93a6', 'right');

    rect(L.all.x, L.all.y, L.all.w, L.all.h, 'rgba(255,255,255,0.05)');
    text('A  ·  ALL ' + max, L.all.x + L.all.w / 2, L.all.y + 10, 6, max > 0 ? '#e8bd63' : '#4a5266', 'center');
    text('\u00b7  ' + (dep ? 'THE REST STAYS IN THE PURSE.' : 'THE REST STAYS IN THE VAULT.'),
      L.all.x + 92, L.all.y + 10, 6, '#5f6879');

    // the keypad is the whole input on a phone: no keyboard needed
    for (const k of vaultKeys()) {
      rect(k.x, k.y, k.w, k.h, k.value === 'all' ? 'rgba(255,215,106,0.10)' : 'rgba(255,255,255,0.045)');
      text(k.label, k.x + k.w / 2, k.y + 7, 6, k.value === 'all' ? '#ffd76a' : '#c8d0e0', 'center');
    }
    rect(L.confirm.x, L.confirm.y, L.confirm.w, L.confirm.h, 'rgba(232,189,99,0.16)');
    rect(L.confirm.x, L.confirm.y, L.confirm.w, 1, 'rgba(232,189,99,0.55)');
    text((dep ? 'DEPOSIT ' : 'WITHDRAW ') + (vaultNumber() || 'GOLD'), L.confirm.x + L.confirm.w / 2, L.confirm.y + 6, 7, '#ffe6a8', 'center');

    // the notes stay in the left column, clear of the taller keys and button
    if (vaultMsgT > 0 && vaultMsg) text(vaultMsg, P.x + 18, P.y + 240, 7, '#ffd76a');
    else text('TYPE A NUMBER, THEN CONFIRM.', P.x + 18, P.y + 240, 6, '#5f6879');
    const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
    text(padOn ? 'A CONFIRM · Y MODE · X ALL · LB/RB 100'
      : 'ENTER CONFIRM · D/W MODE · [ ] KNIGHT', P.x + 18, P.y + 254, 6, '#8b93a6');
    text('GOLD IN THE VAULT IS NEVER LOST TO DEATH OR NG+.', P.x + 18, P.y + 266, 6, '#7fd2a0');
  }

  function drawTraining() {
    panelHead('TRAINING GROUNDS', 'A POST, A SWORD, AND NO ONE TO IMPRESS');
    const run = GAME.run;
    const eq = run.equipped.weapon;
    // the post
    const px = P.x + 120, py = P.y + 66;
    try { hvShadowBlob(px, py + 96, 26, 6, 0.4); } catch (e) { /* ignore */ }
    rect(px - 6, py + 20, 12, 78, '#5a3a22');
    rect(px - 6, py + 20, 2, 78, '#7a5232');
    rect(px - 22, py + 16, 44, 8, '#6b4a2f');
    rect(px - 18, py + 8, 36, 10, '#c8bca4');
    rect(px - 14, py + 34, 28, 30, '#c8bca4');
    rect(px - 14, py + 34, 28, 1, '#e8e0d0');
    for (let i = 0; i < 3; i++) rect(px - 12 + i * 9, py + 40, 6, 1, '#8a7a66');
    if (postFlash > 0) rect(px - 18, py + 8, 36, 56, 'rgba(255,255,255,0.35)');
    // hp bar
    const bw = 160;
    rect(px - bw / 2, py + 104, bw, 5, 'rgba(0,0,0,0.6)');
    rect(px - bw / 2, py + 104, bw * clamp(postHp / POST_HP, 0, 1), 5, '#c06060');
    text('THE POST', px, py + 114, 6, '#8b93a6', 'center');

    // readout
    const rx = P.x + 260;
    text('YOUR HAND', rx, P.y + 60, 7, '#f0cd7c');
    text(eq ? eq.name.toUpperCase() : 'BARE HANDS', rx, P.y + 76, 10, eq ? '#e8edf7' : '#8b93a6');
    let st = null;
    try { st = computeStats(run); } catch (e) { st = null; }
    text('DAMAGE ' + Math.round(st ? st.dmg : 0) + '   \u00b7   SPEED ' + (st ? st.atkSpd.toFixed(2) : '1.00'),
      rx, P.y + 92, 6, '#9aa3b2');
    text('LAST HIT  ' + (postLast || 0), rx, P.y + 116, 7, '#ffd76a');
    text('HITS  ' + postHits + '   \u00b7   TOTAL ' + postTotal, rx, P.y + 130, 6, '#8b93a6');
    const dps = postT > 0 ? Math.round(postTotal / postT * 60) : 0;
    text('DRILL RATE  ' + dps + ' / MIN', rx, P.y + 144, 6, '#7fd2a0');

    text('ENTER / J  ·  STRIKE', P.x + 18, P.y + 200, 8, '#e8bd63');
    text('UP / DOWN  ·  CHANGE WEAPON', P.x + 18, P.y + 216, 6, '#8b93a6');
    text('R  ·  RAISE A FRESH POST', P.x + 18, P.y + 228, 6, '#8b93a6');
    text('NO GOLD, NO DROPS, NO JOURNAL PAGE. THE ROAD DOES NOT SEE THIS.', P.x + 18, P.y + 248, 6, '#5f6879');
  }

  function drawPanel() {
    if (panel === 'smith') drawSmith();
    else if (panel === 'gate') drawGate();
    else if (panel === 'trophy') drawTrophy();
    else if (panel === 'friends') drawFriends();
    else if (panel === 'merchant') drawMerchant();
    else if (panel === 'vault') drawVault();
    else if (panel === 'training') drawTraining();
    else panel = null;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'keep') {
      // the hall draws itself, so the pad must be read here, not in render
      if (window.__pad && window.__pad.poll) window.__pad.poll();
      updateKeep(dt);
      endFrameInput();
      return;
    }
    // a finished vigil can still go home, but Enter now starts New Game+
    if (g && g.mode === 'win' && just.KeyK) {
      openKeep();
      endFrameInput();
      return;
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if (g && g.mode === 'keep') { drawKeep(); return; }
    // the naming screen opens over the hall, so the hall stays behind it
    if (g && g.mode === 'name' && open) { drawKeep(); return; }
    baseRender();
    if (g && g.mode === 'win') {
      text('K  ·  RETURN TO THE HOLLOW KEEP', W / 2, 318, 6, '#8b93a6', 'center');
    }
  };

  // a new run always starts with the blade, once it has been forged
  const baseStart = startNewGame;
  startNewGame = function () {
    baseStart();
    if (!ownsGodsbane()) return;
    const run = GAME.run;
    if (!run || !run.inventory) return;
    if (run.inventory.some(it => it && it.base === 'godsbane')) return;
    run.inventory.push(godsbaneItem());
    try { refreshStats(); } catch (e) { /* ignore */ }
    noteBlade();
  };

  window.__keep = {
    open: () => openKeep(false),
    close: closeKeep,
    visit: visitFromGame,
    returnToGame,
    get returning() { return !!returnState; },
    get returnBtn() { return returnState ? { x: RETURN_BTN.x, y: RETURN_BTN.y, w: RETURN_BTN.w, h: RETURN_BTN.h } : null; },
    get savedEnemies() { return returnState ? returnState.enemies.length : 0; },
    stations: () => STATIONS.map(s => s.id),
    get isOpen() { return open; },
    get station() {
      const s = stationNear();
      return s ? s.id : STATIONS[0].id;
    },
    set station(v) {
      const s = STATIONS.find(x => x.id === v);
      const p = GAME.player;
      if (!s || !p) return;
      p.x = folkX(s) - p.w / 2;
      p.y = FLOOR_Y - p.h;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      GAME.cam.x = clamp(p.x - W * 0.45, 0, HALL_W + CAM_PAN - W);
    },
    get hall() { return { width: HALL_W, floor: FLOOR_Y, exit: EXIT_X, reach: REACH }; },
    get x() { return GAME.player ? GAME.player.x : 0; },
    get talking() { return talk ? talk.id : null; },
    talkTo: id => startTalk(STATIONS.find(s => s.id === id)),
    folkAt: id => { const s = STATIONS.find(x => x.id === id); return s ? folkX(s) : 0; },
    get panel() { return panel; },
    openPanel,
    get vault() {
      const run = vaultRun();
      return { who: vaultWho, wallet: walletOf(run), stored: vaultOf(run) };
    },
    get vaultWho() { return vaultWho; },
    set vaultWho(v) { vaultSelect(v | 0); },
    get vaultMode() { return vaultMode; },
    set vaultMode(v) { vaultMode = v === 'withdraw' ? 'withdraw' : 'deposit'; },
    get vaultAmount() { return vaultAmount; },
    set vaultAmount(v) { vaultSetAmount(v); },
    vaultSelect: who => vaultSelect(who),
    vaultKnights: () => vaultKnights().map(k => ({ who: k.who, name: k.name })),
    vaultDeposit: n => vaultDeposit(n),
    vaultWithdraw: n => vaultWithdraw(n),
    get vaultMsg() { return vaultMsg; },
    back: panelBack,
    enter: enterCampaign,
    buy: buyGodsbane,
    owns: ownsGodsbane,
    smithStock: () => smithList().map(s => ({
      base: s.base, name: s.name, tier: s.tier, dmg: s.dmg, price: s.price,
      ability: s.ability, owned: s.owned
    })),
    get smithIndex() { return smithIdx; },
    set smithIndex(v) { smithIdx = Math.max(0, Math.min(1 + smithList().length, v | 0)); },
    buySmith: i => buySmith(i === undefined ? smithIdx : i),
    smithRotate: () => (window.__smith ? window.__smith.rotate() : []),
    smithLast: () => (window.__smith ? window.__smith.last() : []),
    smithOwns: base => !!(window.__smith && window.__smith.owns(base)),
    godsbanePrice: GODSBANE_PRICE,
    godsbaneDmg: GODSBANE_DMG,
    godsbaneRarity: MYTHIC,
    priceText: () => fmtGold(GODSBANE_PRICE),
    goldText: () => fmtGold(GAME.run ? (GAME.run.gold | 0) : 0),
    mythicColor,
    get sale() { return saleStep; },
    nextSale: () => nextSaleLine(),
    get smithLine() { return smithLine; },
    set smithLine(v) { smithLine = Math.max(0, (v | 0) % SMITH_LINES.length); },
    get smithMsg() { return smithMsg; },
    carried: () => !!carried(),
    friends,
    pickFriend: () => pickFriend(),
    set friendSel(v) { friendSel = Math.max(0, v | 0); },
    get friendSel() { return friendSel; },
    kings,
    felled: () => felled().slice(),
    foundWeapons: () => foundWeapons().map(e => e.id),
    stock: () => shopStock().map(o => ({ name: o.kind === 'flask' ? o.name : o.item.name, price: o.price, sold: o.sold })),
    buyStock: i => buyStock(i),
    get shopIndex() { return shopIdx; },
    set shopIndex(v) { shopIdx = v | 0; },
    swing: () => swing(),
    cycleWeapon: d => cycleWeapon(d || 1),
    get post() { return { hp: postHp, maxHp: POST_HP, hits: postHits, total: postTotal, last: postLast }; },
    resetPost: () => { postHp = POST_HP; postHits = 0; postTotal = 0; postT = 0; },
    get quests() { return quests; },
    kill: () => closeKeep(),
    _layout: { archX, archBox, stationAt, P, BACK }
  };
})();
