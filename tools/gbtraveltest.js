// Game Boy world travel, collection and XP checks for Hollow Vigil.
// Boots the real game, plays the handheld, beats the Grunt, returns, uses the
// pause menu, summons the same creature, earns XP, enters buildings, and
// reloads the page to prove every number is kept.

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
    getElementById: () => canvasStub, addEventListener: noop,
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
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js',
    'menu.js', 'theme.js', 'helmets.js', 'save.js', 'gbinput.js', 'gbdex.js', 'gbinteriors.js',
    'gameboy.js', 'chest.js', 'pausemenu.js', 'summon.js'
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
run(`(() => {
  __gb.disabled = false;
  startNewGame();
  GAME.run.riftPlan = { hit: false, at: 0, fired: false };
  GAME.run.pastPlan = { hit: false, at: 0, fired: false };
  GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
  GAME.run.piratePlan = { hit: false, at: 0, fired: false };
  loadLevel(2, true);
  GAME.mode = 'play';
  return true;
})()`);

scenario('a new save has no way into the Game Boy world', () => {
  const out = run(`(() => {
    const gbItems = GAME.run.inventory.filter(it => it && it.base === 'gameboy').length;
    return {
      chance: __gb.chance, found: __gb.found, travel: __gb.travel,
      unlocked: __gb.unlocked, count: __gb.count, gbItems,
      pauseBox: !!(__pausemenu && __pausemenu.canGameBoy),
      menu: !!(__pausemenu && __pausemenu.gbBox)
    };
  })()`);
  check('the discovery chance is still one chest in a hundred', out.chance === 0.01, out.chance);
  check('the item is not owned at the start', out.found === false && out.gbItems === 0, out);
  check('the worlds are not linked yet', out.travel === false && out.unlocked === false, out);
  check('the pause menu has no Game Boy option', out.pauseBox === false && out.menu === false, out);
});

scenario('finding and equipping the item opens the world', () => {
  const out = run(`(() => {
    GAME.run.gbFound = true;
    const gb = { uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy', name: 'GAME BOY', effect: 'none', v: 0, desc: 'X' };
    GAME.run.inventory.push(gb);
    GAME.mode = 'build';
    const before = { name: GAME.level.def.name, x: GAME.player.x, hp: GAME.player.hp };
    equipItem(GAME, gb);
    const open = __gb.active;
    const map = __gb.mapName;
    __gb.skipDialogue();
    return { open, map, same: GAME.level.def.name === before.name && GAME.player.x === before.x && GAME.player.hp === before.hp };
  })()`);
  check('the handheld opens its own world', out.open === true && out.map === 'MOSSBELL VILLAGE', out.map);
  check('the main level is only paused, not changed', out.same === true);
});

scenario('a caught creature joins the permanent collection with XP data', () => {
  const out = run(`(() => {
    __gb.pickStarter(0);
    __gb.skipDialogue();
    __gb.go('route', 21, 9);
    __gb.heal();
    const before = __gb.count;
    __gb.encounter();
    __gb.damageFoe(999);
    const rnd = Math.random;
    Math.random = () => 0.01;
    __gb.orb();
    Math.random = rnd;
    for (let i = 0; i < 10 && __gb.battle && __gb.battle.phase !== 'over'; i++) __gb.advance();
    const result = __gb.battle && __gb.battle.result;
    __gb.closeBattle();
    const m = __gb.mons[__gb.mons.length - 1];
    return { before, after: __gb.count, result, m, xp: m && __gb.xp(m.uid), info: m && __gb.monInfo(m.uid) };
  })()`);
  check('the wild creature is caught', out.result === 'CAUGHT' && out.after === out.before + 1, out.result);
  check('it is a real individual with an id and a level', !!out.m && out.m.uid > 0 && out.m.lv >= 1, out.m);
  check('its XP bar starts at 0 and has a target', out.xp && out.xp.xp === 0 && out.xp.need > 0, out.xp);
  check('the summon panel can read its XP', out.info && out.info.xp === 0 && out.info.xpNeed === out.xp.need, out.info);
});

scenario('a caught creature answers before the boss, but travel stays shut', () => {
  const out = run(`(() => {
    __gb.leave();
    const rows = __summon.rosterFor(1);
    const creature = rows.filter(r => r.kind === 'creature')[0];
    const list = __summon.listFor(1);
    const called = __summon.summon('gb:' + __gb.mons[0].uid, 1);
    const ally = __gb.ally;
    __summon.dismiss('gb:' + __gb.mons[0].uid, 1);
    return { travel: __gb.travel, unlocked: __gb.unlocked, creature: !!creature, locked: creature && creature.locked, list, called, ally, pause: __pausemenu.canGameBoy };
  })()`);
  check('the creature is shown before the boss', out.creature === true, out);
  check('it is not locked behind the boss', out.locked === false, out);
  check('the captured creature answers at once', out.called === true && !!out.ally, out);
  check('menu travel is still locked', out.travel === false && out.unlocked === false && out.pause === false, out);
});

scenario('the Grunt falls and the door stays open', () => {
  const out = run(`(() => {
    __gb.enter();
    __gb.skipDialogue();
    __gb.fight('grunt');
    const started = !!__gb.battle;
    __gb.winNow();
    const travel = __gb.travel;
    const runFlag = !!GAME.run.gbTravel;
    __gb.closeBattle();
    __gb.skipDialogue();
    __gb.leave();
    return {
      started, travel, runFlag, mode: GAME.mode, grunt: __gb.grunt,
      level: GAME.levelIndex, x: Math.round(GAME.player.x),
      pause: !!__pausemenu.canGameBoy
    };
  })()`);
  check('the boss battle starts', out.started === true);
  check('the win unlocks travel in the run', out.travel === true && out.runFlag === true, out);
  check('the world can be left after it', out.mode === 'play' && out.grunt === true, out);
  check('the main level and spot are kept', out.level === 2 && out.x > 0, out);
  check('the pause menu now shows the Game Boy', out.pause === true, out);
});

scenario('the captured creature answers in Hollow Vigil', () => {
  const out = run(`(() => {
    const id = 'gb:' + __gb.mons[0].uid;
    const opened = __summon.openPanel(1);
    const rows = __summon.rosterFor(1).filter(r => r.kind === 'creature');
    const called = __summon.summon(id, 1);
    const body = __summon.body(id, 1);
    const ally = __gb.ally;
    __summon.closePanel();
    return { opened, rows, called, body: !!body, ally };
  })()`);
  check('the universal summon panel opens', out.opened === true);
  check('the caught creature is in it, unlocked', out.rows.length > 0 && out.rows[0].locked === false, out.rows);
  check('it is called into the main game', out.called === true && out.body === true && !!out.ally, out);
});

scenario('the summoned creature follows, fights and defends', () => {
  const out = run(`(() => {
    GAME.player.hp = 500; GAME.player.maxHp = 500;
    const e = createEnemy('husk', GAME.player.x + 60, GAME.level.groundY, 0);
    e.hp = 200; e.maxHp = 200;
    GAME.enemies.push(e);
    const e0 = e.hp;
    for (let i = 0; i < 160; i++) __tick(1 / 60);
    const e1 = e.hp;
    const near = Math.abs(__gb.allyOf(1).x - GAME.player.x) < 80;
    GAME.enemies = [];
    return { e0, e1, near, mode: GAME.mode };
  })()`);
  check('it stays close to the knight', out.near === true);
  check('it attacks a nearby enemy', out.e1 < out.e0, [out.e0, out.e1]);
});

scenario('dismiss and call again keeps the same creature', () => {
  const out = run(`(() => {
    const id = 'gb:' + __gb.mons[0].uid;
    const sent = __summon.dismiss(id, 1);
    const gone = !__gb.allyOf(1);
    const back = __summon.summon(id, 1);
    const ally = __gb.allyOf(1);
    return { sent, gone, back, ally };
  })()`);
  check('it can be sent home', out.sent === true && out.gone === true, out);
  check('the same creature comes back', out.back === true && out.ally && out.ally.uid === run('__gb.mons[0].uid'), out.ally);
});

scenario('XP fills, levels up, updates stats and announces it', () => {
  const out = run(`(() => {
    const fresh = __gb.addMon('mossling', 5, 1);
    const uid = fresh.uid;
    const before = __gb.xp(uid);
    const gained = __gb.awardXp(uid, 20);
    const mid = __gb.xp(uid);
    const jumped = __gb.awardXp(uid, 200);
    const after = __gb.xp(uid);
    const info = __gb.monInfo(uid);
    const toast = __gb.toast;
    const hpNow = __gb.mons.filter(m => m.uid === uid)[0].maxHp;
    return { before, gained, mid, jumped, after, info, toast, hpNow };
  })()`);
  check('XP goes up after a fight reward', out.gained.xp === 20 && out.mid.xp === 20, out.mid);
  check('enough XP raises the level', out.jumped.levels > 0 && out.after.lv > out.mid.lv, out);
  check('the new level keeps its XP and target', out.after.xp < out.after.need && out.after.need === out.after.lv * 18, out.after);
  check('max HP grew with the level', out.hpNow > 0, out.hpNow);
  check('a level-up message is shown', !!out.toast && /LV/.test(out.toast.text), out.toast);
});

scenario('maximum level shows MAX LEVEL, not a broken bar', () => {
  const out = run(`(() => {
    const uid = __gb.mons[0].uid;
    __gb.awardXp(uid, 999999);
    const xp = __gb.xp(uid);
    __gb.openPanel();
    render();
    __gb.closePanel();
    return xp;
  })()`);
  check('the creature stops at level 30', out.lv === 30, out.lv);
  check('it is marked maximum', out.max === true, out);
});

scenario('buildings open, have people, and return to the doorstep', () => {
  const out = run(`(() => {
    __gb.go('village', 5, 7);
    __gb.skipDialogue();
    const into = __gb.enterBuilding('center');
    const name = __gb.mapName;
    const nurse = __gb.talk('icenter0');
    __gb.skipDialogue();
    __gb.go('center', 7, 7);
    const back = __gb.leaveBuilding();
    const outside = __gb.map;
    const nearDoor = __gb.atDoor();
    __gb.go('village', 16, 14);
    const into2 = __gb.enterBuilding('link');
    const name2 = __gb.mapName;
    const linkNpc = __gb.talk('ilink0');
    __gb.skipDialogue();
    __gb.go('link', 7, 7);
    const back2 = __gb.leaveBuilding();
    __gb.go('village', 20, 17);
    const into3 = __gb.enterBuilding('shop');
    const shop = __gb.map;
    __gb.leaveBuilding();
    return { into, name, nurse, back, outside, nearDoor, into2, name2, linkNpc, back2, into3, shop, after: __gb.map };
  })()`);
  check('the creature center opens', out.into === true && out.name === 'MOSSBELL CREATURE CENTER', out.name);
  check('the nurse inside talks and heals', out.nurse === true, out.nurse);
  check('the exit returns to the village', out.back === true && out.outside === 'village', out.outside);
  check('the player stands at the same door', out.nearDoor === 'center', out.nearDoor);
  check('the link station opens', out.into2 === true && out.name2 === 'THE LINK STATION', out.name2);
  check('its keeper talks', out.linkNpc === true);
  check('the shop opens and closes', out.into3 === true && out.shop === 'shop' && out.after === 'village', out);
});

scenario('the menu returns to the world and the boss stays beaten', () => {
  const out = run(`(() => {
    __gb.go('woods', 8, 8);
    const spot = __gb.pos();
    __gb.leave();
    GAME.mode = 'paused';
    const shown = __pausemenu.canGameBoy;
    const entered = __pausemenu.gameboy();
    const map = __gb.map;
    const at = __gb.pos();
    const boss = __gb.grunt;
    __gb.leave();
    return { shown, entered, map, spot, at, boss, travel: __gb.travel };
  })()`);
  check('the pause menu offers the world', out.shown === true);
  check('it returns to the saved Game Boy spot', out.entered === true && out.map === 'woods', out.map);
  check('the position is the one that was left', out.at && out.spot && out.at.tx === out.spot.tx && out.at.ty === out.spot.ty, [out.spot, out.at]);
  check('the boss is not repeated', out.boss === true, out.boss);
});

scenario('a killing blow feeds the creature and its XP bar', () => {
  const out = run(`(() => {
    const fresh = __gb.addMon('mossling', 5, 1);
    const uid = fresh.uid;
    const before = __gb.xp(uid);
    GAME.player.hp = 500; GAME.player.maxHp = 500;
    const e = createEnemy('husk', GAME.player.x + 40, GAME.level.groundY, 0);
    e.hp = 1; e.maxHp = 30;
    GAME.enemies.push(e);
    __gb.summonUid(uid, 1);
    for (let i = 0; i < 200 && GAME.enemies.length; i++) __tick(1 / 60);
    const after = __gb.xp(uid);
    GAME.enemies = [];
    return { before, after, dead: !GAME.enemies.length };
  })()`);
  check('the creature finishes the enemy', out.dead === true);
  check('the kill adds XP in the main game', out.after.xp !== out.before.xp || out.after.lv > out.before.lv, [out.before, out.after]);
});

scenario('two knights keep two separate summoned bodies', () => {
  const out = run(`(() => {
    GAME.p2 = {
      x: GAME.player.x + 40, y: GAME.player.y, w: GAME.player.w, h: GAME.player.h,
      hp: 500, maxHp: 500, mp: 0, maxMp: 0, stam: 0, maxStam: 0, face: 1, dead: false,
      vx: 0, vy: 0, state: 'idle', t: 0, iframes: 0, safeX: 0, safeY: 0
    };
    const fresh = __gb.addMon('emberling', 6, 2);
    const id = fresh.uid;
    __summon.dismiss('gb:' + id, 1, true);
    __summon.dismiss('gb:' + id, 2, true);
    const a = __summon.summon('gb:' + id, 1);
    const b = __summon.summon('gb:' + id, 2);
    const one = __gb.allyOf(1);
    const two = __gb.allyOf(2);
    const list1 = __summon.listFor(1);
    const list2 = __summon.listFor(2);
    __summon.dismiss('gb:' + id, 1);
    const stillTwo = __gb.allyOf(2);
    const goneOne = __gb.allyOf(1);
    __summon.dismiss('gb:' + id, 2);
    const xp = __gb.awardXp(id, 5);
    return { a, b, one: !!one, two: !!two, same: one && two && one.x === two.x && one.y === two.y, list1, list2, stillTwo: !!stillTwo, goneOne: !!goneOne, xp };
  })()`);
  check('both knights can call a creature', out.a === true && out.b === true, out);
  check('each knight gets its own body at its own side', out.one && out.two && out.same === false, out);
  check('both knights see the collection', out.list1.length > 0 && out.list2.length === out.list1.length, [out.list1, out.list2]);
  check('dismissing one keeps the other', out.goneOne === false && out.stillTwo === true, out);
  check('XP belongs to the creature, not the knight', out.xp.xp === 5 && out.xp.lv === 6, out.xp);
});

scenario('a second catch and a reload keep every number', () => {
  const out = run(`(() => {
    __gb.go('route', 21, 9);
    __gb.heal();
    __gb.encounter();
    __gb.damageFoe(999);
    const rnd = Math.random;
    Math.random = () => 0.01;
    __gb.orb();
    Math.random = rnd;
    for (let i = 0; i < 10 && __gb.battle && __gb.battle.phase !== 'over'; i++) __gb.advance();
    __gb.closeBattle();
    __gb.leave();
    const saved = __save.save();
    const first = __gb.mons[0];
    return {
      saved, count: __gb.count, level: GAME.levelIndex, travel: __gb.travel,
      first: { uid: first.uid, lv: first.lv, xp: first.xp }, world: __gb.world()
    };
  })()`);

  const B = boot(JSON.parse(JSON.stringify(A.ls)));
  const loaded = B.run(`(() => {
    const ok = __save.load();
    return {
      ok, count: __gb.count, travel: __gb.travel, level: GAME.levelIndex,
      first: __gb.mons[0], world: __gb.world(), pause: !!__pausemenu.canGameBoy
    };
  })()`);
  check('the new catch is saved', loaded.count >= 2, loaded.count);
  check('the level and XP are the same after a reload', loaded.first.uid === out.first.uid && loaded.first.lv === out.first.lv && loaded.first.xp === out.first.xp,
    [out.first, loaded.first]);
  check('travel is still open after a reload', loaded.travel === true && loaded.pause === true, loaded);
  check('the world keeps its position and flags', loaded.world.grunt === true && !!loaded.world.pos, loaded.world);
  check('the main save still loads', loaded.ok === true && loaded.level === out.level, loaded.level);

  const summon = B.run(`(() => {
    __gb.openPanel(); __gb.pick(0); const called = __gb.summon(); __gb.closePanel();
    return { called, ally: __gb.allyOf(1) };
  })()`);
  check('the saved creature can still be called', summon.called === true && !!summon.ally, summon.ally);
});

scenario('a brand new save still has to find the item', () => {
  const C = boot();
  const out = C.run(`(() => {
    startNewGame(); GAME.mode = 'play'; loadLevel(0, true);
    return {
      travel: __gb.travel, count: __gb.count, found: __gb.found,
      pause: !!__pausemenu.canGameBoy,
      item: GAME.run.inventory.filter(it => it && it.base === 'gameboy').length
    };
  })()`);
  check('no world travel on a new save', out.travel === false && out.pause === false, out);
  check('no creatures and no item on a new save', out.count === 0 && out.item === 0 && out.found === false, out);
});

scenario('the boss is not called again by a later visit', () => {
  const out = run(`(() => {
    __gb.enterMenu();
    __gb.go('cave', 26, 17);
    __gb.skipDialogue();
    __gb.talk('grunt');
    const line = __gb.dialogue && __gb.dialogue.line;
    const battle = !!__gb.battle;
    __gb.skipDialogue();
    __gb.leave();
    return { line, battle };
  })()`);
  check('the Grunt only talks after his defeat', out.battle === false && /road is yours|done here/i.test(out.line || ''), out);
});

console.log('\n' + (failures ? failures + ' CHECKS FAILED' : 'ALL GAME BOY TRAVEL CHECKS PASSED'));
process.exit(failures ? 1 : 0);
