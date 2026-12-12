/* Hollow Vigil: New Game+.
   Beating the thirteenth boss opens the next cycle. The player chooses it on
   the victory screen; nothing restarts on its own.

   Every cycle adds 3% boss health and damage, taken from the cycle number when
   a boss is built. Boss definitions and saved bosses are never changed.
   Every cycle also adds 0.5 points to each random event roll, up to +3 points.

   The record is one profile key, so the existing save slots keep it with the
   character: one slot's cycle never touches another slot. Older saves simply
   have no key and start at New Game+ 0. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof startNewGame !== 'function') return;

  const KEY = 'hv-ng-v1';
  const BONUS_STEP = 0.005;
  const BONUS_CAP = 0.03;

  function blank() {
    return { v: 1, level: 0, unlocked: 0, clears: 0, bosses: 0, last: 0, cycleBosses: [] };
  }

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  function readRaw() {
    const s = store();
    if (!s) return null;
    let raw = null;
    try { raw = s.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function norm(d) {
    const b = blank();
    if (!d || typeof d !== 'object') return b;
    b.level = Math.max(0, parseInt(d.level, 10) || 0);
    b.unlocked = Math.max(b.level, parseInt(d.unlocked, 10) || 0);
    b.clears = Math.max(0, parseInt(d.clears, 10) || 0);
    b.bosses = Math.max(0, parseInt(d.bosses, 10) || 0);
    b.last = Number(d.last) || 0;
    if (Array.isArray(d.cycleBosses)) {
      b.cycleBosses = d.cycleBosses.filter(i => Number.isInteger(i) && i >= 0 && i < 13);
    }
    return b;
  }

  let st = norm(readRaw());
  // The world cycle belongs to the host. A guest can set this to the host's
  // cycle for boss scaling while its own `st.level` stays untouched.
  let world = null;

  function persist() {
    const s = store();
    if (!s) return false;
    try { s.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; }
  }

  function refresh() { st = norm(readRaw()); world = null; }

  function worldLevel() { return world === null ? st.level : Math.max(0, world | 0); }
  function setWorldLevel(n) {
    world = (n === null || n === undefined) ? null : Math.max(0, parseInt(n, 10) || 0);
    return worldLevel();
  }

  function bonus() { return Math.min(BONUS_CAP, worldLevel() * BONUS_STEP); }
  function mult() { return Math.pow(1.03, worldLevel()); }
  function bossTier() { return Math.min(20, worldLevel()); }
  function bossMoves() {
    const t = bossTier();
    const moves = [];
    if (t >= 5) moves.push('volley');
    if (t >= 10) moves.push('rain');
    if (t >= 15) moves.push('sweep');
    if (t >= 20) moves.push('nova');
    return moves;
  }

  function finish(g) {
    // a second call for the same victory must not count twice
    if (g && g._ngFinishedAt === st.level) return false;
    st.clears++;
    st.unlocked = Math.max(st.unlocked, st.level + 1);
    st.last = Date.now();
    if (g) g._ngFinishedAt = st.level;
    persist();
    try {
      if (window.__evd && window.__evd.note) {
        window.__evd.note('NG+ campaign cleared at cycle ' + st.level +
          ' — cycle ' + (st.level + 1) + ' unlocked, ' + st.clears + ' clear(s)');
      }
    } catch (e) { /* diagnostics are optional */ }
    return true;
  }

  function canStart() { return st.unlocked > st.level; }

  // State that belongs to one adventure, not to the knight. Everything else
  // in the run is character data and crosses into the next cycle unchanged.
  const ADVENTURE_KEYS = [
    'peace', 'bride', 'clover', 'dragon', 'frieza', 'frieza3', 'giant',
    'mimic', 'pelican', 'pizza', 'rancor', 'kraken', 'wasteland',
    'secretMap', 'secretRolled', 'steppedOn', 'divineUsed', 'goldBoost',
    'odinBuff', 'party4', 'palHp', 'palDown', 'summonUid',
    'pelicanChief', 'pelicanZealot'
  ];
  const ADVENTURE_TAIL = /(?:Seen|Done|Beaten|Survived|Wins|Win|Plan|Rolls|Level|Maw|Hoard|Rifle|Weapon|Lost|Met|Fail|Boss)$/;

  function isAdventureKey(key) {
    return ADVENTURE_KEYS.indexOf(key) >= 0 || ADVENTURE_TAIL.test(key);
  }

  function carryRun(oldRun, next) {
    if (!oldRun || typeof oldRun !== 'object') return null;
    const out = JSON.parse(JSON.stringify(oldRun));
    for (const key of Object.keys(out)) {
      if (isAdventureKey(key)) delete out[key];
    }
    // gameboy ownership is a key item: keep the marker so a second Game Boy
    // can never be handed out, while travel stays open as a permanent unlock.
    out.gbFound = !!(oldRun.gbFound || oldRun.gbTravel);
    // The cycle is personal. Never let it move backwards, even if the world
    // was set to a different level by a co-op host.
    const oldCycle = Math.max(0, parseInt(oldRun.ng, 10) || 0);
    out.ng = Math.max(oldCycle, Math.max(0, parseInt(next, 10) || 0));

    out.boons = Object.assign({ hp: 0, mana: 0, dmg: 0 }, oldRun.boons || {});
    out.inventory = Array.isArray(oldRun.inventory) ? out.inventory : [];
    out.gold = Math.max(0, Math.floor(Number(oldRun.gold) || 0));
    out.vaultGold = Math.max(0, Math.floor(Number(oldRun.vaultGold) || 0));
    out.maxFlasks = Math.max(1, parseInt(oldRun.maxFlasks, 10) || 3);
    out.flasks = Math.min(out.maxFlasks, Math.max(0, Number(oldRun.flasks) || 0));
    out.spells = Math.max(0, parseInt(oldRun.spells, 10) || 1);
    if (typeof oldRun.name === 'string') out.name = oldRun.name;
    out.equipped = out.equipped || { weapon: null, armor: null, relic: null, relics: [] };

    // The copy breaks object identity, so point the loadout at the copied pack
    // by uid. This is the same rule a reload uses, and it prevents a carried
    // weapon from being lost when the old object is discarded.
    const byUid = uid => out.inventory.find(it => it && it.uid === uid) || null;
    const oldEq = oldRun.equipped || {};
    const oldRelics = Array.isArray(oldEq.relics) && (oldEq.relics.length > 1 || oldEq.relic)
      ? oldEq.relics : (oldEq.relic ? [oldEq.relic] : []);
    let weapon = byUid(oldEq.weapon && oldEq.weapon.uid);
    let armor = byUid(oldEq.armor && oldEq.armor.uid);
    if (!weapon) weapon = out.inventory.find(it => it && it.kind === 'weapon') || null;
    if (!armor) armor = out.inventory.find(it => it && it.kind === 'armor') || null;
    const relics = [];
    for (const it of oldRelics) {
      const copy = byUid(it && it.uid);
      if (copy && relics.indexOf(copy) < 0) relics.push(copy);
    }
    out.equipped = { weapon: weapon, armor: armor, relic: relics[0] || null, relics: relics };
    if (typeof setEquippedRelics === 'function') setEquippedRelics(out, relics);
    return out;
  }

  function start() {
    const next = st.level + 1;
    if (st.unlocked < next) return false;
    const oldRun = GAME && GAME.run;
    const hp = GAME && GAME.player ? Number(GAME.player.hp) : NaN;
    const mp = GAME && GAME.player ? Number(GAME.player.mp) : NaN;
    const flasks = Number(oldRun && oldRun.flasks);
    st.level = next;
    st.cycleBosses = [];
    world = null;
    persist();
    window.__ngStart = true;
    // Hand the cleaned character to the base new-game routine. It will reset
    // the world and load level one, but it will not replace this run.
    window.__ngCarry = { run: carryRun(oldRun, next), hp: hp, mp: mp, flasks: flasks };
    startNewGame();
    if (window.__ngCarry) window.__ngCarry = null;
    GAME._ngFinishedAt = null;
    const g = GAME;
    g.mode = 'play';
    g.banner = {
      text: 'NEW GAME+ ' + next,
      sub: 'BOSSES +' + ((mult() - 1) * 100).toFixed(1) + '%   ·   EVENTS +' +
        (bonus() * 100).toFixed(1) + ' POINTS',
      t: 4.2,
      color: '#ffd76a'
    };
    // lock the carried purse and vault into the slot before the first frame
    try { if (window.__save && window.__save.saveQuiet) window.__save.saveQuiet(); } catch (e) { /* no save */ }
    try {
      if (window.__evd && window.__evd.note) {
        window.__evd.note('NG+ ' + next + ' started — boss multiplier ' + mult().toFixed(4) +
          ', event bonus +' + (bonus() * 100).toFixed(1) + ' points');
      }
    } catch (e) { /* diagnostics are optional */ }
    return true;
  }

  function setLevel(n) {
    const v = Math.max(0, parseInt(n, 10) || 0);
    if (v === st.level) return true;
    st.level = v;
    st.unlocked = Math.max(st.unlocked, v);
    persist();
    return true;
  }

  function reset() {
    st = blank();
    world = null;
    persist();
  }

  // ---------------------------------------------------------------- hooks
  // every boss, campaign or event, is built here: one multiplier, no saved stats
  if (typeof createBoss === 'function') {
    const baseCreateBoss = createBoss;
    createBoss = function (def, level) {
      const b = baseCreateBoss(def, level);
      if (b) {
        b.ngTier = bossTier();
        b.ngMoves = bossMoves();
        b.ngMoveT = 0;
        const m = mult();
        // scale the boss that was just built, so an existing difficulty
        // tuning is kept and the 3% is added on top of it
        if (m !== 1) {
          const hp = Number(b.maxHp);
          const dmg = Number(b.dmg);
          if (isFinite(hp) && hp > 0) { b.maxHp = hp * m; b.hp = b.maxHp; }
          if (isFinite(dmg) && dmg > 0) b.dmg = dmg * m;
        }
      }
      return b;
    };
  }

  // Every fifth cycle opens one more boss move. The host's world cycle sets
  // the tier; a guest keeps its own cycle but sees the host's tier.
  if (typeof updateBoss === 'function') {
    const baseUpdateBoss = updateBoss;
    updateBoss = function (g, b, dt) {
      const out = baseUpdateBoss.apply(this, arguments);
      // The thirteen campaign bosses use js/bossevolution.js instead. Their
      // ngMoves list holds evolved attack ids, not the old generic volley/rain.
      if (!b || b.dead || b.campaign || !b.ngMoves || !b.ngMoves.length || b.state === 'intro') return out;
      b.ngMoveT = (b.ngMoveT || 0) + dt;
      if (b.ngMoveT < 9) return out;
      b.ngMoveT = 0;
      try {
        if (b.ngMoves.indexOf('volley') >= 0 && typeof bossFan === 'function') {
          bossFan(g, b, 4 + Math.min(4, Math.floor(b.ngTier / 5)), 0.24, 165);
        }
        if (b.ngMoves.indexOf('rain') >= 0 && typeof bossRain === 'function') bossRain(g, b);
      } catch (e) { /* optional in tests */ }
      return out;
    };
  }

  // one count for every boss that falls, campaign or optional
  if (typeof bossDie === 'function') {
    const baseBossDie = bossDie;
    bossDie = function (g, b) {
      const alive = !!(b && !b.dead);
      const out = baseBossDie.apply(this, arguments);
      if (alive && b && b.dead) {
        st.bosses++;
        persist();
      }
      return out;
    };
  }

  // finishing the last level opens the next cycle, but never starts it
  if (typeof nextLevel === 'function') {
    const baseNextLevel = nextLevel;
    nextLevel = function (g) {
      const last = g && (g.levelIndex + 1 >= LEVEL_TOTAL);
      const out = baseNextLevel.apply(this, arguments);
      if (last && g && g.mode === 'win') finish(g);
      return out;
    };
  }

  // a saved run carries its own cycle: an old save has none and stays at 0
  if (typeof loadLevel === 'function') {
    const baseLoadLevel = loadLevel;
    loadLevel = function (i, fresh) {
      const g = GAME;
      if (g && g._ngPendingLevel != null) {
        setLevel(g._ngPendingLevel);
        if (g.run) g.run.ng = g._ngPendingLevel;
        g._ngPendingLevel = null;
      }
      return baseLoadLevel.apply(this, arguments);
    };
  }

  // journal ids that belong to random events, with their base chance. The book
  // stays the one place discoveries are written; this only reads it.
  const EVENT_BASE = {
    ufo: 0.01, hunter: 0.01, sea: 0.01, rancor: 0.01, gameboy: 0.01,
    wasteland: 0.01, godzilla: 0.01, hell: 0.01, valhalla: 0.01,
    'kraken-seen': 0.01, 'giant-seen': 0.01, 'pelican-abduct': 0.01,
    'mimic-stalk': 0.01, 'clover-rainbow': 0.01, 'rancor-pit': 0.01,
    heaven: 0.005, pirates: 0.10, past: 0.10, rift: 0.15,
    west: 0.03, hoard: 0.03, secret: 0.45, lunar: 0.00001
  };

  function eventStats() {
    const j = (typeof window !== 'undefined') ? window.__journal : null;
    let seen = 0;
    let rare = 0;
    let legendary = 0;
    if (j && j.has) {
      for (const id in EVENT_BASE) {
        let got = false;
        try { got = !!j.has(id); } catch (e) { got = false; }
        if (!got) continue;
        seen++;
        if (EVENT_BASE[id] <= 0.01) rare++;
        if (EVENT_BASE[id] <= 0.005) legendary++;
      }
    } else if (j && j.counts) {
      try {
        const c = j.counts().find(x => x.id === 'events');
        seen = c ? c.got : 0;
      } catch (e) { seen = 0; }
    }
    return { seen, rare, legendary };
  }

  window.__ng = {
    key: KEY,
    state: () => ({ level: st.level, unlocked: st.unlocked, clears: st.clears, bosses: st.bosses, last: st.last, cycleBosses: st.cycleBosses.slice(), worldLevel: worldLevel(), tier: bossTier(), moves: bossMoves() }),
    level: () => st.level,
    worldLevel,
    setWorldLevel,
    tier: bossTier,
    moves: bossMoves,
    unlocked: () => st.unlocked,
    clears: () => st.clears,
    bonus,
    mult,
    chance: ngChance,
    eventStats,
    canStart,
    start,
    setLevel,
    finish,
    refresh,
    reset,
    bonusStep: BONUS_STEP,
    bonusCap: BONUS_CAP
  };
})();
