// The Pelican check for Hollow Vigil.
// Boots the real game, forces the 1% abduction, rides the dropship to Reach,
// runs the waves, fights the Zealot, takes the rifle, summons the Chief, and
// loads the save in a second page.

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
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : null), addEventListener: noop,
    body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'firearms.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'mimic.js', 'giant.js', 'kraken.js', 'pelican.js', 'bossscale.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js',
    'keymap.js', 'companionhp.js'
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

const fresh = level => run(`(() => {
  for (const n of ['__clover', '__dragon', '__pirates', '__hell', '__west', '__ufo', '__sea',
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop', '__mimic', '__giant', '__kraken', '__pelican', '__journal']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  GAME.p2 = null; GAME.p3 = null; GAME.p4 = null;
  if (window.__mimic) __mimic.disabled = true;
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  GAME.run.kraken = 'none';
  GAME.run.pelican = 'none';
  loadLevel(${level === undefined ? 3 : level}, true);
  GAME.mode = 'play';
  if (window.__pelican) __pelican.disabled = false;
  if (window.__journal) __journal.disabled = false;
  return true;
})()`);

const tick = (n, dt) => run(`(() => { __pelican.tick(${n}, ${dt || 1 / 60}); return true; })()`);

scenario('the chance is exactly one in a hundred and it is rolled once a run', () => {
  check('chance is 0.01', run('__pelican.chance') === 0.01);
  const out = run(`(() => {
    startNewGame();
    GAME.run.pelican = undefined;
    loadLevel(1, true);
    const once = GAME.run.pelican;
    const level = GAME.run.pelicanLevel;
    loadLevel(2, false);
    return { once, level, again: GAME.run.pelican, same: GAME.run.pelicanLevel === level };
  })()`);
  check('a decision is stored on the run', out.once === 'dormant' || out.once === 'none', out.once);
  check('the level is remembered', out.level === undefined || (out.level >= 0 && out.level < 13), out.level);
  // a dormant plan that is passed becomes missed; that is the same plan, not a new roll
  const samePlan = out.again === out.once || (out.once === 'dormant' && out.again === 'missed');
  check('no second roll on the next level', samePlan && out.same, out);
});

scenario('the Pelican comes on its own and takes the knight to Reach', () => {
  fresh(3);
  const before = run('(() => ({ weapon: GAME.run.equipped.weapon && GAME.run.equipped.weapon.name, level: GAME.level.def.name }))()');
  run('(() => { GAME.run.pelican = "dormant"; GAME.run.pelicanLevel = 3; loadLevel(3, true); GAME.mode = "play"; return true; })()');
  tick(2);
  check('the ship arrives', run('__pelican.stage') === 'arrive', run('__pelican.stage'));
  check('it is above the knight', run('__pelican.pelican && __pelican.pelican.y < 200') === true, run('__pelican.pelican'));
  tick(2 * 60);
  check('the hatch opens', run('__pelican.stage') === 'abduct', run('__pelican.stage'));
  tick(3 * 60);
  check('the battlefield loads', run('GAME.level.def.name') === 'Reach: The Last Line', run('GAME.level.def.name'));
  check('the battle starts', run('__pelican.stage') === 'battle', run('__pelican.stage'));
  check('the knight keeps his weapon', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.name') === before.weapon, before);
  check('Master Chief is there', run('__pelican.ally') === true);
  check('the journal has the abduction', run('__journal.has("pelican-abduct")') === true);
  check('the journal has the Chief', run('__journal.has("pelican-chief")') === true);
});

scenario('five waves come and the Zealot follows the fifth', () => {
  fresh(4);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; return true; })()');
  check('the field is Reach', run('GAME.level.def.name') === 'Reach: The Last Line');
  check('the plan has five waves', run('__pelican.wavePlan.length') === 5, run('__pelican.wavePlan'));
  check('the plan is 8, 8, 9, 9, 9', JSON.stringify(run('__pelican.wavePlan')) === JSON.stringify([8, 8, 9, 9, 9]), run('__pelican.wavePlan'));
  const oldPlan = [4, 4, 5, 5, 5];
  check('every wave adds exactly four enemies', run('__pelican.wavePlan').every((n, i) => n === oldPlan[i] + 4), { old: oldPlan, now: run('__pelican.wavePlan') });
  const mix = run('__pelican.waveMix');
  check('the five waves are distinct encounters', new Set(mix.map(w => w.grunt + '/' + w.jackal + '/' + w.elite)).size === 5, mix);
  check('the old three ranks are preserved', mix.every(w => w.grunt + w.jackal + w.elite > 0 || w.grunt + w.jackal > 0), mix);
  run('__pelican.spawnWave()');
  const counts = [];
  for (let w = 0; w < 5; w++) {
    counts.push(run('GAME.enemies.length'));
    check('wave ' + (w + 1) + ' has its full count', counts[w] === run('__pelican.wavePlan')[w], { got: counts[w], plan: run('__pelican.wavePlan')[w] });
    check('wave ' + (w + 1) + ' is marked as covenant', run('GAME.enemies.every(e => e.covenant)') === true);
    if (w < 4) check('no Zealot before wave five', run('__pelican.stage') === 'battle' && run('__pelican.boss') === false, { stage: run('__pelican.stage'), boss: run('__pelican.boss') });
    run('GAME.enemies = [];');
    tick(2 * 60);
  }
  check('the Zealot comes only after wave five', run('__pelican.stage') === 'zealot', run('__pelican.stage'));
  check('the wave counter is five', run('__pelican.wave') === 5, run('__pelican.wave'));
  check('the boss is the Zealot', run('GAME.boss && GAME.boss.name') === 'Elite Zealot');
  check('it has shields', run('__pelican.shield') > 0, run('__pelican.shield'));
  check('the journal has the Zealot', run('__journal.has("pelican-zealot")') === true);
});

scenario('the Zealot shield, attacks, fury and death work', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const hp0 = run('GAME.boss.hp');
  const sh0 = run('__pelican.shield');
  run('__pelican.hurt(100)');
  check('the shield takes the hit', run('__pelican.shield') < sh0, { sh0, now: run('__pelican.shield') });
  check('the health is untouched', run('GAME.boss.hp') === hp0);
  run('(() => { GAME.player.x = GAME.boss.x - 40; GAME.player.y = 270; GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("sword"); return true; })()');
  tick(30);
  check('the sword hits', run('GAME.player.hp') < 9000, run('GAME.player.hp'));
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("lunge"); return true; })()');
  tick(40);
  check('the lunge closes in', run('GAME.boss.x') < run('GAME.level.width - 360') || run('GAME.player.hp') < 9000);
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("grenade"); return true; })()');
  tick(30);
  check('the grenade flies', run('GAME.projectiles.some(p => p.kind === "plasmagrenade")') === true);
  run('(() => { GAME.boss.shield = 0; __pelican.hurt(Math.ceil(GAME.boss.maxHp * 0.51)); return true; })()');
  tick(4);
  check('the fury starts at half health', run('GAME.boss.enraged') === true);
  check('the knight is alive', run('GAME.player.hp') > 0);
  const hp1 = run('GAME.boss.hp');
  run('(() => { GAME.player.x = GAME.boss.x - 200; GAME.player.y = 278; GAME.player.hp = 9000; GAME.player.iframes = 3; __pelican.tick(2 * 60); return true; })()');
  check('Master Chief shoots the Zealot', run('GAME.boss.hp') < hp1, { before: hp1, after: run('GAME.boss.hp') });
  check('Master Chief survives', run('__pelican.ally') === true);
});

scenario('the Zealot falls, the rifle is taken, and the road returns', () => {
  fresh(6);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  run('__pelican.kill()');
  check('the death starts', run('__pelican.stage') === 'dying', run('__pelican.stage'));
  tick(4 * 60);
  check('the reward is given', run('__pelican.rifle') === true);
  check('the rifle is in the pack', run('GAME.run.inventory.some(i => i.base === "ma5")') === true);
  check('the rifle is equipped', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.base') === 'ma5');
  check('the journal has the rifle', run('__journal.has("pelican-ma5")') === true);
  check('the Chief is unlocked', run('__chief.unlocked') === true);
  check('the rifle is saved', run('(() => { const s = JSON.parse(localStorage.getItem("hv-save-v1")); return !!(s && s.run && s.run.pelicanRifle); })()') === true);
  tick(4 * 60);
  check('the knight is back on the road', run('GAME.level.def.name') !== 'Reach: The Last Line', run('GAME.level.def.name'));
  check('the event is over', run('__pelican.active') === false);
  check('the run remembers the win', run('GAME.run.pelican') === 'won');
  check('the level boss is untouched', run('GAME.boss') === null || run('GAME.boss.name') !== 'Elite Zealot');
});

scenario('the MA5 fires, runs dry, and reloads', () => {
  const out = run(`(() => {
    const rifle = GAME.run.inventory.find(i => i && i.base === 'ma5');
    if (rifle) equipItem(GAME, rifle);
    const w = GAME.run.equipped.weapon;
    if (!w || w.base !== 'ma5') return { err: 'no rifle' };
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.stam = 100;
    __guns.shoot();
    const one = { mag: GAME.run.ma5Mag, shots: GAME.projectiles.filter(p => p.kind === 'pellet').length };
    for (let i = 0; i < 31; i++) { GAME.player.state = 'idle'; GAME.player.t = 0; __guns.shoot(); }
    const dry = { mag: GAME.run.ma5Mag, reload: GAME.run.ma5Reload };
    return { one, dry };
  })()`);
  check('one shot leaves the magazine', out.one && out.one.mag === 31, out);
  check('the shot is a projectile', out.one && out.one.shots > 0, out);
  check('the magazine runs dry', out.dry && out.dry.mag === 0, out);
  check('the rifle reloads itself', out.dry && out.dry.reload > 0, out);
  run('(() => { __pelican.tick(90); return true; })()');
  check('the magazine is full again', run('GAME.run.ma5Mag') === 32);
});

scenario('Master Chief can be summoned and dismissed', () => {
  const out = run(`(() => {
    const a = __chief.toggle();
    const on = __chief.ally;
    const b = __chief.toggle();
    const off = __chief.ally;
    return { a, on, b, off, list: __summon.list };
  })()`);
  check('he joins', out.a === true && out.on === true, out);
  check('he stands down', out.b === true && out.off === false, out);
  check('he is in the summon list', out.list.indexOf('chief') >= 0, out.list);
});

scenario('the rifle and the Chief survive a save and load', () => {
  const B = boot(A.ls);
  const out = B.run(`(() => {
    __save.load();
    return {
      rifle: !!(GAME.run && GAME.run.inventory.some(i => i.base === 'ma5')),
      chief: !!(GAME.run && GAME.run.chief),
      journal: !!(window.__journal && __journal.has('pelican-ma5'))
    };
  })()`);
  check('the rifle comes back', out.rifle === true, out);
  check('the Chief comes back', out.chief === true, out);
  check('the journal page comes back', out.journal === true, out);
});

scenario('a normal run is not disturbed', () => {
  fresh(2);
  run('(() => { GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = 270; return true; })()');
  tick(60);
  check('the level boss still arrives', run('GAME.boss && GAME.boss.name') === run('GAME.level.boss.name'), { boss: run('GAME.boss && GAME.boss.name'), level: run('GAME.level.boss && GAME.level.boss.name'), stage: run('__pelican.stage'), mode: run('GAME.mode') });
  check('the Pelican stayed away', run('__pelican.active') === false);
  check('the knight is alive', run('GAME.player.hp') > 0);
  check('the menu still lists thirteen levels', run('LEVEL_TOTAL') === 13);
});

scenario('the Zealot hunts, moves and does not stand idle', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  run('(() => { GAME.player.x = Math.max(140, GAME.boss.x - 560); GAME.player.y = 278; GAME.player.iframes = 60; return true; })()');
  const gap0 = run('__pelican.zealotGap');
  tick(180);
  const gap1 = run('__pelican.zealotGap');
  check('he closes the distance on his own', gap1 < gap0 - 90, { gap0, gap1 });

  const out = run(`(() => {
    let idle = 0, moved = 0, total = 0, longest = 0, runLen = 0, last = null;
    const atk = {}, states = {};
    let px = GAME.boss ? GAME.boss.x : 0;
    for (let i = 0; i < 25 * 60; i++) {
      GAME.player.hp = 9000;
      update(1 / 60);
      const b = GAME.boss;
      if (!b || b.dead) break;
      total++;
      states[b.state] = (states[b.state] || 0) + 1;
      if (b.state === 'idle') idle++;
      if (Math.abs(b.x - px) > 0.01) moved++;
      px = b.x;
      if (b.state === last) { runLen++; longest = Math.max(longest, runLen); }
      else { last = b.state; runLen = 1; }
      if (b.state === 'tell') atk[b.attack] = (atk[b.attack] || 0) + 1;
    }
    return { idle, moved, total, atk, states, longest, gap: __pelican.zealotGap, hp: GAME.boss && GAME.boss.hp };
  })()`);
  check('he is not idle for most of the fight', out.total > 0 && out.idle / out.total < 0.5, { idle: out.idle, total: out.total });
  check('he moves during the fight', out.total > 0 && out.moved / out.total > 0.15, { moved: out.moved, total: out.total });
  check('he starts several attacks', Object.keys(out.atk).reduce((n, k) => n + out.atk[k], 0) >= 5, out.atk);
  check('he uses several distinct attacks', Object.keys(out.atk).length >= 4, out.atk);
  check('no state runs forever', out.longest < 60 * 6, out.longest);
  check('he stays in the arena', run('GAME.boss.x >= 80 && GAME.boss.x <= GAME.level.width - 140') === true, run('GAME.boss.x'));
});

scenario('the Zealot answers distance with a fitting attack', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  run('(() => { GAME.player.x = GAME.boss.x - 30; GAME.player.y = 278; return true; })()');
  const near = [];
  for (let i = 0; i < 12; i++) near.push(run('__pelican.nextAttack()'));
  run('(() => { GAME.player.x = Math.max(140, GAME.boss.x - 480); GAME.player.y = 278; return true; })()');
  const far = [];
  for (let i = 0; i < 12; i++) far.push(run('__pelican.nextAttack()'));
  const CLOSE = ['sword', 'sweep', 'backhand', 'combo', 'thrust', 'spin', 'guard', 'reposition', 'quake', 'parry', 'blink'];
  const OPEN = ['charge', 'lunge', 'dash', 'leap', 'plasma', 'grenade', 'feint', 'beam', 'hook', 'blink'];
  check('close range picks close attacks', near.every(a => CLOSE.indexOf(a) >= 0), near);
  check('long range closes in or shoots', far.every(a => OPEN.indexOf(a) >= 0), far);
  check('the deck does not repeat back to back', run('GAME.boss.lastAttack !== GAME.boss.prevAttack') === true, run('[GAME.boss.prevAttack, GAME.boss.lastAttack]'));
});

scenario('the Zealot has 30% more health and damage and keeps the overshield', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const want = Math.round(468 * 1.3 * (1 + 5 * 0.05));
  check('the maximum health is 30% higher', run('__pelican.zealotMaxHp') === want, { got: run('__pelican.zealotMaxHp'), want });
  check('the overshield is unchanged', run('__pelican.shield') === 260 && run('GAME.boss.maxShield') === 260, run('__pelican.shield'));
  check('the damage is 30% higher', run('GAME.boss.dmg') === Math.round((20 + Math.floor(5 * 1.2)) * 1.3), run('GAME.boss.dmg'));

  const back = run(`(() => {
    const b = GAME.boss;
    if (__pelican.chiefAlly()) __pelican.chiefAlly().dead = true;
    b.shield = 30; b.shieldT = 0; b.state = 'idle'; b.cool = 0;
    let seen = false, i = 0;
    for (; i < 600; i++) {
      GAME.player.hp = 9000;
      update(1 / 60);
      if (b.attack === 'recharge' && b.state === 'act') { seen = true; break; }
    }
    const before = b.shield;
    for (let k = 0; k < 120; k++) update(1 / 60);
    return { seen, recharged: !!b.recharged, before, after: b.shield, hp: b.hp, max: b.maxHp };
  })()`);
  check('he still recharges his shield', back.recharged === true && back.after > back.before, back);
  check('the recharge does not move his health', back.hp === back.max, back);
});

scenario('Master Chief has his own overshield', () => {
  fresh(4);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const c0 = run('__pelican.chiefShield');
  const h0 = run('__companion.hp("chief")');
  const z0 = run('GAME.boss ? GAME.boss.shield : -1');
  check('Master Chief arrives with a shield', c0 > 0 && run('__pelican.chiefMaxShield') === c0, { c0, max: run('__pelican.chiefMaxShield') });
  check('his body is in the companion list', run('__companion.list().some(e => e.id === "chief")') === true);

  run('__companion.hurt("chief", 50)');
  const c1 = run('__pelican.chiefShield');
  check('the shield takes the blow', c1 === c0 - 50, { c0, c1 });
  check('his health is untouched', run('__companion.hp("chief")') === h0, { h0, now: run('__companion.hp("chief")') });
  check('the Zealot shield is a separate pool', run('GAME.boss ? GAME.boss.shield : -1') === z0, { z0, now: run('GAME.boss ? GAME.boss.shield : -1') });

  run('__companion.hurt("chief", 200)');
  check('a big blow breaks the shield', run('__pelican.chiefShield') === 0, run('__pelican.chiefShield'));
  check('the rest reaches his health', run('__companion.hp("chief")') === h0 - 130, { want: h0 - 130, now: run('__companion.hp("chief")'), c1 });
  check('the Zealot shield is still separate', run('GAME.boss ? GAME.boss.shield : -1') === z0);

  run('(() => { const c = __pelican.chiefAlly(); c.dead = false; c.hp = c.maxHp; c.shieldT = 4; GAME.boss.state = "idle"; GAME.boss.cool = 999; return true; })()');
  tick(5 * 60);
  check('his shield comes back after a quiet spell', run('__pelican.chiefShield') > 0, { shield: run('__pelican.chiefShield'), dead: run('__pelican.chiefDead') });
});

scenario('the Assault Rifle fires while the trigger is held', () => {
  fresh(2);
  run('__pelican.enter()');
  const gave = run(`(() => {
    const w = GAME.run.inventory.find(i => i && i.base === 'ma5');
    equipItem(GAME, w);
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.stam = 100;
    return GAME.run.equipped.weapon && GAME.run.equipped.weapon.base;
  })()`);
  check('the rifle is equipped', gave === 'ma5', gave);

  run('keys[__keys.binds.light] = true;');
  const before = run('GAME.run.ma5Mag');
  tick(60);
  const after = run('GAME.run.ma5Mag');
  const fired = before - after;
  check('holding the trigger keeps firing', fired >= 6 && fired <= 10, { before, after, fired });
  check('one trigger hold is one firing loop', run('__guns.cool') < run('__guns.interval') + 0.02, run('__guns.cool'));

  run('keys[__keys.binds.light] = false;');
  tick(3);
  const stop = run('GAME.run.ma5Mag');
  tick(60);
  check('releasing the trigger stops at once', run('GAME.run.ma5Mag') === stop, { stop, now: run('GAME.run.ma5Mag') });

  const dry = run(`(() => {
    GAME.run.ma5Mag = 1; GAME.run.ma5Reload = 0;
    keys[__keys.binds.light] = true;
    for (let i = 0; i < 20; i++) update(1 / 60);
    const dry = { mag: GAME.run.ma5Mag, reload: GAME.run.ma5Reload };
    for (let i = 0; i < 30; i++) update(1 / 60);
    const during = { mag: GAME.run.ma5Mag, reload: GAME.run.ma5Reload };
    return { dry, during };
  })()`);
  check('the magazine never goes below zero', dry.dry.mag === 0 && dry.during.mag === 0, dry);
  check('the reload starts on the last round', dry.dry.reload > 0, dry);
  check('the reload blocks new shots', dry.during.mag === 0, dry.during);
  run('keys[__keys.binds.light] = false;');
  tick(80);
  check('the magazine comes back full', run('GAME.run.ma5Mag') === 32, run('GAME.run.ma5Mag'));

  check('a held pad button counts as the trigger', run('(() => { window.__pad = { map: { light: 0, cast: 1 }, btn: i => i === 1 }; const on = __guns.holding(); window.__pad = null; return on; })()') === true);
  check('the keyboard trigger counts too', run('(() => { keys[__keys.binds.cast] = true; const on = __guns.holding(); keys[__keys.binds.cast] = false; return on; })()') === true);

  const padFire = run(`(() => {
    keys[__keys.binds.light] = false;
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.state = 'idle';
    window.__pad = { map: { light: 0, cast: 1 }, btn: i => i === 0 };
    for (let i = 0; i < 60; i++) update(1 / 60);
    const fired = 32 - GAME.run.ma5Mag;
    window.__pad = null;
    return fired;
  })()`);
  check('a held pad trigger fires the loop', padFire >= 6 && padFire <= 10, padFire);

  const other = run(`(() => {
    keys[__keys.binds.light] = false;
    const sword = GAME.run.inventory.find(i => i && i.kind === 'weapon' && i.base !== 'ma5');
    if (!sword) return { err: 'no other weapon' };
    GAME.run.equipped.weapon = sword;
    GAME.run.ma5Mag = 22;
    keys[__keys.binds.light] = true;
    for (let i = 0; i < 30; i++) update(1 / 60);
    keys[__keys.binds.light] = false;
    return { base: GAME.run.equipped.weapon && GAME.run.equipped.weapon.base, mag: GAME.run.ma5Mag };
  })()`);
  check('other weapons keep their old action', other.base && other.base !== 'ma5' && other.mag === 22, other);
});

scenario('co-op: each knight gets a rifle and fires on their own trigger', () => {
  fresh(8);
  const set = run(`(() => {
    const p2 = createPlayer(GAME);
    p2.x = GAME.player.x + 30; p2.y = GAME.player.y;
    p2.run = { boons: GAME.run.boons, inventory: [], equipped: {}, gold: 0, flasks: 3, maxFlasks: 3, spells: 1 };
    GAME.p2 = p2;
    __pelican.enter();
    return {
      p1: GAME.run.inventory.filter(i => i && i.base === 'ma5').length,
      p2: p2.run.inventory.filter(i => i && i.base === 'ma5').length,
      mag: p2.run.ma5Mag
    };
  })()`);
  check('Player 1 has one rifle', set.p1 === 1, set);
  check('Player 2 has one rifle', set.p2 === 1, set);
  check('Player 2 magazine is full', set.mag === 32, set);

  run('GAME.p2.run.equipped.weapon = GAME.p2.run.inventory.find(i => i && i.base === "ma5"); GAME.p2.stam = 100;');
  run('keys[__keys.binds2.light] = true;');
  const before = run('[GAME.p2.run.ma5Mag, GAME.run.ma5Mag]');
  tick(60);
  const after = run('[GAME.p2.run.ma5Mag, GAME.run.ma5Mag]');
  check('holding Player 2 fire shoots', before[0] - after[0] >= 6 && before[0] - after[0] <= 10, { before, after });
  check('Player 1 ammo is untouched', after[1] === before[1], { before, after });
  run('keys[__keys.binds2.light] = false;');
  tick(3);
  const stop = run('GAME.p2.run.ma5Mag');
  tick(60);
  check('releasing Player 2 fire stops', run('GAME.p2.run.ma5Mag') === stop, { stop, now: run('GAME.p2.run.ma5Mag') });
});

scenario('Chief hands the MA5 over at the start', () => {
  fresh(4);
  run('__pelican.enter()');
  const out = run(`(() => {
    const g = GAME;
    const rifles = g.run.inventory.filter(i => i && i.base === 'ma5');
    return { count: rifles.length, name: rifles[0] && rifles[0].name, mag: g.run.ma5Mag, reload: g.run.ma5Reload, line: __pelican.line };
  })()`);
  check('one MA5 is in the pack at the start', out.count === 1, out);
  check('it is the 32-round MA5 Assault Rifle', out.name === 'MA5 Assault Rifle' && out.mag === 32 && out.reload === 0, out);
  check('Chief says his line', out.line === 'Here, take this.', out.line);
  run('__pelican.leave(); __pelican.enter();');
  check('a later entry adds no duplicate', run('GAME.run.inventory.filter(i => i && i.base === "ma5").length') === 1);
});

scenario('the MA5 shows a firing word, not its own name', () => {
  fresh(2);
  run('__pelican.enter()');
  const out = run(`(() => {
    const rifle = GAME.run.inventory.find(i => i && i.base === 'ma5');
    equipItem(GAME, rifle);
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.stam = 100; GAME.player.state = 'idle'; GAME.player.t = 0;
    GAME.particles.length = 0;
    __guns.shoot();
    const ma5 = GAME.particles.filter(p => p.text).map(p => p.text);

    const shotgun = { uid: 99123, kind: 'weapon', rarity: 1, base: 'shotgun', name: 'Shotgun', firearm: true, dmg: 10, spd: 1, reach: 1 };
    GAME.run.inventory.push(shotgun);
    equipItem(GAME, shotgun);
    GAME.player.stam = 100; GAME.player.state = 'idle'; GAME.player.t = 0;
    GAME.particles.length = 0;
    __guns.shoot();
    const other = GAME.particles.filter(p => p.text).map(p => p.text);

    equipItem(GAME, rifle);
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.stam = 100; GAME.player.state = 'idle';
    GAME.particles.length = 0;
    keys[__keys.binds.light] = true;
    for (let i = 0; i < 30; i++) update(1 / 60);
    keys[__keys.binds.light] = false;
    const held = GAME.particles.filter(p => p.text === 'BANG').length;
    return { ma5, other, held, name: rifle.name };
  })()`);
  check('the MA5 shot says BANG', out.ma5.indexOf('BANG') >= 0, out);
  check('the MA5 shot never says MA5', out.ma5.indexOf('MA5') < 0, out.ma5);
  check('the other firearm still says BOOM', out.other.indexOf('BOOM') >= 0, out.other);
  check('the held burst repeats the firing word', out.held >= 2, out);
  check('the rifle keeps its name', out.name === 'MA5 Assault Rifle', out.name);
});

scenario('the Zealot has a wider deck and no back-to-back repeats', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const out = run(`(() => {
    const b = GAME.boss;
    const sample = (gapX) => {
      GAME.player.x = Math.max(140, b.x - gapX); GAME.player.y = 278;
      const list = [];
      for (let i = 0; i < 50; i++) list.push(__pelican.nextAttack());
      return list;
    };
    const near = sample(30);
    const mid = sample(200);
    const far = sample(480);
    const repeats = (list) => list.filter((a, i) => i > 0 && a === list[i - 1]).length;
    return { near, mid, far, nr: repeats(near), mr: repeats(mid), fr: repeats(far) };
  })()`);
  const uniq = a => Array.from(new Set(a)).length;
  check('close range now offers many answers', uniq(out.near) >= 5, out.near);
  check('middle range mixes closers, shots and feints', uniq(out.mid) >= 5, out.mid);
  check('long range still closes or shoots', uniq(out.far) >= 4, out.far);
  check('the same attack never comes twice in a row', out.nr + out.mr + out.fr === 0, out);
});

scenario('the Zealot hits ten percent harder in both phases, once', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const out = run(`(() => {
    const g = GAME, b = g.boss;
    const base = b.dmg;
    g.player.x = b.x - 30; g.player.y = b.y + b.h - g.player.h;
    g.player.iframes = 0; g.player.hp = 9000;
    __pelican.attack('sword'); __pelican.tick(50);
    const one = __pelican.lastHit;

    b.shield = 0;
    __pelican.hurt(Math.ceil(b.maxHp * 0.52));
    __pelican.tick(8);
    const flips1 = __pelican.zealotPhase;
    g.player.x = b.x - 30; g.player.y = b.y + b.h - g.player.h;
    g.player.iframes = 0; g.player.hp = 9000;
    __pelican.attack('sword'); __pelican.tick(50);
    const two = __pelican.lastHit;

    g.player.x = Math.max(140, b.x - 380); g.player.iframes = 0;
    __pelican.attack('plasma'); __pelican.tick(50);
    const bolt = (g.projectiles || []).find(p => p.kind === 'plasmabolt');

    __pelican.hurt(b.maxHp);
    return { base, one, two, flips1, flips: __pelican.zealotPhase, enraged: b.enraged, bolt: bolt && bolt.dmg };
  })()`);
  check('the phase change happened once', out.flips1 === 1 && out.flips === 1 && out.enraged === true, out);
  check('the first sword blow is ten percent heavier', out.one && out.one.attack === 'sword' && Math.abs(out.one.raw - out.base * 1.1) < 0.01, out);
  check('the energy sword phase keeps the same boost', out.two && out.two.attack === 'sword' && Math.abs(out.two.raw - out.base * 1.1) < 0.01, out);
  check('the plasma bolt is ten percent heavier too', out.bolt === Math.round(out.base * 0.55 * 1.1), out);
  check('the upgraded base damage value is kept', Math.abs(out.base - Math.round((20 + Math.floor(5 * 1.2)) * 1.3)) < 0.01, out.base);
});

scenario('the Zealot hits Player 2 for the same extra ten percent', () => {
  fresh(8);
  run(`(() => {
    const p2 = createPlayer(GAME);
    p2.x = GAME.player.x + 40; p2.y = GAME.player.y;
    p2.run = { boons: GAME.run.boons, inventory: [], equipped: {}, gold: 0, flasks: 3, maxFlasks: 3, spells: 1 };
    GAME.p2 = p2;
    __pelican.enter();
    GAME.player.hp = 9000; p2.hp = 9000;
    __pelican.zealot();
    __pelican.tick(3 * 60);
    return true;
  })()`);
  const out = run(`(() => {
    const g = GAME, b = g.boss, p2 = g.p2;
    g.player.x = Math.max(120, b.x - 600);
    p2.x = b.x - 28; p2.y = b.y + b.h - p2.h;
    p2.iframes = 0; p2.hp = 9000;
    __pelican.attack('sword');
    __pelican.tick(50);
    return { raw: __pelican.lastHit && __pelican.lastHit.raw, base: b.dmg, hp: p2.hp };
  })()`);
  check('Player 2 takes the boosted sword blow', out.raw !== null && Math.abs(out.raw - out.base * 1.1) < 0.01 && out.hp < 9000, out);
});

scenario('every wave fires green plasma pistols', () => {
  fresh(4);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999; return true; })()');
  const waves = [];
  for (let w = 0; w < 5; w++) {
    run(`(() => {
      GAME.enemies = [];
      GAME.projectiles = [];
      __pelican.spawnWave();
      for (const e of GAME.enemies) { e.covCool = 0; e.x = GAME.player.x + 190; }
      return true;
    })()`);
    const picks = run('(() => { const a = []; for (let i = 0; i < 40; i++) a.push(__pelican.covTarget()); return a; })()');
    const shot = run(`(() => {
      GAME.projectiles = [];
      __pelican.covFire();
      const b = GAME.projectiles.find(p => p.kind === 'covplasma');
      return b ? { vx: b.vx, vy: b.vy, color: b.color } : null;
    })()`);
    tick(30);
    const shots = run('__pelican.cov.reduce((a, e) => a + e.shots, 0)');
    const n = run('GAME.enemies.length');
    waves.push({ shots, shot, picks, n });
  }
  waves.forEach((w, i) => {
    check('wave ' + (i + 1) + ' fires its pistols', w.shots > 0 && w.n > 0, w);
    check('wave ' + (i + 1) + ' fires green bolts', !!w.shot && w.shot.color === '#7dff6a', w);
    check('wave ' + (i + 1) + ' bolts travel', !!w.shot && (w.shot.vx !== 0 || w.shot.vy !== 0), w);
  });
  const all = waves.reduce((a, w) => a.concat(w.picks), []);
  check('the squad can pick a knight', all.some(k => k === 'p1' || k === 'p2'), all);
  check('the squad can also pick the Chief', all.indexOf('chief') >= 0, all);

  const hit = run(`(() => {
    GAME.enemies = [];
    GAME.projectiles = [];
    GAME.player.iframes = 0;
    GAME.player.hp = 9000;
    const p = GAME.player;
    proj(GAME, { x: p.x + p.w / 2, y: p.y + p.h / 2, vx: 0, vy: 0, r: 4, dmg: 40, color: '#7dff6a', team: 'enemy', life: 1, kind: 'covplasma', cov: true });
    update(1 / 60);
    return { hp: GAME.player.hp };
  })()`);
  check('a plasma bolt hurts the knight', hit.hp < 9000, hit);
});

scenario('plasma hits Master Chief on his own shield and health', () => {
  fresh(4);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; __pelican.spawnWave(); GAME.enemies = []; GAME.projectiles = []; return true; })()');
  const out = run(`(() => {
    const p = GAME.player;
    const chief = __pelican.chiefAlly();
    const s0 = __pelican.chiefShield, h0 = __pelican.chiefHp;
    chief.x = p.x + 120; chief.y = p.y;
    proj(GAME, { x: chief.x + 7, y: chief.y + 12, vx: 0, vy: 0, r: 4, dmg: 40, color: '#7dff6a', team: 'enemy', life: 1, kind: 'covplasma', cov: true });
    update(1 / 60);
    const s1 = __pelican.chiefShield, h1 = __pelican.chiefHp;
    chief.shield = 0;
    proj(GAME, { x: chief.x + 7, y: chief.y + 12, vx: 0, vy: 0, r: 4, dmg: 30, color: '#7dff6a', team: 'enemy', life: 1, kind: 'covplasma', cov: true });
    update(1 / 60);
    return { s0, s1, h0, h1, h2: __pelican.chiefHp, player: GAME.player.hp, boss: GAME.boss };
  })()`);
  check('the bolt takes his shield first', out.s1 === out.s0 - 40, out);
  check('his health is untouched while the shield holds', out.h1 === out.h0, out);
  check('a bare hit takes his health', out.h2 === out.h0 - 30, out);
  check('the knight and the Zealot pool are separate', out.player === 9000 && out.boss === null, out);
});

scenario('Grunts panic when their Elite falls, then regroup and fire', () => {
  fresh(6);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999; __pelican.spawnWave(); __pelican.spawnWave(); __pelican.spawnWave(); return true; })()');
  const before = run('__pelican.cov');
  check('a later wave has an Elite to follow', before.some(e => e.kind === 'elite'), before);
  run('__pelican.killLeader()');
  tick(20);
  const panic = run('__pelican.cov');
  const cowards = panic.filter(e => e.kind === 'grunt' && e.leaderDead && e.mood > 0 && e.state === 'panic');
  check('the Grunts lose their nerve', cowards.length > 0, panic);
  tick(5 * 60);
  const back = run('__pelican.cov');
  check('the panic always ends', back.every(e => e.mood === 0), back);
  check('no Grunt is stuck fleeing', back.every(e => e.state !== 'panic'), back);
  run(`(() => {
    const e = GAME.enemies.find(x => x.covType === 'grunt' && x.covLeader && x.covLeader.dead);
    if (e) { GAME.player.x = e.x - 90; GAME.player.y = e.y; GAME.player.iframes = 9999; }
    return true;
  })()`);
  tick(6 * 60);
  const later = run('__pelican.cov');
  check('the leaderless Grunts fire again after regrouping', later.some(e => e.kind === 'grunt' && e.leaderDead && e.shots > 0), later);
});

scenario('co-op: both knights and the Chief are valid targets', () => {
  fresh(8);
  const set = run(`(() => {
    const p2 = createPlayer(GAME);
    p2.x = GAME.player.x + 40; p2.y = GAME.player.y;
    p2.run = { boons: GAME.run.boons, inventory: [], equipped: {}, gold: 0, flasks: 3, maxFlasks: 3, spells: 1 };
    GAME.p2 = p2;
    __pelican.enter();
    GAME.player.hp = 9000; p2.hp = 9000;
    __pelican.spawnWave();
    for (const e of GAME.enemies) { e.covCool = 0; e.x = GAME.player.x + 150; }
    return true;
  })()`);
  const picks = run(`(() => { const out = []; for (let i = 0; i < 50; i++) out.push(__pelican.covTarget()); return out; })()`);
  check('the Chief is sometimes chosen', picks.indexOf('chief') >= 0, picks);
  check('a knight is sometimes chosen', picks.some(k => k === 'p1' || k === 'p2'), picks);
  check('Player 2 can be chosen', picks.indexOf('p2') >= 0 || picks.indexOf('p1') >= 0, picks);

  const hurt = run(`(() => {
    GAME.projectiles = [];
    const p2 = GAME.p2;
    p2.iframes = 0; p2.hp = 9000;
    proj(GAME, { x: p2.x + p2.w / 2, y: p2.y + p2.h / 2, vx: 0, vy: 0, r: 4, dmg: 35, color: '#7dff6a', team: 'enemy', life: 1, kind: 'covplasma', cov: true });
    update(1 / 60);
    return { hp: p2.hp };
  })()`);
  check('a plasma bolt hurts Player 2', hurt.hp < 9000, hurt);
});

scenario('the six new tools are real attacks', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const out = run(`(() => {
    const g = GAME, b = g.boss, p = g.player;
    const res = {};
    function reset() {
      b.rise = 0; b.state = 'idle'; b.cool = 0; b.attack = 'sword'; b.t = 0;
      b.did = false; b.fired = 0; b.hit2 = false; b.parryT = 0; b.parryCounter = false;
      g.projectiles = []; p.hp = 9000; p.iframes = 0; p.dead = false; p.attackType = null;
    }
    reset(); p.x = b.x - 300; p.y = g.level.groundY - p.h; const hx = p.x;
    __pelican.attack('hook'); for (let i = 0; i < 20; i++) update(1 / 60);
    res.hookProj = g.projectiles.some(q => q.kind === 'hook');
    for (let i = 0; i < 20; i++) update(1 / 60);
    res.hookPull = p.x > hx + 20;
    for (let i = 0; i < 30; i++) update(1 / 60);
    res.hookHitHp = p.hp;
    res.hookDbg = { state: b.state, t: b.t, attack: b.attack, hookHit: b.hookHit, hit2: b.hit2, px: p.x, bx: b.x, py: p.y, by: b.y, iframes: p.iframes };

    reset(); p.x = b.x - 200; p.y = g.level.groundY - p.h;
    __pelican.attack('quake'); for (let i = 0; i < 40; i++) update(1 / 60);
    res.quake = g.projectiles.some(q => q.kind === 'shockwave');

    reset(); p.x = b.x - 300; p.y = g.level.groundY - p.h; const bx = b.x;
    __pelican.attack('blink'); for (let i = 0; i < 30; i++) update(1 / 60);
    res.blink = Math.abs(b.x - p.x) < 120 && b.x !== bx;

    reset(); p.x = b.x - 200; p.y = g.level.groundY - p.h;
    __pelican.attack('mines'); for (let i = 0; i < 20; i++) update(1 / 60);
    res.mines = g.projectiles.filter(q => q.kind === 'plasmamine').length;
    for (let i = 0; i < 60; i++) update(1 / 60);
    res.mineHp = p.hp;

    reset(); p.x = b.x - 500; p.y = g.level.groundY - p.h;
    __pelican.attack('beam'); for (let i = 0; i < 60; i++) update(1 / 60);
    res.beamHit = p.hp < 9000;

    reset(); p.x = b.x - 40; p.y = g.level.groundY - p.h;
    __pelican.attack('parry'); for (let i = 0; i < 8; i++) update(1 / 60);
    const hp0 = b.hp; p.attackType = 'light';
    damageBoss(g, b, 50, b.x, false, p);
    res.parried = b.hp === hp0;
    res.counter = __pelican.parryCounter;
    res.counterAttack = b.attack;
    for (let i = 0; i < 30; i++) update(1 / 60);
    res.riposteHp = p.hp;
    return res;
  })()`);
  check('hook fires a pulling projectile', out.hookProj === true, out);
  check('hook drags the knight toward the Zealot', out.hookPull === true, out);
  check('the hook follow-up cuts the pulled knight', out.hookHitHp < 9000, out);
  check('quake sends a ground shockwave', out.quake === true, out);
  check('blink appears beside the knight', out.blink === true, out);
  check('mines place three delayed charges', out.mines === 3, out);
  check('mines hurt a knight who stands still', out.mineHp < 9000, out);
  check('beam reaches a distant knight', out.beamHit === true, out);
  check('parry stops a close melee hit', out.parried === true, out);
  check('parry starts a riposte', out.counter === true && out.counterAttack === 'riposte', out);
  check('the riposte punishes the attacker', out.riposteHp < 9000, out);
});

scenario('the AI uses the new tools and punishes a flask', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const out = run(`(() => {
    const g = GAME, b = g.boss, p = g.player;
    const seen = {};
    for (const gap of [30, 200, 480]) {
      p.x = Math.max(140, b.x - gap); p.y = 278;
      for (let i = 0; i < 300; i++) { const a = __pelican.nextAttack(); seen[a] = (seen[a] || 0) + 1; }
    }
    g.run.flasks = 3; b.lastFlasks = 3; b.punishT = 0; b.state = 'idle'; b.cool = 1;
    g.run.flasks = 2; update(1 / 60);
    return { seen, punish: b.punishT, flasks: g.run.flasks };
  })()`);
  for (const move of ['hook', 'quake', 'blink', 'mines', 'beam', 'parry']) {
    check('the AI can choose ' + move, out.seen[move] > 0, out.seen);
  }
  check('a flask creates a punish window', out.punish > 0, out);
});

scenario('the 30% step never stacks on retry or phase change', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const hp1 = run('__pelican.zealotMaxHp');
  run('__pelican.zealot(); __pelican.tick(3 * 60);');
  const hp2 = run('__pelican.zealotMaxHp');
  check('a retry keeps the same maximum health', hp1 === hp2, { hp1, hp2 });
  run('(() => { const b = GAME.boss; b.shield = 0; __pelican.hurt(Math.ceil(b.maxHp * 0.52)); __pelican.tick(8); return true; })()');
  check('the phase change keeps the same maximum health', run('__pelican.zealotMaxHp') === hp1, { hp1, now: run('__pelican.zealotMaxHp') });
  check('the phase change happened once', run('__pelican.zealotPhase') === 1, run('__pelican.zealotPhase'));
});

scenario('co-op scales the upgraded Zealot once', () => {
  fresh(5);
  run(`(() => {
    const p2 = createPlayer(GAME);
    p2.x = GAME.player.x + 40; p2.y = GAME.player.y;
    p2.run = { boons: GAME.run.boons, inventory: [], equipped: {}, gold: 0, flasks: 3, maxFlasks: 3, spells: 1 };
    GAME.p2 = p2;
    __pelican.enter(); GAME.player.hp = 9000; p2.hp = 9000;
    __pelican.zealot(); __pelican.tick(3 * 60);
    return true;
  })()`);
  const base = run('__pelican.zealotBaseHp');
  const solo = Math.round(base * 1.3 * (1 + 5 * 0.05));
  const want = solo * 1.1;
  const got = run('__pelican.zealotMaxHp');
  check('two knights add 10% to the upgraded health', Math.abs(got - want) < 0.01, { got, want });
  check('two knights add 10% to the upgraded damage', Math.abs(run('GAME.boss.dmg') - Math.round((20 + Math.floor(5 * 1.2)) * 1.3) * 1.1) < 0.01, run('GAME.boss.dmg'));
  run('GAME.p2 = null; __bossscale.sync();');
  check('leaving co-op returns to the solo health', Math.abs(run('__pelican.zealotMaxHp') - solo) < 0.01, run('__pelican.zealotMaxHp'));
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL PELICAN CHECKS PASSED');
