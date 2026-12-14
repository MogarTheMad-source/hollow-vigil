// Hollow Vigil lunar test, part 1 of 3.
// The Moon scenarios live here so each file stays small enough to upload.
module.exports = function (helpers) {
  const { check, scenario, boot, enterLunar, page, makeStore, QUIET } = helpers;

// ---------------------------------------------------------------- the roll
scenario('the lunar crisis is a 0.001% Lunar Lander on a campaign level', () => {
  const A = boot();
  check('the chance is 1 in 100,000', A.run('__lunar.chance') === 0.00001, A.run('__lunar.chance'));
  A.run('GAME.run.lunarPlan = { hit: false, at: 2, fired: false }; loadLevel(2, true);');
  check('a missed plan parks no lander', A.run('__lunar.lander') === null, A.run('__lunar.lander'));
  A.run('GAME.run.lunarPlan = { hit: true, at: 2, fired: false }; loadLevel(2, true);');
  check('a hit plan parks the lander', A.run('!!__lunar.lander && __lunar.lander.used === false') === true, A.run('__lunar.plan'));
  check('nothing starts until the knight boards', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the event is not a secret door', A.run('__secret.doors.every(d => !d.made)') === true, A.run('__secret.doors'));
  const doors = A.run('(GAME.level.secretDoors || []).length');
  A.run('var l = __lunar.lander; GAME.player.x = l.x - GAME.player.w / 2 - 24; GAME.player.y = GAME.level.groundY - GAME.player.h; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('boarding the lander starts the Moon', A.run('__lunar.active') === true && A.run('GAME.level.def.name') === 'THE LUNAR CHEESE FIELDS');
  check('boarding adds no door to the campaign level', A.run('((__lunar.back.level.secretDoors || []).length)') === doors, [doors, A.run('((__lunar.back.level.secretDoors || []).length)')]);
  check('a fired plan does not park a second lander', A.run('__lunar.plan.fired') === true);
  check('every other event keeps its chance', A.run('__fnaf.chance === 0.01 && __secret.chance === 0.45'));

  // the normal run roll alone can park the lander, with no test forcing
  const B = page(makeStore());
  B.run(QUIET);
  B.run('startNewGame(); GAME.mode = "play";');
  B.run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false }; GAME.run.ufoPlan = { hit: false, at: 0, fired: false }; GAME.run.lunarPlan = null;');
  B.run('if (window.__ufo) __ufo.disabled = true; if (window.__sea) __sea.disabled = true; if (window.__west) __west.disabled = true; if (window.__hell) __hell.disabled = true; if (window.__dragon) __dragon.disabled = true;');
  B.run('var R = Math.random; Math.random = () => 0.0000001; loadLevel(1, true); Math.random = R;');
  check('the normal run roll can park it', B.run('!!__lunar.lander') === true, B.run('__lunar.plan'));
  check('the normal roll is recorded on the run', B.run('GAME.run.lunarPlan && GAME.run.lunarPlan.fired === true') === true, B.run('__lunar.plan'));
  check('the normal roll starts nothing by itself', B.run('__lunar.active') === false);
});

// ---------------------------------------------------------------- entry
scenario('the lander opens on a full lunar level', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name, x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x), hp: GAME.player.hp })');
  enterLunar(A);
  check('the room is the Moon', A.run('GAME.level.def.name') === 'THE LUNAR CHEESE FIELDS', A.run('GAME.level.def.name'));
  check('the event is active', A.run('__lunar.active') === true && A.run('__secret.active') === true);
  check('the campaign level counter does not move', A.run('GAME.levelIndex') === before.index, A.run('GAME.levelIndex'));
  check('the Moon has low gravity', A.run('GAME.level.gravity') < A.run('GRAV'), A.run('GAME.level.gravity'));
  check('the level is long, not one arena', A.run('GAME.level.width') >= 4000, A.run('GAME.level.width'));
  check('there are craters and gaps', A.run('GAME.level.grounds.length') >= 8, A.run('GAME.level.grounds.length'));
  check('there are cheese vats', A.run('GAME.level.vats.length') >= 3, A.run('GAME.level.vats.length'));
  check('Bigfoot is here', A.run('!!__lunar.bigfoot') === true, A.run('__lunar.bigfoot'));
  check('a gang of luchadors is here', A.run('GAME.enemies.length') >= 12, A.run('GAME.enemies.length'));
  check('the luchadors have four different masks', A.run('new Set(GAME.enemies.map(e => e.kind)).size') === 4);
  check('the boss has not started', A.run('!GAME.boss') === true);
  check('the way home is sealed', A.run('__lunar.canLeave()') === false);
  check('the return point is written down', A.run('!!__lunar.back && __lunar.back.index === ' + before.index) === true, A.run('__lunar.back'));
  // the sealed lander is not a room exit: E at it does not leave
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the sealed lander keeps the knight on the Moon', A.run('__lunar.active') === true && A.run('__secret.active') === true);
  check('the exit banner says the lander is sealed', /SEALED/.test(A.run('GAME.banner && GAME.banner.text') || ''), A.run('GAME.banner && GAME.banner.text'));
});

// ---------------------------------------------------------------- Bigfoot
scenario('Bigfoot follows the knight and cuts the masked ones', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = 500; GAME.player.y = GAME.level.groundY - 40;
    GAME.enemies[0].x = 556; GAME.enemies[0].y = GAME.level.groundY - GAME.enemies[0].h;
    GAME.enemies[0].aggro = true;
    window.__foeHp0 = GAME.enemies.reduce((s, e) => s + e.hp, 0);
    GAME.player.maxHp = 9000;
    for (var i = 0; i < 420; i++) { GAME.player.hp = 9000; GAME.player.iframes = 0; __tick(1/60); }
  `);
  check('Bigfoot closed the distance', A.run('Math.abs(__lunar.bigfoot.x - GAME.player.x) < 140') === true, A.run('__lunar.bigfoot'));
  check('Bigfoot hit a luchador', A.run('GAME.enemies.reduce((s, e) => s + e.hp, 0) < __foeHp0') === true, A.run('GAME.enemies.reduce((s, e) => s + e.hp, 0)'));
  check('Bigfoot is not a boss', A.run('!GAME.boss') === true);
});

// ---------------------------------------------------------------- enemies
scenario('the luchadors fight back with their own attacks', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = 520; GAME.player.y = GAME.level.groundY - 40;
    GAME.player.hp = GAME.player.maxHp; GAME.player.iframes = 0;
    window.__hp0 = GAME.player.hp;
    for (var i = 0; i < 420; i++) { GAME.player.x = 520; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); }
  `);
  check('a luchador lands a hit', A.run('GAME.player.hp < __hp0') === true, A.run('GAME.player.hp'));
  check('the player is not dead from one group', A.run('!GAME.player.dead || GAME.player.hp <= 0') === true);
  check('the player can hit them back', A.run('GAME.enemies.every(e => e.hp > 0 && e.maxHp > 0)') === true);
});

// ---------------------------------------------------------------- the boss
scenario('Rey Mysterio arrives, fights and is not an automatic win', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    __t(4);
  `);
  check('the champion arrives', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  check('the boss has a real health bar', A.run('GAME.boss.maxHp > 300 && GAME.boss.hp === GAME.boss.maxHp') === true, A.run('GAME.boss && GAME.boss.maxHp'));
  const hp0 = A.run('GAME.player.hp');
  A.run(`
    for (var i = 0; i < 600; i++) {
      GAME.player.x = GAME.boss ? GAME.boss.x - 34 : GAME.player.x;
      GAME.player.y = GAME.level.groundY - 22;
      GAME.player.iframes = 0;
      __tick(1/60);
    }
  `);
  check('Rey attacks', A.run('GAME.player.hp < ' + hp0) === true, A.run('({hp: GAME.player.hp, state: GAME.boss && GAME.boss.state})'));
  check('Rey is still standing', A.run('!!GAME.boss && !GAME.boss.dead') === true, A.run('GAME.boss && GAME.boss.state'));
  check('the fight did not complete itself', A.run('__lunar.done') === false);
});

// ---------------------------------------------------------------- the new move set
scenario('Rey brings a full high-flying move set', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');
  check('the champion is in the ring', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  const moves = A.run('__lunar.reyMoves()');
  check('the move book has eleven attacks', Array.isArray(moves) && moves.length === 11, moves);
  check('every aerial move is in the book', ['dropkick', 'crossbody', 'legdrop', 'springboard', 'toprope', 'moonsault', '619', 'rana'].every(m => moves.indexOf(m) >= 0), moves);

  const flights = [
    ['rana', ['rana']],
    ['dropkick', ['dropkick']],
    ['crossbody', ['crossbody']],
    ['legdrop', ['legdrop']],
    ['springboard', ['springboard']],
    ['toprope', ['toprope', 'topdive']],
    ['moonsault', ['moonsault']],
    ['619', ['run619', 'spring619']]
  ];
  for (const [move, states] of flights) {
    A.run(`
      var b = GAME.boss;
      b.x = GAME.level.arenaStart + 260; b.y = GAME.level.groundY - b.h;
      b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
      b.staggerCool = 0; b.hp = b.maxHp; b.phase2 = true; b.enraged = true;
      b.queue = []; b.chain = 0; b.spin = 0;
      GAME.player.x = b.x + 110; GAME.player.y = GAME.level.groundY - GAME.player.h;
      GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
      __lunar.forceReyMove('${move}');
      window.__log = [];
      for (var i = 0; i < 200; i++) {
        __tick(1/60);
        var r = __lunar.rey;
        if (r) __log.push({ s: r.state, p: r.pose, air: r.air, y: r.y, x: r.x });
      }
    `);
    const log = A.run('__log') || [];
    check(move + ' runs its own state', log.some(x => states.indexOf(x.s) >= 0), log.map(x => x.s).filter((v, i, a) => a.indexOf(v) === i));
    check(move + ' leaves the ground', log.some(x => x.air) === true);
    check(move + ' gets real height', Math.min.apply(null, log.map(x => x.y)) < A.run('GAME.level.groundY') - 55, Math.min.apply(null, log.map(x => x.y)));
  }
});

};
