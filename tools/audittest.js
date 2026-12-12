// Full audit for Hollow Vigil.
// Boots the whole game (all scripts in index order plus the event modules),
// then checks the systems the other suites do not cover: every campaign boss
// and its attacks, hazards, relics, special weapons, companions, saves,
// controls, menus, maps, pits and the event probabilities.
// Run: node tools/audittest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot(seed) {
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 24 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop: noop });
      }
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  const canvasStub = {
    width: 640, height: 360, getContext: () => ctxStub,
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }),
    focus: noop
  };
  const el = () => ({
    style: {}, classList: { add: noop, remove: noop, contains: () => false },
    setAttribute: noop, addEventListener: noop, appendChild: noop, remove: noop,
    textContent: '', id: '', type: '', blur: noop, focus: noop
  });
  const body = {
    dataset: {},
    classList: { add: noop, remove: noop, contains: () => false },
    appendChild: noop
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : null),
    createElement: el,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop,
    head: { appendChild: noop },
    body,
    documentElement: el(),
    fullscreenElement: null
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [] };
  sandbox.matchMedia = () => ({ matches: false, addEventListener: noop });
  sandbox.location = { href: 'http://localhost/' };
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'terrain.js',
    'art.js', 'art2.js', 'weaponskin.js', 'art3.js', 'itemart.js', 'packs.js', 'shop.js',
    'bosshud.js', 'touch.js', 'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'pc.js',
    'gamepad.js', 'rift.js', 'past.js', 'firearms.js', 'terminator.js', 'backdrops.js',
    'spells.js', 'valhalla.js', 'quips.js', 'helmets.js', 'save.js', 'coop.js', 'hazards.js',
    'summon.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js',
    'padmap.js', 'gameboy.js', 'mimic.js', 'giant.js', 'kraken.js', 'pelican.js', 'secret.js',
    'journal.js', 'bride.js', 'pausemenu.js', 'tuning.js', 'leprechaun.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, ls, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

const A = boot();
const run = A.run;

const fresh = (level) => run(`(() => {
  for (const n of ['__clover', '__dragon', '__pirates', '__hell', '__west', '__ufo', '__sea',
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop',
    '__mimic', '__giant', '__kraken', '__pelican', '__journal', '__hz']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  GAME.run.kraken = 'none';
  GAME.run.pelican = 'none';
  loadLevel(${level === undefined ? 0 : level}, true);
  GAME.mode = 'play';
  return true;
})()`);

scenario('project inventory', () => {
  const out = run(`(() => ({
    levels: LEVEL_TOTAL,
    names: LEVELS.map(l => l.name),
    bosses: LEVELS.map(l => l.boss.name),
    ais: LEVELS.map(l => l.boss.ai),
    main: __journal.entries.filter(e => e.cat === 'bestiary' && e.id.indexOf('main-') === 0).length,
    cats: __journal.cats.map(c => c.id),
    relics: RELIC_BASE.length,
    weapons: WEAPON_BASE.length,
    armor: ARMOR_BASE.length,
    spells: SPELLS.length,
    helmets: __helmets.list.length,
    events: ['__rift', '__past', '__hunter', '__valhalla', '__pirates', '__hell', '__dragon',
      '__west', '__ufo', '__sea', '__gb', '__secret', '__bride', '__mimic', '__giant',
      '__kraken', '__pelican', '__clover', '__hz', '__coop'].filter(n => !!window[n]).length
  }))()`);
  check('13 campaign levels', out.levels === 13, out.levels);
  check('13 unique level names', new Set(out.names).size === 13, out.names);
  check('13 named bosses', out.bosses.length === 13 && out.bosses.every(n => n && n.length > 3), out.bosses);
  check('boss archetypes vary', new Set(out.ais).size >= 5, out.ais);
  check('13 main journal pages', out.main === 13, out.main);
  check('7 journal sections', out.cats.length === 7, out.cats);
  check('the sections are in order', out.cats.join(',') === 'discoveries,characters,quests,events,bestiary,inventory,history', out.cats);
  check('8 relics, 14 weapons, 4 armors', out.relics === 8 && out.weapons === 14 && out.armor === 4, out);
  check('6 spells', out.spells >= 6, out.spells);
  check('7 helmets', out.helmets === 7, out.helmets);
  check('20 event systems loaded', out.events === 20, out.events);
});

scenario('all 13 campaign bosses: spawn, intro, attacks, damage, death, reward', () => {
  fresh(0);
  const out = run(`(() => {
    const res = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      loadLevel(i, true);
      GAME.mode = 'play';
      const lv = GAME.level;
      const p = GAME.player;
      p.hp = 99999; p.maxHp = 99999; p.iframes = 999;
      p.x = lv.arenaStart + 90; p.y = lv.groundY - 30;
      update(1 / 60);
      const b = GAME.boss;
      const spawned = !!b;
      const intro = GAME.bossIntro > 0;
      const fog = GAME.fogActive;
      const hp0 = b ? b.hp : 0;
      if (b) damageBoss(GAME, b, 10, p.x, false);
      const hurt = b ? b.hp < hp0 : false;
      const seen = {};
      let proj = 0, enemies = 0;
      for (let f = 0; f < 600; f++) {
        if (b && !b.dead) { p.x = b.x - 80; p.y = lv.groundY - 30; p.hp = 99999; p.iframes = 999; }
        update(1 / 60);
        if (b) seen[b.state] = 1;
        proj = Math.max(proj, GAME.projectiles.length);
        enemies = Math.max(enemies, GAME.enemies.length);
      }
      const attackStates = ['slam', 'charge', 'fan', 'orb', 'rain', 'dive', 'burst', 'dash', 'slash', 'summon'];
      const attacked = Object.keys(seen).some(s => attackStates.indexOf(s) >= 0) || proj > 0 || enemies > 0;
      const alive = b && !b.dead;
      if (b) damageBoss(GAME, b, 999999, p.x, false);
      const dead = b && b.dead;
      const gate = lv.gateOpen;
      const boon = GAME.run.boons.dmg;
      res.push({ i, name: lv.boss.name, ai: lv.boss.ai, spawned, intro, fog, hurt, attacked,
        seen: Object.keys(seen), proj, enemies, alive, dead, gate, boon });
    }
    return res;
  })()`);
  for (const r of out) {
    check('level ' + (r.i + 1) + ' ' + r.name + ' spawns with intro and fog', r.spawned && r.intro && r.fog, r);
    check('level ' + (r.i + 1) + ' takes damage', r.hurt === true, r);
    check('level ' + (r.i + 1) + ' attacks (' + r.ai + ')', r.attacked === true, r);
    check('level ' + (r.i + 1) + ' dies and opens the gate', r.dead === true && r.gate === true, r);
    check('level ' + (r.i + 1) + ' pays the boon', r.boon >= 1, r.boon);
  }
  check('all 13 bosses were alive before the killing blow', out.every(r => r.alive), out.filter(r => !r.alive).map(r => r.i));
  check('all 13 bosses are recorded', run('__helmets.bosses.length') === 13, run('__helmets.bosses.length'));
  const win = run(`(() => {
    loadLevel(12, true); GAME.mode = 'play';
    const p = GAME.player; p.hp = 99999; p.maxHp = 99999; p.iframes = 999;
    p.x = GAME.level.arenaStart + 90; p.y = GAME.level.groundY - 30;
    update(1 / 60);
    damageBoss(GAME, GAME.boss, 999999, p.x, false);
    nextLevel(GAME);
    return { mode: GAME.mode, name: GAME.boss ? GAME.boss.name : null };
  })()`);
  check('the final boss completes the campaign', win.mode === 'win', win);
});

scenario('hazards on every level', () => {
  const out = run(`(() => {
    __hz.disabled = false;
    const res = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      loadLevel(i, true);
      const c = __hz.counts();
      const lv = GAME.level;
      const bad = [];
      if (c) {
        for (const k of ['spikes', 'jets', 'rocks', 'blades', 'pools', 'crates', 'crumble', 'movers']) {
          const arr = lv.hz[k] || [];
          for (const o of arr) if (o.x >= lv.arenaStart) bad.push(k + '@' + o.x);
        }
      }
      res.push({ i, c, cache: c && c.cache, secret: __hz.secretChests(), bad });
    }
    return res;
  })()`);
  for (const r of out) {
    const total = r.c ? Object.keys(r.c).filter(k => k !== 'cache').reduce((n, k) => n + r.c[k], 0) : 0;
    check('level ' + (r.i + 1) + ' has hazards', r.c && total > 0, r.c);
    check('level ' + (r.i + 1) + ' has a secret cache', r.cache === true && r.secret >= 1, r);
    check('level ' + (r.i + 1) + ' keeps hazards out of the arena', r.bad.length === 0, r.bad);
  }
  const dmg = run(`(() => {
    loadLevel(0, true); GAME.mode = 'play';
    const p = GAME.player; p.hp = 100; p.maxHp = 100; p.iframes = 0;
    __hz.hit('spike');
    return { hp: p.hp, dead: p.dead };
  })()`);
  check('a spike hurts the knight', dmg.hp < 100, dmg);
  const touch = run(`(() => {
    __hz.disabled = false;
    let found = null;
    for (let i = 0; i < LEVEL_TOTAL && !found; i++) {
      loadLevel(i, true);
      const s = GAME.level.hz && GAME.level.hz.spikes[0];
      if (s) found = { i, s };
    }
    if (!found) return { none: true };
    const p = GAME.player;
    p.hp = 100; p.maxHp = 100; p.iframes = 0;
    p.x = found.s.x + 2; p.y = found.s.y - p.h; p.vx = 0; p.vy = 0;
    GAME.mode = 'play';
    update(1 / 60);
    return { i: found.i, hp: p.hp, dead: p.dead };
  })()`);
  check('walking onto a spike hurts', touch.hp < 100, touch);
});

scenario('every relic changes the stats', () => {
  fresh(0);
  const out = run(`(() => {
    const res = [];
    for (const b of RELIC_BASE) {
      const it = { uid: ITEM_UID++, kind: 'relic', rarity: 0, base: b.id, name: b.name, effect: b.effect, v: b.v, desc: b.desc };
      GAME.run.inventory.push(it);
      equipItem(GAME, it);
      const s = GAME.stats;
      res.push({ id: b.id, effect: b.effect, lifesteal: s.lifesteal, mana: s.manaRegen, armor: s.armor,
        stam: s.stamRegen, thorns: s.thorns, crit: s.crit, heal: s.healOnKill, maxHp: GAME.player.maxHp });
    }
    GAME.run.equipped.relic = null;
    refreshStats();
    return res;
  })()`);
  const want = {
    heartstone: 'maxHp', bloodstone: 'lifesteal', emberheart: 'mana', ironskin: 'armor',
    swiftband: 'stam', thornlet: 'thorns', holloweye: 'crit', seed: 'heal'
  };
  for (const r of out) {
    check('relic ' + r.id + ' applies ' + r.effect, r[want[r.id]] > 0, r);
  }
  check('unequipping clears the relic', run('GAME.run.equipped.relic') === null);
});

scenario('special weapons equip and fire', () => {
  fresh(0);
  const out = run(`(() => {
    const bases = ['mjolnir', 'laserblade', 'trident', 'revolver', 'hellfire', 'katana', 'ma5', 'shotgun', 'sawedoff'];
    const res = [];
    for (const base of bases) {
      const it = { uid: ITEM_UID++, kind: 'weapon', rarity: 4, base, name: base, dmg: 20, spd: 1, reach: 1,
        firearm: ['ma5', 'shotgun', 'sawedoff'].indexOf(base) >= 0 };
      GAME.run.inventory.push(it);
      equipItem(GAME, it);
      const gun = typeof firearmEquipped === 'function' ? firearmEquipped(GAME) : null;
      let shots = 0;
      if (gun) {
        GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
        GAME.player.stam = 100; GAME.player.state = 'idle'; GAME.player.t = 0;
        const n0 = GAME.projectiles.length;
        __guns.shoot();
        shots = GAME.projectiles.length - n0;
      }
      res.push({ base, dmg: GAME.stats.dmg, gun: !!gun, shots });
    }
    return res;
  })()`);
  for (const r of out) {
    check('weapon ' + r.base + ' equips', r.dmg > 3, r);
    if (r.gun) check('weapon ' + r.base + ' fires', r.shots > 0, r);
  }
});

scenario('companions: dragon, doc, beatrix, chief, creature', () => {
  fresh(0);
  const dragon = run(`(() => {
    __dragon.disabled = false; __dragon.reset();
    __dragon.enter();
    GAME.boss.hp = GAME.boss.maxHp * 0.49;
    for (let i = 0; i < 120; i++) update(1 / 60);
    const friend = __dragon.friend;
    const list = __summon.list;
    __summon.pick = list.indexOf('dragon');
    const called = __summon.call();
    return { friend, list, called, ally: !!__dragon.ally, used: __dragon.used };
  })()`);
  check('the dragon becomes a friend', dragon.friend === true, dragon);
  check('the dragon is in the summon list', dragon.list.indexOf('dragon') >= 0, dragon.list);
  check('the dragon answers the call', dragon.called === true && dragon.ally === true, dragon);
  check('the dragon summon is spent', dragon.used === true, dragon);

  const chief = run(`(() => {
    GAME.run.chief = true;
    const list = __summon.list;
    __summon.pick = list.indexOf('chief');
    const on = __summon.call();
    const ally = __chief.ally;
    const off = __summon.call();
    return { list, on, ally, off, after: __chief.ally };
  })()`);
  check('Master Chief is in the summon list', chief.list.indexOf('chief') >= 0, chief.list);
  check('Master Chief joins and stands down', chief.on === true && chief.ally === true && chief.off === true && chief.after === false, chief);

  const others = run(`(() => {
    GAME.run.doc = true;
    __bride.setCompanion(true);
    const list = __summon.list;
    return { list, doc: list.indexOf('doc') >= 0, beatrix: list.indexOf('beatrix') >= 0 };
  })()`);
  check('Doc is in the summon list', others.doc === true, others.list);
  check('Beatrix is in the summon list', others.beatrix === true, others.list);

  const gb = run(`(() => {
    __gb.disabled = false;
    __gb.enter(); __gb.starter(); __gb.fight('grunt'); __gb.winNow(); __gb.closeBattle(); __gb.leave();
    const panel = __gb.openPanel();
    __gb.pick(0);
    const called = __gb.summon();
    const ally = !!__gb.ally;
    __gb.dismiss();
    __gb.closePanel();
    return { panel, called, ally, after: !!__gb.ally };
  })()`);
  check('the creature panel opens', gb.panel === true, gb);
  check('a captured creature answers', gb.called === true && gb.ally === true, gb);
  check('the creature can be dismissed', gb.after === false, gb);

  const move = run(`(() => {
    GAME.run.chief = true;
    __chief.summon();
    GAME.mode = 'play';
    const p = GAME.player;
    p.dead = false; p.hp = p.maxHp; p.x = 200; p.vx = 0; p.state = 'idle';
    keys.KeyD = true;
    const trace = [];
    for (let i = 0; i < 30; i++) { update(1 / 60); if (i % 10 === 0) trace.push([Math.round(p.x), K.right(), !!keys.KeyD, Math.round(p.vx)]); }
    keys.KeyD = false;
    return { x: p.x, ally: __chief.ally, mode: GAME.mode, dead: p.dead, state: p.state, vx: p.vx, right: K.right(), level: GAME.level.def.name, trace, bind: __keys.binds.right };
  })()`);
  check('a companion does not block movement', move.x > 220 && move.ally === true, move);
});

scenario('journal structure and hidden pages', () => {
  const out = run(`(() => ({
    main: __journal.entries.filter(e => e.cat === 'bestiary' && e.id.indexOf('main-') === 0).length,
    cats: __journal.cats.map(c => c.id),
    dupes: (() => { const ids = __journal.entries.map(e => e.id); return ids.filter((id, i) => ids.indexOf(id) !== i); })(),
    noArt: __journal.entries.filter(e => !e.art).length,
    odin: __journal.has('odin'),
    total: __journal.total
  }))()`);
  check('13 main pages', out.main === 13, out.main);
  check('7 sections in order', out.cats.join(',') === 'discoveries,characters,quests,events,bestiary,inventory,history', out.cats);
  check('no duplicate pages', out.dupes.length === 0, out.dupes);
  check('every page has art', out.noArt === 0, out.noArt);
  check('an unseen page stays hidden', out.odin === false, out.odin);
  const render = run(`(() => {
    __journal.reset();
    for (const e of __journal.entries) __journal.record(e.id, true);
    startNewGame(); GAME.mode = 'paused'; __journal.open();
    let pages = 0;
    for (const c of __journal.cats) {
      __journal.cat = c.id;
      const rows = __journal.entries.filter(e => e.cat === c.id).length;
      for (let i = 0; i < rows; i++) { render(); pages++; }
    }
    __journal.close();
    return { pages, total: __journal.total };
  })()`);
  check('every journal page draws', render.pages === render.total, render);
});

scenario('save and load keeps every unlock', () => {
  fresh(0);
  const saved = run(`(() => {
    GAME.run.gold = 321;
    GAME.run.doc = true;
    GAME.run.chief = true;
    GAME.run.pelicanRifle = true;
    GAME.run.bride = { met: true, stage: 2, done: false };
    GAME.run.inventory.push({ uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'ma5', name: 'MA5', dmg: 18, spd: 1, reach: 1, firearm: true });
    __helmets.unlock('rift');
    __journal.record('sea');
    __gb.disabled = false; __gb.enter(); __gb.starter(); __gb.leave();
    __save.save();
    const info = __save.info();
    GAME.run.gold = 0; GAME.run.doc = false; GAME.run.chief = false; GAME.run.pelicanRifle = false;
    GAME.run.bride = null; GAME.run.inventory = [];
    const ok = __save.load();
    return {
      ok, info,
      gold: GAME.run.gold, doc: !!GAME.run.doc, chief: !!GAME.run.chief,
      rifle: !!GAME.run.pelicanRifle, stage: GAME.run.bride && GAME.run.bride.stage,
      ma5: GAME.run.inventory.some(i => i && i.base === 'ma5'),
      helmet: __helmets.list.find(h => h.id === 'rift').owned,
      journal: __journal.has('sea'), gb: __gb.count
    };
  })()`);
  check('the save is written', saved.ok === true && !!saved.info, saved);
  check('gold comes back', saved.gold === 321, saved.gold);
  check('companions come back', saved.doc === true && saved.chief === true, saved);
  check('the rifle comes back', saved.rifle === true && saved.ma5 === true, saved);
  check('the bride stage comes back', saved.stage === 2, saved.stage);
  check('the helmet comes back', saved.helmet === true, saved.helmet);
  check('the journal comes back', saved.journal === true, saved.journal);
  check('the creature collection comes back', saved.gb >= 1, saved.gb);

  const B = boot(A.ls);
  const reload = B.run(`(() => {
    const before = { gb: __gb.count, save: __save.has(), dragon: __dragon.friend };
    const ok = __save.load();
    return { before, ok, gold: GAME.run.gold, doc: !!GAME.run.doc, chief: !!GAME.run.chief,
      rifle: !!GAME.run.pelicanRifle, ma5: GAME.run.inventory.some(i => i && i.base === 'ma5'),
      helmet: __helmets.list.find(h => h.id === 'rift').owned, journal: __journal.has('sea') };
  })()`);
  check('a fresh page sees the save', reload.before.save === true, reload.before);
  check('a fresh page sees the creatures', reload.before.gb >= 1, reload.before.gb);
  check('a fresh page sees the dragon friend', reload.before.dragon === true, reload.before.dragon);
  check('a fresh page loads the run', reload.ok === true && reload.gold === 321 && reload.doc && reload.chief, reload);
  check('a fresh page loads the rifle and unlocks', reload.rifle && reload.ma5 && reload.helmet && reload.journal, reload);
});

scenario('helmets unlock from their events', () => {
  const out = run(`(() => {
    __helmets.reset();
    const before = __helmets.list.find(h => h.id === 'winged').owned;
    __valhalla.enter();
    update(1 / 60);
    const after = __helmets.list.find(h => h.id === 'winged').owned;
    const equipped = __helmets.equipped;
    __valhalla.leave();
    return { before, after, equipped };
  })()`);
  check('reaching Valhalla unlocks the winged helm', out.before === false && out.after === true, out);
  check('the winged helm goes on the knight', out.equipped === 'winged', out.equipped);
});

scenario('controls and menus', () => {
  const keys = run(`(() => {
    const d = Object.assign({}, __keys.defaults);
    __keys.binds.left = 'KeyZ';
    keys.KeyZ = true;
    const left = K.left();
    keys.KeyZ = false;
    __keys.binds.left = d.left;
    return { d, left };
  })()`);
  check('default keys are set', keys.d.left === 'KeyA' && keys.d.jump === 'Space' && keys.d.light === 'KeyJ', keys.d);
  check('a rebound key works', keys.left === true, keys.left);

  fresh(0);
  const menu = run(`(() => {
    GAME.mode = 'build';
    GAME.player.state = 'idle';
    just.KeyJ = true;
    update(1 / 60);
    const state = GAME.player.state;
    GAME.mode = 'play';
    return { state, rows: __menu.menu.length, ids: __menu.menu.map(r => r.id), tabs: __packs.tabs.length };
  })()`);
  check('the armaments menu does not attack', menu.state !== 'attack', menu.state);
  check('the title menu has six rows', menu.rows === 6, menu.rows);
  check('no index rows are left', menu.ids.join(',') === 'play,keep,continue,journal,knight,controls', menu.ids);
  check('three pack tabs', menu.tabs === 3, menu.tabs);

  const pages = run(`(() => {
    const out = [];
    for (const id of ['knight', 'controls']) {
      __menu.open(id);
      render();
      out.push({ id, page: __menu.page });
    }
    GAME.mode = 'title';
    __menu.open('continue');
    const mode = GAME.mode;
    const slots = __save.slots().length;
    __save.closeSlots();
    const after = GAME.mode;
    __save.load();
    const loaded = GAME.mode;
    __pausemenu.leave();
    const title = GAME.mode;
    return { out, mode, slots, after, loaded, title, box: __pausemenu.box };
  })()`);
  for (const p of pages.out) check('menu page ' + p.id + ' opens and draws', p.page === p.id, p);
  check('continue opens the save files', pages.mode === 'slots', pages.mode);
  check('five save slots are listed', pages.slots === 5, pages.slots);
  check('back returns to the title', pages.after === 'title', pages.after);
  check('a slot loads the game', pages.loaded === 'play', pages.loaded);
  check('the pause menu returns to the title', pages.title === 'title', pages.title);
  check('the pause menu has its button', !!pages.box, pages.box);
  const padmap = run(`(() => {
    __padmap.open();
    const mode = GAME.mode;
    const actions = __padmap.actions.length;
    __padmap.close();
    return { mode, actions, after: GAME.mode };
  })()`);
  check('the pad remap screen opens', padmap.mode === 'padmap' && padmap.actions >= 9, padmap);
  check('the co-op API is present', run('typeof __coop === "object" && __coop.role === null') === true);
});

scenario('maps: bounds, floor and reachable arena', () => {
  fresh(0);
  const out = run(`(() => {
    __hz.disabled = false;
    const res = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      loadLevel(i, true);
      const lv = GAME.level;
      const badList = lv.plats.filter(p => p.x < -120 || p.x + p.w > lv.width + 200).map(p => [p.x, p.w, p.kind || '']);
      const badPlat = badList.length;
      const badChest = lv.chests.filter(c => c.x < 0 || c.x > lv.width || c.y > lv.groundY + 20).length;
      const grounds = (lv.grounds || []).slice().sort((a, b) => a.x - b.x);
      let gap = 0;
      for (let k = 1; k < grounds.length; k++) gap = Math.max(gap, grounds[k].x - (grounds[k - 1].x + grounds[k - 1].w));
      const covers = (x) => grounds.some(g => x >= g.x && x <= g.x + g.w);
      const path = [];
      for (let x = lv.spawn.x; x <= lv.arenaStart; x += 40) path.push(covers(x));
      const holes = path.filter(v => !v).length;
      res.push({ i, name: lv.def.name, width: lv.width, arena: lv.arenaStart, spawn: lv.spawn.x,
        gate: lv.gate.x, badPlat, badList, badChest, gap, holes, grounds: grounds.length, cache: lv.hz && lv.hz.cache ? 1 : 0 });
    }
    return res;
  })()`);
  for (const r of out) {
    check('level ' + (r.i + 1) + ' ' + r.name + ' is inside its bounds', r.badPlat === 0 && r.badChest === 0, r);
    check('level ' + (r.i + 1) + ' has a floor path to the arena', r.gap < 140, r);
    check('level ' + (r.i + 1) + ' has a secret cache', r.cache === 1, r);
  }
});

scenario('pit death and respawn', () => {
  fresh(0);
  const out = run(`(() => {
    const p = GAME.player;
    p.safeX = 120; p.safeY = 200;
    p.x = 300; p.y = H + 120; p.vy = 0;
    updatePlayer(GAME, 1 / 60);
    const dead = p.dead, x = p.x, y = p.y;
    playerDie(GAME);
    return { dead, x, y, mode: GAME.mode, corpse: GAME.corpses.length, level: GAME.corpses[0] && GAME.corpses[0].level };
  })()`);
  check('a fall kills the knight at the last safe spot', out.dead === true && out.x === 120 && out.y === 200, out);
  check('the death screen opens with a corpse', out.mode === 'dead' && out.corpse >= 1 && out.level === 0, out);
});

scenario('event probabilities are unchanged', () => {
  const p = run(`(() => ({
    rift: __rift.chance, past: __past.chance, hunter: __hunter.chance, pirate: __pirates.chance,
    hell: __hell.chance, hoard: __dragon.chance, west: __west.chance, gb: __gb.chance,
    bride: __bride.chance, mimic: __mimic.chance, giant: __giant.chance, kraken: __kraken.chance,
    pelican: __pelican.chance, clover: __clover.chance, vhDeath: __valhalla.RATE_DEATH, vhBoss: __valhalla.RATE_BOSS
  }))()`);
  const want = { rift: 0.15, past: 0.10, hunter: 0.01, pirate: 0.10, hell: 0.01, hoard: 0.03,
    west: 0.03, gb: 0.01, bride: 0.01, mimic: 0.01, giant: 0.01, kraken: 0.01, pelican: 0.01,
    clover: 0.01, vhDeath: 0.01, vhBoss: 0.15 };
  for (const k of Object.keys(want)) check('chance ' + k + ' is ' + want[k], p[k] === want[k], p[k]);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL AUDIT CHECKS PASSED');
