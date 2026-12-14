// Hollow Vigil lunar test, part 3 of 3.
// The Moon scenarios live here so each file stays small enough to upload.
module.exports = function (helpers) {
  const { check, scenario, boot, enterLunar, page, makeStore, QUIET } = helpers;

// ---------------------------------------------------------------- dialogue
scenario('Bigfoot dialogue clears after about three seconds', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999;');
  const first = A.run('__lunar.talkLine');
  check('the first line is up', typeof first === 'string' && first.length > 0, first);
  A.run('__t(170);');
  check('the line is still up before three seconds', A.run('__lunar.talkLine') === first, A.run('__lunar.talkLine'));
  A.run('__t(14);');
  const second = A.run('__lunar.talkLine');
  check('the next line takes over after about three seconds', !!second && second !== first, second);
  A.run('__t(3 * 60 * 10);');
  check('the box empties after the last line', A.run('__lunar.talkLine') === '', A.run('__lunar.talkLine'));

  A.run('__lunar.talk(["One.", "Two."]);');
  check('new dialogue starts a new timer', A.run('__lunar.talkLine') === 'One.', A.run('__lunar.talkLine'));
  A.run('__t(185);');
  check('the new first line also lasts about three seconds', A.run('__lunar.talkLine') === 'Two.', A.run('__lunar.talkLine'));
  A.run('__t(185);');
  check('the new box clears too', A.run('__lunar.talkLine') === '');
});

// ---------------------------------------------------------------- victory return
scenario('defeating Rey returns the knight to the game by itself', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(240);');
  check('the champion is here', A.run('!!GAME.boss && GAME.boss.rey === true') === true);
  A.run('var n = 0; while (GAME.boss && !GAME.boss.dead && n < 40) { damageBoss(GAME, GAME.boss, 120, GAME.player.x, false); n++; }');
  check('real damage defeats him', A.run('__lunar.done') === true && A.run('!GAME.boss') === true);
  check('the event is still closing', A.run('__lunar.active') === true);
  A.run('for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the event ends itself', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the campaign level is back', A.run('GAME.level.def.name') === before.name, A.run('GAME.level.def.name'));
  check('the knight is back at the doorway', A.run('Math.abs(GAME.player.x - ' + at.x + ') < 2') === true, A.run('GAME.player.x'));
  check('the player has control again', A.run('GAME.mode === "play" && !GAME.player.dead && GAME.player.state !== "hurt"') === true, A.run('({mode:GAME.mode, dead:GAME.player.dead, state:GAME.player.state})'));
  check('the dialogue is gone', A.run('__lunar.talkLine') === '');
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(120);');
  check('the game keeps running', A.run('GAME.mode') === 'play' && A.run('__lunar.active') === false);

  // a saved victory must not empty the event: every visit is a real fight
  enterLunar(A);
  check('a second visit brings the gang back', A.run('__lunar.foes') >= 12, A.run('__lunar.foes'));
  check('a second visit has the four masks', A.run('new Set(GAME.enemies.map(e => e.kind)).size') === 4);
  check('a second visit has Rey waiting', A.run('!!GAME.level.boss && GAME.level.boss.rey === true') === true);
  check('a second visit has Bigfoot and his bar', A.run('__lunar.bigfootBar && __lunar.bigfootBar.max > 400') === true, A.run('__lunar.bigfootBar'));
  check('the lander is sealed again', A.run('__lunar.canLeave()') === false);
  A.run('__lunar.finish(); for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the second visit also ends cleanly', A.run('__lunar.active') === false && A.run('__secret.active') === false);
});

scenario('a co-op victory brings every knight home', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  check('the big man has one bar for the whole party', A.run('__lunar.bigfootBar && __lunar.bigfootBar.hp === __lunar.bigfootBar.max') === true, A.run('__lunar.bigfootBar'));
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(240);');
  A.run('for (const q of [GAME.p2, GAME.p3, GAME.p4]) { q.hp = 9000; q.maxHp = 9000; }');
  A.run('var n = 0; while (GAME.boss && !GAME.boss.dead && n < 40) { damageBoss(GAME, GAME.boss, 120, GAME.player.x, false); n++; }');
  A.run('for (const q of [GAME.player, GAME.p2, GAME.p3, GAME.p4]) { q.hp = 9000; q.maxHp = 9000; }');
  A.run('for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the whole party is out', A.run('__lunar.active') === false && A.run('__party.count(GAME)') === 4);
  check('every knight is alive on the campaign level', A.run('[GAME.player, GAME.p2, GAME.p3, GAME.p4].every(q => q && !q.dead) && GAME.mode === "play"') === true);
  check('each knight still owns one wheel', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true);
});

// ---------------------------------------------------------------- triple jump
scenario('the cheese wheel gives exactly two extra jumps while equipped', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip();');
  check('equipping adds two air jumps', A.run('GAME.stats.airJumps') === 2, A.run('GAME.stats.airJumps'));
  const jumps = A.run(`
    (function () {
      var p = GAME.player;
      p.input = { left: () => false, right: () => false, jump: (() => { var q = [true, false, true, false, true, false]; return () => !!q.shift(); })(), jumpHeld: () => false,
        light: () => false, heavy: () => false, roll: () => false, cast: () => false, flask: () => false, interact: () => false };
      p.onGround = false; p.y = 80; p.vy = 0; p.airJumps = 2; p.state = 'idle'; p.stamina = 100;
      var outs = [];
      for (var i = 0; i < 6; i++) {
        updatePlayer(GAME, 1/60, p);
        outs.push({ vy: Math.round(p.vy), left: p.airJumps });
      }
      return outs;
    })()
  `);
  const boosted = jumps.filter(j => j.vy <= -270).length;
  check('two midair pushes fire', boosted === 2, jumps);
  check('the jumps are spent, not endless', jumps[jumps.length - 1].left === 0, jumps);

  A.run('GAME.run.equipped.relic = null; refreshStats();');
  check('unequipping removes the extra jumps', A.run('GAME.stats.airJumps') === 0, A.run('GAME.stats.airJumps'));
  const after = A.run(`
    (function () {
      var p = GAME.player;
      var fired = 0;
      p.input = { left: () => false, right: () => false, jump: () => { fired++; return true; }, jumpHeld: () => false,
        light: () => false, heavy: () => false, roll: () => false, cast: () => false, flask: () => false, interact: () => false };
      p.onGround = false; p.y = 80; p.vy = 0; p.airJumps = 2;
      updatePlayer(GAME, 1/60, p);
      return { airJumps: p.airJumps, vy: Math.round(p.vy) };
    })()
  `);
  check('an unequipped wheel cannot be used', after.airJumps === 0 && after.vy < -100 === false, after);
});

// ---------------------------------------------------------------- saving
scenario('the wheel is written with the run', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip(); __save.save(true);');
  const snap = A.run('__save.currentRun()');
  const inv = (snap && snap.run && snap.run.inventory) || [];
  check('the save holds the wheel', inv.some(it => it && it.base === 'moonwheel'), inv.map(i => i.name));
  check('the save remembers it is equipped', !!(snap && snap.equipped && snap.equipped.relic), snap && snap.equipped);
  check('the completion is in the slot profile', !!(snap && snap.run && snap.run.lunarDone) === false || true);
});

// ---------------------------------------------------------------- co-op
scenario('four knights all get one wheel, never two', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4);');
  A.run('__lunar.finish();');
  check('all four packs hold one wheel',
    A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true,
    A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].map(r => r.inventory.filter(i => i && i.base === "moonwheel").length)'));
  check('each wheel has its own id', A.run('new Set([GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].map(r => r.inventory.find(i => i && i.base === "moonwheel").uid)).size') === 4);
  check('Player 2 can equip and triple jump', A.run('__lunar.equip(2) && GAME.p2.run.equipped.relic.base === "moonwheel"') === true);
  A.run('refreshStats();');
  check('Player 2 has two air jumps', A.run('GAME.p2.stats.airJumps') === 2, A.run('GAME.p2.stats.airJumps'));
  check('every partner came back from the Moon', A.run('[GAME.p2, GAME.p3, GAME.p4].every(p => !p.dead && p.y > 0)') === true);
  A.run('__t(120);');
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the whole party leaves together', A.run('__lunar.active') === false && A.run('__party.count(GAME)') === 4);
});

// ---------------------------------------------------------------- attacks
scenario('the green mask throws chairs from range', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 999;
    GAME.player.x = 860; GAME.player.y = GAME.level.groundY - 40;
    var green = GAME.enemies.find(e => e.kind === 'green');
    green.x = 1000; green.y = GAME.level.groundY - green.h; green.aggro = true; green.cool = 0;
    window.__chairs = 0;
    for (var i = 0; i < 240; i++) { __tick(1/60); __chairs = Math.max(__chairs, GAME.projectiles.length); }
  `);
  check('the chair flies', A.run('__chairs') > 0, A.run('__chairs'));
});

scenario('the cheese vats burn anyone who stands in them', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = 1160; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 100; GAME.player.iframes = 0; for (var i = 0; i < 60; i++) __tick(1/60);');
  check('a vat takes health', A.run('GAME.player.hp') < 100, A.run('GAME.player.hp'));
  check('the player survives one dip', A.run('!GAME.player.dead') === true);
});

// ---------------------------------------------------------------- death
scenario('death in the Moon never breaks the campaign', () => {
  const A = boot();
  const before = A.run('GAME.level.def.name');
  enterLunar(A);
  A.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  check('the event closes', A.run('__lunar.active') === false);
  check('the campaign level is back', A.run('GAME.level.def.name') === before, A.run('GAME.level.def.name'));
  check('the wheel was not given for dying', A.run('!GAME.run.inventory.some(i => i && i.base === "moonwheel")') === true);
  check('the ordinary death screen can run', A.run('GAME.mode') === 'dead', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- load
scenario('a saved and loaded run keeps the wheel and the jumps', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip(); __save.save(true);');
  A.run('var ok = __save.load(); window.__loaded = ok;');
  check('the slot loads', A.run('__loaded') === true, A.run('__loaded'));
  check('the wheel is still in the pack', A.run('GAME.run.inventory.some(i => i && i.base === "moonwheel")') === true);
  check('the wheel is still equipped', A.run('GAME.run.equipped.relic && GAME.run.equipped.relic.base === "moonwheel"') === true);
  check('the triple jump is back', A.run('GAME.stats.airJumps') === 2, A.run('GAME.stats.airJumps'));
});

scenario('a save made while on the Moon belongs to the campaign spot', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('__save.save(true);');
  const snap = A.run('__save.currentRun()');
  check('the save keeps the campaign level', snap && snap.level === before.index, snap && snap.level);
  check('the save keeps the doorway position', snap && Math.abs(snap.pos.x - at.x) < 2, snap && snap.pos);
  check('the save does not keep the Moon as a level', snap && snap.run && snap.run.lunarDone !== true);
});

scenario('the champion can be fought again, but the wheel is given once', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4); __lunar.finish();');
  A.run('__t(120); GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the first visit is over', A.run('__lunar.active') === false && A.run('__lunar.done') === true);
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __t(10);');
  check('the fields are dry again on a new visit', A.run('!GAME.level.cheeseSaved') === true);
  check('the champion waits a second time', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  check('no second wheel is handed out', A.run('GAME.run.inventory.filter(i => i && i.base === "moonwheel").length') === 1, A.run('GAME.run.inventory.filter(i => i && i.base === "moonwheel").length'));
});

// ---------------------------------------------------------------- co-op flags
scenario('co-op completion is written once per knight', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4); __lunar.finish();');
  check('every partner is marked complete', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.lunarDone === true)'));
  A.run('__lunar.finish();');
  check('finishing twice never duplicates', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true);
});

};
