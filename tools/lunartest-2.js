// Hollow Vigil lunar test, part 2 of 3.
// The Moon scenarios live here so each file stays small enough to upload.
module.exports = function (helpers) {
  const { check, scenario, boot, enterLunar, page, makeStore, QUIET } = helpers;

scenario('the aerial moves connect, and a knight can leave the landing zone', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true; b.hp = b.maxHp;
    GAME.player.x = b.x + 46; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    window.__hp0 = GAME.player.hp;
    __lunar.forceReyMove('dropkick');
    for (var i = 0; i < 95; i++) __tick(1/60);
  `);
  check('a dropkick hurts a knight in front of it', A.run('GAME.player.hp < __hp0') === true, A.run('({hp:GAME.player.hp, boss:__lunar.rey})'));

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
    GAME.player.x = b.x + 330; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    window.__hp1 = GAME.player.hp;
    __lunar.forceReyMove('crossbody');
    for (var i = 0; i < 50; i++) __tick(1/60);
  `);
  check('a crossbody misses a knight who is far away', A.run('GAME.player.hp === __hp1') === true, A.run('({hp:GAME.player.hp, boss:__lunar.rey})'));

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
    b.staggerCool = 0; b.hp = b.maxHp;
    GAME.player.x = b.x + 80; GAME.player.y = GAME.level.groundY - GAME.player.h;
    __lunar.forceReyMove('kick');
    __tick(1/60);
    window.__tell = __lunar.rey;
    damageBoss(GAME, GAME.boss, 5, GAME.player.x, false, GAME.player);
    __tick(1/60);
  `);
  check('the wind-up is a real cue, not an instant hit', A.run('__tell && __tell.state === "tell"') === true, A.run('__tell'));
  check('a counter-hit during the cue breaks the move', A.run('__lunar.rey && __lunar.rey.state === "stagger"') === true, A.run('__lunar.rey'));
  A.run('for (var i = 0; i < 60; i++) __tick(1/60);');
  check('the stagger ends and Rey is back', A.run('__lunar.rey && __lunar.rey.state !== "stagger"') === true, A.run('__lunar.rey'));
});

scenario('Rey chains a grounded move into an aerial follow-up', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');
  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true; b.hp = b.maxHp;
    b.chain = 0; b.queue = ['springboard'];
    GAME.player.x = b.x + 70; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    __lunar.forceReyMove('dropkick');
    window.__log = [];
    for (var i = 0; i < 330; i++) {
      __tick(1/60);
      var r = __lunar.rey;
      if (r) __log.push({ s: r.state, c: r.chain });
    }
  `);
  const log = A.run('__log') || [];
  const states = log.map(x => x.s);
  check('the first move starts the chain', states.indexOf('dropkick') >= 0, states);
  check('the second move is the aerial follow-up', states.indexOf('springrun') >= 0 || states.indexOf('springboard') >= 0, states);
  check('the chain is counted', Math.max.apply(null, log.map(x => x.c)) >= 1, Math.max.apply(null, log.map(x => x.c)));
  check('the chain respects its two-link limit', Math.max.apply(null, log.map(x => x.c)) <= 2, Math.max.apply(null, log.map(x => x.c)));
  check('the follow-up has a recovery', states.indexOf('rec') >= 0, states);
});

scenario('Rey uses the whole ring and never gets lost or stuck', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = GAME.level.arenaStart + 180; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000;
    window.__log = []; window.__hurt = 0;
    var last = '', run = 0, worst = 0;
    for (var i = 0; i < 900; i++) {
      GAME.player.hp = 9000; GAME.player.iframes = 0;
      GAME.player.x = GAME.level.arenaStart + 180;
      __tick(1/60);
      window.__hurt += Math.max(0, 9000 - GAME.player.hp);
      var r = __lunar.rey;
      if (!r) continue;
      if (r.state === last) run++; else { last = r.state; run = 0; }
      if (run > worst) worst = run;
      window.__log.push({ s: r.state, p: r.pose, x: r.x, y: r.y, move: r.state === 'tell' ? r.pose : '' });
    }
    window.__worst = worst;
  `);
  const log = A.run('__log') || [];
  const ground = A.run('GAME.level.groundY');
  const left = A.run('GAME.level.arenaStart');
  const right = A.run('GAME.level.width');
  check('Rey stays inside the ring', log.every(x => x.x >= left - 2 && x.x <= right + 2) === true, [Math.min.apply(null, log.map(x => x.x)), Math.max.apply(null, log.map(x => x.x))]);
  check('Rey never falls under the Moon', log.every(x => x.y < ground + 60) === true, Math.max.apply(null, log.map(x => x.y)));
  check('Rey leaves the floor during the fight', log.some(x => x.y < ground - 60) === true, Math.min.apply(null, log.map(x => x.y)));
  check('no single state locks him up', A.run('__worst') < 4 * 60, A.run('__worst'));
  check('the fight is still running', A.run('!!GAME.boss && !GAME.boss.dead') === true && A.run('__lunar.done') === false);
  check('the fight still hurts a knight who stands still', A.run('__hurt') > 0, A.run('__hurt'));
});

// ---------------------------------------------------------------- reward and return
scenario('the wheel, the saved fields and the exact way home', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4);');
  A.run('__lunar.finish();');
  check('Rey is defeated', A.run('__lunar.done') === true);
  check('the cheese fields are saved', A.run('GAME.level.cheeseSaved === true'));
  check('the wheel is in the pack', A.run('GAME.run.inventory.some(it => it && it.name === "LUNAR CHEESE WHEEL")') === true, A.run('GAME.run.inventory.map(i => i.name)'));
  const wheel = A.run('GAME.run.inventory.find(it => it && it.base === "moonwheel")');
  check('the wheel is legendary and special', wheel && wheel.rarity === 4 && wheel.special === true, wheel);
  check('the wheel is permanent, not a level object', wheel && wheel.effect === 'jump3' && wheel.v === 2, wheel);
  A.run('__t(120);');
  check('the way home opens', A.run('__lunar.canLeave()') === true);
  check('the exit door is open', A.run('GAME.level.arenaStart > GAME.level.width') === true);

  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the knight leaves the Moon', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the return reads as the road, not a passage', /ROAD/.test(A.run('GAME.banner && GAME.banner.text') || ''), A.run('GAME.banner && GAME.banner.text'));
  check('the campaign level is back', A.run('GAME.level.def.name') === before.name, A.run('GAME.level.def.name'));
  check('the level index is back', A.run('GAME.levelIndex') === before.index);
  check('the exact position is back', A.run('Math.abs(GAME.player.x - ' + at.x + ') < 2 && Math.abs(GAME.player.y - ' + at.y + ') < 2') === true, A.run('({x: GAME.player.x, y: GAME.player.y, want: ' + JSON.stringify(at) + '})'));
  check('the camera is back', A.run('Math.abs(GAME.cam.x - ' + at.cam + ') < 2') === true, A.run('({cam: GAME.cam.x, want: ' + at.cam + '})'));
  check('the knight is still alive', A.run('GAME.player.dead') === false);
  check('the wheel survived the trip', A.run('GAME.run.inventory.some(it => it && it.base === "moonwheel")') === true);
});

// ---------------------------------------------------------------- Bigfoot's bar
scenario('Bigfoot has a health bar that tracks real damage', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999;');
  const bar0 = A.run('__lunar.bigfootBar');
  check('the bar starts full', bar0 && bar0.hp === bar0.max && bar0.max > 400, bar0);
  check('the shown value starts at full health', bar0 && Math.abs(bar0.shown - bar0.hp) < 1, bar0);

  A.run('__lunar.hurtBigfoot(120);');
  const bar1 = A.run('__lunar.bigfootBar');
  check('the bar follows the damage at once', bar1 && bar1.hp === bar0.hp - 120, bar1);
  A.run('__t(3);');
  const bar2 = A.run('__lunar.bigfootBar');
  check('the shown value eases toward the new health', bar2 && bar2.shown > bar2.hp && bar2.shown < bar0.hp, bar2);
  A.run('__t(30);');
  check('the shown value catches up smoothly', A.run('Math.abs(__lunar.bigfootBar.shown - __lunar.bigfootBar.hp) < 4') === true, A.run('__lunar.bigfootBar'));

  A.run('__lunar.hurtBigfoot(99999);');
  const down = A.run('__lunar.bigfootBar');
  check('he is winded, never removed', down && down.hp === 0 && down.down > 0, down);
  A.run('__t(240);');
  const up = A.run('__lunar.bigfootBar');
  check('he gets back into the fight', up && up.hp > 0 && up.down === 0, up);

  A.run('__lunar.stop();');
  check('the bar disappears when the encounter ends', A.run('__lunar.bigfootBar') === null && A.run('__lunar.active') === false);
});

scenario('Bigfoot wears the same small bar as a companion', () => {
  const A = boot();
  enterLunar(A);
  const out = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (x, y, w, f, tint) => seen.push({ x, y, w, f, tint });
    render();
    __companion.bar = real;
    const bf = __lunar.bigfoot;
    const bar = __lunar.bigfootBar;
    return { seen, bf, cam: GAME.cam.x, frac: bar.shown / bar.max, has: typeof real === 'function' };
  })()`);
  check('the shared companion bar is available', out.has === true, out);
  check('Bigfoot draws exactly one bar', out.seen.length === 1, out.seen);
  check('the bar is 26 pixels wide, like a companion', out.seen[0] && out.seen[0].w === 26, out.seen);
  check('the bar sits above Bigfoot', out.seen[0] && Math.abs(out.seen[0].y - (out.bf.y - 14)) <= 1, out);
  check('the bar follows Bigfoot on screen', out.seen[0] && Math.abs(out.seen[0].x - (out.bf.x + 2 - out.cam)) <= 2, out);
  check('the bar fill matches his health', out.seen[0] && Math.abs(out.seen[0].f - out.frac) < 0.02, out);

  A.run('__lunar.hurtBigfoot(200); __t(60);');
  const hit = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (x, y, w, f) => seen.push(f);
    render();
    __companion.bar = real;
    return { f: seen[0], bar: __lunar.bigfootBar };
  })()`);
  check('the bar shrinks with real damage', hit.f > 0.3 && hit.f < 0.75, hit);

  A.run('__lunar.stop();');
  const gone = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (...a) => seen.push(a);
    render();
    __companion.bar = real;
    return { drawn: seen.length, bar: __lunar.bigfootBar };
  })()`);
  check('the bar disappears with the encounter', gone.drawn === 0 && gone.bar === null, gone);
});

};
