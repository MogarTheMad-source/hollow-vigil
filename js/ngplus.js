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

  function persist() {
    const s = store();
    if (!s) return false;
    try { s.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; }
  }

  function refresh() { st = norm(readRaw()); }

  function bonus() { return Math.min(BONUS_CAP, st.level * BONUS_STEP); }
  function mult() { return Math.pow(1.03, st.level); }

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

  function start() {
    const next = st.level + 1;
    if (st.unlocked < next) return false;
    st.level = next;
    st.cycleBosses = [];
    persist();
    window.__ngStart = true;
    startNewGame();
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
    persist();
  }

  // ---------------------------------------------------------------- hooks
  // every boss, campaign or event, is built here: one multiplier, no saved stats
  if (typeof createBoss === 'function') {
    const baseCreateBoss = createBoss;
    createBoss = function (def, level) {
      const b = baseCreateBoss(def, level);
      if (b) {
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
    state: () => ({ level: st.level, unlocked: st.unlocked, clears: st.clears, bosses: st.bosses, last: st.last, cycleBosses: st.cycleBosses.slice() }),
    level: () => st.level,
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
