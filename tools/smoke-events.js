// The event half of the Hollow Vigil smoke test: the phone layout and the shop,
// the run counter, music, valhalla, quips, helmets, saves, pirates, hell, the
// hoard and the main menu. Loaded by tools/smoke.js, which owns the sandbox.
module.exports = function (ctx) {
  const { fs, path, vm, noop, canvasStub, sandbox, files, run, game, check, scenario } = ctx;

scenario('valhalla', () => {
  run('loadLevel(0, true); __game.mode = "play";');
  const g = game();
  const startLevel = g.levelIndex;
  run('__game.player.x = 300; __game.player.y = __game.level.groundY - 40;');
  check('death chance is 1% and 15% at a boss', run('__valhalla.RATE_DEATH') === 0.01 && run('__valhalla.RATE_BOSS') === 0.15);

  run('(() => { const g = __game; const e = g.enemies[0]; e.x = 320; e.y = g.level.groundY - e.h; e.dmg = 9999; globalThis.__victim = e; damagePlayer(g, 9999, e.x + e.w / 2); })()');
  check('the hit that kills you names the killer', run('!!__valhalla.killer') === true, run('__valhalla.killer && __valhalla.killer.boss'));
  check('player fell', g.player.dead === true);

  run('__valhalla.enter();');
  check('valhalla opens on Thor', run('__valhalla.stage') === 'thor', run('__valhalla.stage'));
  check('the hall is loaded', g.level.def.name === 'Valhalla', g.level.def.name);
  check('vikings hold the hall', g.enemies.length >= 6 && g.enemies.every(e => e.viking === true), g.enemies.length);
  check('Thor is the boss', !!g.boss && g.boss.thor === true, g.boss && g.boss.name);
  check('no gear was lost', g.corpses.length === 0, g.corpses.length);
  check('player is alive again', g.player.dead === false && g.player.hp === g.player.maxHp);
  run('render();');
  check('the hall draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('Thor drops Mjolnir', !!g.run.equipped.weapon && g.run.equipped.weapon.mjolnir === true, g.run.equipped.weapon && g.run.equipped.weapon.name);
  check('the choice screen opens', g.mode === 'vh' && run('__valhalla.stage') === 'thor-done', g.mode);
  run('render();');
  check('the choice screen draws', true);

  run('__valhalla.stay();');
  check('Odin takes the field', run('__valhalla.stage') === 'odin' && !!g.boss && g.boss.odin === true, run('__valhalla.stage'));
  run('render();');
  check('Odin draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('back in the same run', g.levelIndex === startLevel && g.level.def.name !== 'Valhalla', [g.levelIndex, g.level.def.name]);
  check('back at the same spot', Math.abs(g.player.x - 300) < 2, g.player.x);
  check('alive and full', g.player.dead === false && g.player.hp === g.player.maxHp, [g.player.dead, g.player.hp]);
  check('the enemy that killed you is gone', g.enemies.indexOf(sandbox.__victim) === -1);
  check('+70% damage for the rest of the run', run('__valhalla.buff') === 0.7, run('__valhalla.buff'));

  run('(() => { const g = __game; const e = g.enemies[0]; globalThis.__e = e; globalThis.__hp0 = e.hp; damageEnemy(g, e, 10, g.player.x); })()');
  check('the buff raises your damage', sandbox.__hp0 - sandbox.__e.hp === 17, sandbox.__hp0 - sandbox.__e.hp);
});

scenario('knight quips', () => {
  run('loadLevel(0, true); __game.mode = "play";');
  run('__quips.say("This place has a smell.");');
  check('a line shows in a bubble', run('__quips.active') === true, run('__quips.text'));
  check('it stays long enough to read', run('__quips.left') > 3, run('__quips.left'));
  run('render();');
  check('the bubble draws', true);
  run('for (let i = 0; i < 300; i++) __tick(1/60);');
  check('the bubble goes away by itself', run('__quips.active') === false);
  check('there are lines for every moment', run('Object.keys(__quips.lines).length') >= 8, run('Object.keys(__quips.lines).length'));
});

scenario('helmets and the knight screen', () => {
  run('__helmets.reset(); __game.mode = "title"; __game.level = null;');
  check('seven helmets', run('__helmets.list.length') === 7, run('__helmets.list.length'));
  check('the vigil helm is owned', run('__helmets.list[0].owned') === true && run('__helmets.equipped') === 'vigil');
  check('event helmets start locked', run('__helmets.list[1].owned') === false);
  run('__helmets.unlock("rift", true);');
  check('an event helmet unlocks', run('__helmets.list[1].owned') === true);
  run('__helmets.equip("rift");');
  check('the knight can wear it', run('__helmets.equipped') === 'rift');

  run('loadLevel(0, true); __game.mode = "play"; render();');
  check('the knight with a helmet draws', true);
  run('__game.mode = "title"; __game.level = null; render();');
  check('the title draws', true);
});

scenario('crown of thorns after 13 bosses', () => {
  run('__helmets.reset(); startNewGame(); __game.mode = "play";');
  run(`(() => {
    const g = __game;
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      g.levelIndex = i;
      g.boss = createBoss(g.level.boss, i);
      bossDie(g, g.boss);
    }
  })()`);
  check('all thirteen bosses are recorded', run('__helmets.bosses.length') === 13, run('__helmets.bosses.length'));
  check('the crown unlocks', run('__helmets.list[5].owned') === true, run('__helmets.list[5].owned'));
  check('the crown can be worn', run('__helmets.equip("thorns")') === true && run('__helmets.equipped') === 'thorns');
});

scenario('save and load', () => {
  run('__save.clear(); startNewGame(); __game.mode = "play"; __game.run.gold = 77; __game.player.x = 420;');
  run('__save.save();');
  check('a save exists', run('__save.has()') === true);
  check('the save remembers the level', run('__save.info().level') === 0, run('__save.info().level'));

  run('__game.run.gold = 0; __game.player.x = 40; __game.levelIndex = 5;');
  const ok = run('__save.load()');
  check('the save loads', ok === true);
  check('gold is back', game().run.gold === 77, game().run.gold);
  check('the knight is back at the saved spot', Math.abs(game().player.x - 420) < 2, game().player.x);
  check('the level is back', game().levelIndex === 0, game().levelIndex);
  check('mode is play', game().mode === 'play', game().mode);
  run('render();');
  check('the loaded game draws', true);

  run('__game.mode = "paused"; just.KeyS = true; __tick(1/60);');
  const banner = run('__game.banner && __game.banner.text');
  check('S saves on the pause screen', typeof banner === 'string' && banner.indexOf('GAME SAVED') === 0, banner);
  run('__game.mode = "play"; render();');
  check('the save survives', run('__save.has()') === true);
});

scenario('pirates take the knight and Blackbeard pays', () => {
  run('__helmets.reset(); startNewGame(); __game.mode = "play"; __pirates.disabled = false;');
  check('the raid chance is one in ten', run('__pirates.chance') === 0.1, run('__pirates.chance'));
  run('__game.run.piratePlan = { hit: true, at: 1, fired: false };');
  run('loadLevel(1, true);');
  check('the raid starts', run('__pirates.active') === true);
  check('the fight is on the pirate ship', game().level && game().level.def.name === 'The Black Tide', game().level && game().level.def.name);
  check('Blackbeard is the boss', !!game().boss && game().boss.blackbeard === true && game().boss.name === 'Blackbeard', game().boss && game().boss.name);
  check('the knight stands on the deck', Math.abs(game().player.y - (game().level.groundY - 40)) < 1, game().player.y);
  check('the crew boarded', game().enemies.length >= 3 && game().enemies.every(e => e.pirate), game().enemies.length);
  run('render();');
  check('the deck draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('the boss death starts the way back', run('__pirates.state && __pirates.state.phase') === 'done', run('__pirates.state && __pirates.state.phase'));
  check('no main boss was counted', run('__helmets.bosses.length') === 0, run('__helmets.bosses.length'));
  run('for (let i = 0; i < 110; i++) __tick(1/60);');
  check('the knight is back on the old level', game().level.def.name !== 'The Black Tide', game().level.def.name);
  check('the level index is kept', game().levelIndex === 1, game().levelIndex);
  check('+50% gold is granted', run('__pirates.boost') === 0.5, run('__pirates.boost'));

  run('(() => { const g = __game; const e = g.enemies[0]; e.gold = 10; globalThis.__p0 = g.run.gold; killEnemy(g, e); })()');
  check('enemy gold pays half again', game().run.gold - sandbox.__p0 === 15, game().run.gold - sandbox.__p0);
  run('(() => { const g = __game; g.corpses = [{ items: [], gold: 20, x: g.player.x, y: g.player.y }]; globalThis.__p1 = g.run.gold; reclaimCorpse(g, 0); })()');
  check('lost gold pays half again', game().run.gold - sandbox.__p1 === 30, game().run.gold - sandbox.__p1);
  run('render();');
  check('the gold badge draws', true);

  run('playerDie(__game);');
  check('death clears the bonus', run('__pirates.boost') === 0, run('__pirates.boost'));
  run('startNewGame(); __pirates.disabled = true; __game.mode = "play"; __save.save(); __game.mode = "title"; __game.level = null;');
});

scenario('hell after a death, the warden, and the portal to level 3', () => {
  run('startNewGame(); __game.mode = "play"; __game.run.gold = 55; __pirates.disabled = true; __hell.disabled = true;');
  check('the hell chance is one in a hundred', run('__hell.chance') === 0.01, run('__hell.chance'));

  // a death with the roll won sends the knight down
  run('(() => { const r = Math.random; Math.random = () => 0.001; __hell.disabled = false; playerDie(__game); Math.random = r; })()');
  check('a one in a hundred death opens hell', run('__hell.active') === true);
  check('the level is hell', game().level.def.name === 'Hell', game().level.def.name);
  check('there is no boss yet', game().boss === null);
  check('the demons are waiting', game().enemies.filter(e => e.demon).length >= 6, game().enemies.length);
  check('the knight arrives whole', Math.round(game().player.hp) === game().player.maxHp, game().player.hp);
  check('the run is still there', game().run.gold === 55, game().run.gold);
  check('the gate starts sealed', game().level.gateOpen === false);
  run('render();');
  check('hell draws', true);

  // the portal does nothing while the gate is sealed
  run('__game.player.x = __hell.portalX - 6; for (let i = 0; i < 8; i++) __tick(1/60);');
  check('the sealed portal keeps the knight in hell', run('__hell.active') === true);

  // walking into the arena wakes the warden
  run('__game.player.x = __hell.arenaStart + 90; for (let i = 0; i < 6; i++) __tick(1/60);');
  check('the warden appears', !!run('__hell.boss'));
  check('the warden has a name', game().boss && game().boss.name === 'The Hell Warden', game().boss && game().boss.name);
  check('the boss bar has a boss', !!game().boss && game().boss.hp > 0);
  run('render();');
  check('the warden draws', true);

  // every attack fires
  const atk = run(`(() => {
    const g = __game, b = g.boss;
    const out = {};
    const reset = () => { b.state = 'idle'; b.t = 0; b.did = false; b.fired = 0; b.cool = 0; b.vx = 0; b.vy = 0; b.onGround = true; };
    const force = (next) => { reset(); b.next = next; b.dur = 0.01; b.state = 'tell'; b.t = 0; };
    force('slam');
    for (let i = 0; i < 90; i++) __tick(1/60);
    out.slam = g.projectiles.some(pr => pr.kind === 'wave');
    g.projectiles.length = 0; force('barrage');
    for (let i = 0; i < 60; i++) __tick(1/60);
    out.barrage = g.projectiles.length > 0;
    g.projectiles.length = 0; force('charge');
    const x0 = b.x;
    for (let i = 0; i < 30; i++) __tick(1/60);
    out.charge = Math.abs(b.x - x0) > 20;
    const n0 = g.enemies.length; force('summon');
    for (let i = 0; i < 60; i++) __tick(1/60);
    out.summon = g.enemies.length > n0;
    b.hp = b.maxHp * 0.45; __tick(1/60);
    out.enraged = b.enraged === true;
    force('apocalypse');
    for (let i = 0; i < 40; i++) __tick(1/60);
    out.apocalypse = __hell.fire > 0;
    return out;
  })()`);
  check('infernal slam sends a shockwave', atk.slam === true);
  check('hellfire barrage throws fireballs', atk.barrage === true);
  check('demon charge crosses the arena', atk.charge === true);
  check('summon the damned calls demons', atk.summon === true);
  check('apocalypse starts at half health', atk.enraged === true);
  check('apocalypse drops fire pillars', atk.apocalypse === true);

  // kill it: the gate opens and the blade is yours
  run('(() => { const g = __game, b = g.boss; b.hp = 1; damageBoss(g, b, 5, b.x, false); })()');
  check('the warden dies', game().boss.dead === true);
  check('the gate opens', game().level.gateOpen === true);
  check('the hellfire blade is in the bag', game().run.inventory.some(it => it && it.base === 'hellfire'));
  check('the journal knows the warden', run('typeof __journal === "undefined" || __journal.entries.some(e => e.id === "hellwarden")'));
  run('render();');
  check('the open gate draws', true);

  run('__game.player.x = __hell.portalX - 6; for (let i = 0; i < 8; i++) __tick(1/60);');
  check('the portal ends hell', run('__hell.active') === false);
  check('the knight starts on level 3', game().levelIndex === 2, game().levelIndex);
  check('the level is the normal third level', game().level.def.name !== 'Hell', game().level.def.name);
  check('the gold is kept', game().run.gold === 55, game().run.gold);
  check('the blade comes home', game().run.inventory.some(it => it && it.base === 'hellfire'));
  check('the knight is whole', Math.round(game().player.hp) === game().player.maxHp);
  run('render();');
  check('level 3 draws', true);

  // the reward is given once
  run('__hell.enter(); __game.player.x = __hell.arenaStart + 90; for (let i = 0; i < 6; i++) __tick(1/60);');
  run('(() => { const g = __game, b = g.boss; b.hp = 1; damageBoss(g, b, 5, b.x, false); })()');
  check('a second warden pays gold, not a second blade', game().run.inventory.filter(it => it && it.base === 'hellfire').length === 1);
  run('__hell.leave();');

  // a death in hell is a real death, at the spot the knight fell
  run('__hell.enter(); __game.player.x = 420; __game.player.hp = 1;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('death in hell is a normal death', game().mode === 'dead', game().mode);
  check('hell is closed', run('__hell.active') === false);
  check('the gear drops on the level the knight fell on', game().corpses.length > 0 && game().corpses[game().corpses.length - 1].level === 2, game().corpses.map(c => c.level));

  // no roll, no hell
  run('startNewGame(); __game.mode = "play"; __hell.disabled = true;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('a normal death stays normal', game().mode === 'dead', game().mode);
  run('__hell.disabled = true; __game.mode = "title"; __game.level = null;');
});

scenario('the hoard chest and the dragon friend', () => {
  run('startNewGame(); __game.mode = "play"; __pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true; __dragon.reset();');
  check('the trap chance is three in a hundred', run('__dragon.chance') === 0.03, run('__dragon.chance'));
  check('the dragon starts as a stranger', run('__dragon.friend') === false);

  run('__dragon.disabled = false;');
  run('(() => { const g = __game; const c = { x: g.player.x, y: g.player.y, opened: false, item: g.run.inventory[0] }; g.level.chests = [c]; const r = Math.random; Math.random = () => 0.01; openChest(g, c); Math.random = r; })()');
  check('a chest sends the knight in', run('__dragon.active') === true);
  check('the world is the hoard', game().level.def.name === 'The Hoard', game().level.def.name);
  check('goblins guard it', game().enemies.filter(e => e.goblin).length >= 5, game().enemies.length);
  check('the dragon is the boss', !!game().boss && game().boss.dragon === true);
  check('gold is piled up', game().level.piles.length >= 6, game().level.piles.length);
  run('render();');
  check('the hoard draws', true);

  run('(() => { const g = __game; const p = g.level.piles[0]; g.player.x = p.x; globalThis.__g0 = g.run.gold; })()');
  run('for (let i = 0; i < 3; i++) __tick(1/60);');
  check('a gold pile pays out', game().run.gold > sandbox.__g0, game().run.gold - sandbox.__g0);

  run('__game.boss.hp = __game.boss.maxHp * 0.49;');
  run('for (let i = 0; i < 110; i++) __tick(1/60);');
  check('half health throws the knight out', run('__dragon.active') === false);
  check('the knight is back on the old level', game().level.def.name !== 'The Hoard', game().level.def.name);
  check('the dragon is a friend now', run('__dragon.friend') === true);
  run('render();');
  check('the old level draws', true);

  run('__game.player.hp = __game.player.maxHp; just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R calls the dragon', !!run('__dragon.ally'));
  check('the summon is spent', run('__dragon.used') === true);
  run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R sends the dragon home', !run('__dragon.ally') && run('__game.run.pal') === '');
  run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('the dragon answers again', !!run('__dragon.ally'));
  run('__game.enemies = [createEnemy("husk", __game.player.x + 40, __game.level.groundY, 0)]; globalThis.__ehp = __game.enemies[0].hp;');
  run('for (let i = 0; i < 70; i++) __tick(1/60);');
  check('the dragon fights for you', game().enemies.length === 0 || game().enemies[0].hp < sandbox.__ehp, game().enemies.length ? game().enemies[0].hp : 0);
  run('loadLevel(0, true); __game.mode = "play";');
  check('a new level gives the summon back', run('__dragon.used') === false);

  run('__dragon.enter();');
  check('the next chest world is peaceful', run('__dragon.active') === true && game().boss === null, !!game().boss);
  run('__game.player.x = 1400; for (let i = 0; i < 4; i++) __tick(1/60);');
  check('the friend lets you out', run('__dragon.active') === false);

  run('__dragon.enter(); __game.player.x = 700; __game.player.hp = 1;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('death in the hoard is a normal death', game().mode === 'dead', game().mode);
  check('the gear drops at the chest', game().corpses.length > 0 && game().corpses[game().corpses.length - 1].level === 0, game().corpses.map(c => c.level));
  run('__dragon.disabled = true; __game.mode = "title"; __game.level = null;');
});

scenario('main menu rows and pages', () => {
  run('__game.mode = "title"; __game.level = null;');
  check('continue row exists', run('__menu.menu.some(r => r.id === "continue")'));
  check('knight row exists', run('__menu.menu.some(r => r.id === "knight")'));
  check('no index rows are left', run('!__menu.menu.some(r => ["unlocks", "weapons", "enemies", "bosses", "friends"].indexOf(r.id) >= 0)'));
  check('the journal row exists', run('__menu.menu.some(r => r.id === "journal")'));

  run('__menu.open("knight"); render();');
  check('the knight page opens', run('__menu.page') === 'knight', run('__menu.page'));
  check('the knight page draws', true);

  check('the unlocks live in the journal', run('typeof __journal === "undefined" || __journal.entries.filter(e => e.cat === "unlocks").length === 7'));
  check('the weapons live in the journal', run('typeof __journal === "undefined" || __journal.entries.filter(e => e.cat === "weapons").length === 28'));

  run('__menu.open("continue");');
  check('continue opens the five save files', game().mode === 'slots', game().mode);
  check('five slots are listed', run('__save.slots().length') === 5, run('__save.slots().length'));
  run('render();');
  check('the slot screen draws', true);
  run('__save.closeSlots(); __save.load();');
  check('a slot still loads the run', game().mode === 'play', game().mode);
  run('render();');
  check('the loaded run draws', true);
});

};
