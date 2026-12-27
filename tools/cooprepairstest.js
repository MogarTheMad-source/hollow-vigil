// Co-op repair test for Hollow Vigil.
// Boots the real page scripts (index.html order + save.js event queue) in a
// node sandbox and drives two local knights with real key input.
// Run: node tools/cooprepairstest.js
const { boot } = require('./coopboot');

let pass = 0, fail = 0;
function check(name, ok, info) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (info !== undefined ? '  :: ' + JSON.stringify(info) : '')); }
}
function section(t) { console.log('\n' + t); }

function twoPlayers() {
  const A = boot();
  A.run('__journal.disabled = true; (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = "play"; Math.random = r; })(); __party.add(2); __t(2);');
  return A;
}

// ============================================================ 1. own menus
section('each knight opens and uses an armaments menu of its own');
{
  const A = twoPlayers(); const run = A.run;
  check('two local knights exist', run('!!GAME.p2 && __party.count(GAME) === 2'));
  check('co-op repair loaded with no errors', run('typeof __cooprepair === "object" && __cooprepair.errors().length === 0'), run('__cooprepair.errors()'));

  // P2 gives their own pack a second weapon so an equip is visible
  run('GAME.p2.run.inventory.push({ uid: 90001, kind: "weapon", name: "TEST BLADE", base: "iron_sword" }); GAME.run.inventory.push({ uid: 90002, kind: "weapon", name: "P1 TEST AXE", base: "iron_axe" }); refreshStats();');
  const p1Before = run('JSON.stringify({ w: GAME.run.equipped.weapon && GAME.run.equipped.weapon.name, n: GAME.run.inventory.length })');
  const p2Before = run('JSON.stringify({ w: GAME.p2.run.equipped.weapon && GAME.p2.run.equipped.weapon.name, n: GAME.p2.run.inventory.length })');

  // P2 presses their armaments key (Numpad0)
  run('just[__keys.binds2.build] = true; __t(1);');
  check('P2 opens own armaments', run('GAME.p2.menu === "build"'));
  check('P1 has no menu open', run('!GAME.player.menu'));
  check('the world is not paused for P2 menu', run('GAME.mode === "play" && !GAME.__hold'));
  check('P1 can keep playing while P2 browses', (() => {
    const x = run('GAME.player.x');
    run('keys.KeyD = true; __t(24); keys.KeyD = false;');
    return run('GAME.player.x') > x + 10;
  })());
  check('the world keeps running while P2 browses', (() => {
    const t = run('GAME.time'); run('__t(10);'); return run('GAME.time') > t + 0.1;
  })());

  // P2 alone changes weapons: right tab -> armor, left -> weapons; equip row 2
  run('keys.ArrowRight = true; __t(1); keys.ArrowRight = false; __t(1);');
  const tabAfter = run('GAME.p2.ui && GAME.p2.ui.tab');
  run('keys.ArrowLeft = true; __t(1); keys.ArrowLeft = false; __t(1);'); // back to weapon
  check('P2 can change tab in own menu', tabAfter === 'armor', tabAfter);
  const idxName = run('(function(){ const p2 = __party.runOf(GAME, GAME.p2); return p2.inventory.filter(i => i.kind === "weapon")[1].name; })()');
  run('just[__keys.binds2.light] = true; __t(1); just[__keys.binds2.light] = false;');   // cursor down == index 1
  run('just[__keys.binds2.interact] = true; __t(1); just[__keys.binds2.interact] = false;'); // equip
  check('P2 equips a weapon from own pack', run('GAME.p2.run.equipped.weapon && GAME.p2.run.equipped.weapon.name') === idxName, [run('GAME.p2.run.equipped.weapon && GAME.p2.run.equipped.weapon.name'), idxName]);
  const p1After = run('JSON.stringify({ w: GAME.run.equipped.weapon && GAME.run.equipped.weapon.name, n: GAME.run.inventory.length })');
  const p2After = run('JSON.stringify({ w: GAME.p2.run.equipped.weapon && GAME.p2.run.equipped.weapon.name, n: GAME.p2.run.inventory.length })');
  check('P2 equip did not touch P1 pack', p1Before === p1After, [p1Before, p1After]);
  check('P2 pack changed only in the equipped slot', p2Before !== p2After && JSON.parse(p2After).n === JSON.parse(p2Before).n);

  // P1 opens own armaments: P2 menu stays open and untouched
  const p2ui = run('JSON.stringify(GAME.p2.ui)');
  run('just[__keys.binds.build] = false; just[__keys.binds.build] = true; __t(1);');
  check('P1 opens own armaments', run('GAME.player.menu === "build"'));
  check('P2 menu still open', run('GAME.p2.menu === "build"'));
  check('P2 menu state untouched by P1', run('JSON.stringify(GAME.p2.ui)') === p2ui);
  check('P1 Equip changes only P1 pack', (() => {
    run('just[__keys.binds2.light] = true; __t(1); just[__keys.binds2.light] = false;'); // P2 cursor step must not move P1 cursor
    run('just.ArrowDown = true; __t(1); just.ArrowDown = false;');
    const want = run('GAME.run.inventory.filter(i => i.kind === "weapon")[1].name');
    run('just.Enter = true; __t(1); just.Enter = false;');
    return run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.name') === want &&
      run('GAME.p2.run.equipped.weapon && GAME.p2.run.equipped.weapon.name') === idxName;
  })());
  // both in menus: the world waits, menus keep working
  check('world waits when both are in menus', run('GAME.__hold === true'));
  const ex = run('GAME.enemies.length ? GAME.enemies[0].x : 0');
  run('__t(15);');
  check('enemies do not move while the world waits', run('GAME.enemies.length ? GAME.enemies[0].x : 0') === ex);
  // P1 Escape closes P1 menu only, no pause screen
  run('just[__keys.binds.pause] = true; __t(1); just[__keys.binds.pause] = false;');
  check('P1 Escape closes only P1 armaments', run('!GAME.player.menu && GAME.p2.menu === "build" && GAME.mode === "play"'));
  check('world runs again with P2 still browsing', run('GAME.__hold === false'));
  // P1 opens again; P2 closes own with Numpad0; P1 stays
  run('just[__keys.binds.build] = true; __t(1); just[__keys.binds.build] = false;');
  run('just[__keys.binds2.build] = true; __t(1); just[__keys.binds2.build] = false;');
  check('P2 closes own armaments without closing P1', run('!GAME.p2.menu && GAME.player.menu === "build" && GAME.mode === "play"'));
  run('just[__keys.binds.build] = true; __t(1); just[__keys.binds.build] = false;');
  check('P1 closes own armaments', run('!GAME.player.menu && !GAME.p2.menu && GAME.mode === "play"'));
  // P1 Escape with no menu open still opens the shared pause
  run('just[__keys.binds.pause] = true; __t(1); just[__keys.binds.pause] = false;');
  check('P1 Escape still opens the pause screen', run('GAME.mode === "paused"'));
  run('just[__keys.binds.pause] = true; __t(1); just[__keys.binds.pause] = false;');
  check('the pause screen closes again', run('GAME.mode === "play"'));
  check('menuWho is back to Player 1', run('__party.menuWho === 0 || __party.menuWho === 1'));
  check('no errors after menu checks', run('__cooprepair.errors().length === 0'), run('__cooprepair.errors()'));
}

// solo menus keep the classic pause
section('single player armaments screen is unchanged');
{
  const A = boot(); const run = A.run;
  run('__journal.disabled = true; (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = "play"; Math.random = r; })(); __t(2);');
  check('one knight only', run('!GAME.p2 && __party.count(GAME) === 1'));
  run('just[__keys.binds.build] = true; __t(1); just[__keys.binds.build] = false;');
  check('solo Tab opens the classic armaments screen', run('GAME.mode === "build" && !GAME.player.menu'));
  const x = run('GAME.player.x');
  run('keys.KeyD = true; __t(20); keys.KeyD = false;');
  check('solo armaments screen pauses the world', run('GAME.player.x') === x);
  run('just[__keys.binds.build] = true; __t(1); just[__keys.binds.build] = false;');
  check('solo Tab closes it', run('GAME.mode === "play"'));
  check('solo equip still works from the classic screen', (() => {
    run('just[__keys.binds.build] = true; __t(1); just[__keys.binds.build] = false;');
    run('just.ArrowRight = true; __t(1); just.ArrowRight = false; just.ArrowRight = true; __t(1); just.ArrowRight = false; just.ArrowRight = true; __t(1); just.ArrowRight = false;');
    const want = run('GAME.run.inventory.filter(i => i.kind === "weapon")[1] && GAME.run.inventory.filter(i => i.kind === "weapon")[1].name');
    run('GAME.buildScroll = {}; __t(1);');
    run('just.Digit2 = true; __t(1); just.Digit2 = false;');
    return !want || run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.name') === want;
  })());
  check('solo: no errors', run('__cooprepair.errors().length === 0'), run('__cooprepair.errors()'));
}

module.exports = { check, twoPlayers, boot };

// ============================================================ 2. events
section('events bring the whole party in and give the main level back untouched');
const EVENTS = [
  { id: 'hellwarden', exit: '__hell.leave()', fresh: true },     // hell wakes the knight on a fresh level 3
  { id: 'hoarddragon', exit: '__dragon.leave()' },
  { id: 'bride1', exit: '__bride.leave()' },
  { id: 'blackbeard', exit: '__pirates.leave()' },
  { id: 'concert', exit: '__secret.leave()' },
  { id: 'aquaman', exit: '__sea.leave()' }
];
for (const ev of EVENTS) {
  const id = ev.id;
  const A = boot(); const run = A.run;
  let r;
  try {
    r = run(`(function () {
      __journal.disabled = true;
      const rnd = Math.random; Math.random = () => 0.9;
      startNewGame(); GAME.mode = 'play';
      Math.random = rnd;
      __party.add(2);
      loadLevel(2, true);
      __t(4);
      GAME.player.x = 420; GAME.player.y = 260; GAME.p2.x = 470; GAME.p2.y = 260;
      GAME.player.safeX = 420; GAME.p2.safeX = 470;
      __t(1);
      const mainLv = GAME.level;
      const before = GAME.enemies.slice();
      const snap = before.map(e => e.type + '|' + Math.round(e.x) + '|' + Math.round(e.y) + '|' + Math.round(e.hp));
      const out = {};
      Math.random = () => 0.9;
      try { out.ok = __dev.trigger('${id}') !== false; } catch (e) { out.trigErr = String(e && e.message || e); }
      out.t1 = 1; __t(40);
      out.inEvent = GAME.level !== mainLv;
      out.lvName = GAME.level && GAME.level.def ? GAME.level.def.name : '';
      out.p2Alive = !!(GAME.p2 && !GAME.p2.dead);
      out.p2Near = GAME.p2 ? Math.round(GAME.p2.x - GAME.player.x) : null;
      out.p2Y = GAME.p2 ? Math.round(GAME.p2.y - GAME.player.y) : null;
      const live = GAME.enemies.filter(e => e && !e.dead);
      out.mainLeaked = live.filter(e => before.indexOf(e) >= 0).length;
      out.evEnemies = live.length;
      out.mainMoved = before.filter(e => snap.indexOf(e.type + '|' + Math.round(e.x) + '|' + Math.round(e.y) + '|' + Math.round(e.hp)) < 0).length;
      // P2 presses interact inside the event (must not throw, must stay in the event)
      try { just[__keys.binds2.interact] = true; __t(1); just[__keys.binds2.interact] = false; } catch (e) { out.intErr = String(e && e.message || e); }
      out.stillEvent = GAME.level !== mainLv;
      out.p2Near2 = GAME.p2 ? Math.round(GAME.p2.x - GAME.player.x) : null;
      // leave the event
      const r2 = Math.random; Math.random = () => 0.9;
      try { ${ev.exit}; } catch (e) { out.exitErr = String(e && e.message || e); }
      __t(6);
      Math.random = r2;
      out.backLevel = GAME.level === mainLv;
      out.fresh = !out.backLevel && GAME.levelIndex === 2 && GAME.level && GAME.level.def && !GAME.level.__hvEvent;
      out.lvAfter = GAME.level && GAME.level.def ? GAME.level.def.name : '';
      out.backIndex = GAME.levelIndex;
      const now = GAME.enemies.slice();
      out.before = before.length;
      out.after = now.length;
      out.dupes = now.length - new Set(now).size;
      const twin = (a, b) => a === b || (a && b && a.type === b.type && Math.abs(a.x - b.x) <= 8 && Math.abs(a.y - b.y) <= 8 && Math.round(a.hp) === Math.round(b.hp));
      out.lost = before.filter(e => !now.some(n => twin(e, n))).length;
      out.extra = now.filter(n => !before.some(e => twin(e, n))).length;
      out.sameObjs = now.filter(e => before.indexOf(e) >= 0).length;
      out.p1x = Math.round(GAME.player.x); out.p2x = Math.round(GAME.p2.x);
      out.p1Back = out.p1x === 420;
      out.p2Back = out.p2x === 470;
      out.p2BackAlive = !!(GAME.p2 && !GAME.p2.dead);
      out.projectiles = GAME.projectiles.length;
      out.mode = GAME.mode;
      out.errs = __cooprepair.errors();
      return out;
    })()`);
  } catch (e) { r = { thrown: String(e && e.message || e) }; }
  const inside = r.ok && r.inEvent && r.p2Alive && Math.abs(r.p2Near) <= 60 && r.mainLeaked === 0 && r.mainMoved === 0 && r.stillEvent;
  const back = ev.fresh
    ? (r.fresh && r.dupes === 0 && r.after === 43 && r.p2BackAlive && r.backIndex === 2)
    : (r.backLevel && r.backIndex === 2 && r.dupes === 0 && r.lost === 0 && r.extra === 0 && r.sameObjs === r.before && r.p2Back && r.p2BackAlive && r.p1Back);
  const clean = r.projectiles === 0 && r.mode === 'play' && !r.exitErr && !r.intErr && !(r.errs && r.errs.length) && !r.thrown;
  check('event ' + id + ' (' + (r.lvName || '?') + '): party inside, campaign enemies out, ' + (ev.fresh ? 'fresh campaign level on exit' : 'exact restore on exit'), inside && back && clean, r);
}

// ============================================================ 3. P2 exits
section('Player 2 can take an event exit with their own interact key');
{
  // sea lift (aquaman): gate + interact; the acting knight stands at the gate
  const A = boot(); const run = A.run;
  const r = run(`(function () {
    __journal.disabled = true;
    (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })();
    __party.add(2); loadLevel(2, true); __t(4);
    GAME.player.x = 400; GAME.p2.x = 450; __t(1);
    const mainLv = GAME.level; const before = GAME.enemies.slice();
    const out = {};
    Math.random = () => 0.9;
    __dev.trigger('aquaman'); __t(30);
    out.inEvent = GAME.level !== mainLv;
    out.gate = !!(GAME.level && GAME.level.gate);
    GAME.level.gateOpen = true;
    GAME.p2.x = GAME.level.gate.x - GAME.p2.w / 2;
    GAME.p2.y = Math.min(GAME.player.y, (GAME.level.groundY || 999) - GAME.p2.h - 2);
    GAME.p2.vx = 0; GAME.p2.vy = 0;
    out.p2AtGate = Math.round(Math.abs(GAME.level.gate.x - (GAME.p2.x + GAME.p2.w / 2))) < 40;
    just[__keys.binds2.interact] = true; __t(1); just[__keys.binds2.interact] = false;
    __t(4);
    out.exited = GAME.level === mainLv;
    out.en = GAME.enemies.length; out.before = before.length;
    out.p2x = Math.round(GAME.p2.x); out.p1x = Math.round(GAME.player.x);
    out.p2Back = Math.abs(GAME.p2.x - 450) <= 30; out.p1Back = Math.abs(GAME.player.x - 400) <= 30;
    out.errs = __cooprepair.errors();
    return out;
  })()`);
  check('P2 at the exit portal with own interact key ends the event for both', r.exited && r.inEvent && r.p2Back && r.p1Back && r.en === r.before && (!r.errs || !r.errs.length), r);
}
{
  // hidden room (mirror): P2 walks to the room exit and presses interact
  const A = boot(); const run = A.run;
  const r = run(`(function () {
    __journal.disabled = true;
    (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })();
    __party.add(2); loadLevel(2, true); __t(4);
    GAME.player.x = 400; GAME.p2.x = 450; __t(1);
    const mainLv = GAME.level;
    const out = {};
    Math.random = () => 0.9;
    __dev.trigger('mirror'); __t(30);
    out.inRoom = GAME.level !== mainLv;
    out.p2Near = Math.round(GAME.p2.x - GAME.player.x);
    GAME.p2.x = 60; GAME.p2.y = GAME.player.y; GAME.p2.vx = 0; GAME.p2.vy = 0;
    just[__keys.binds2.interact] = true; __t(1); just[__keys.binds2.interact] = false;
    __t(4);
    out.exited = GAME.level === mainLv;
    out.p2x = Math.round(GAME.p2.x); out.p1x = Math.round(GAME.player.x);
    out.p2Back = Math.abs(GAME.p2.x - 450) <= 30; out.p1Back = Math.abs(GAME.player.x - 400) <= 30;
    out.p1Outside = GAME.player.x > 100 && GAME.player.x < 3000;
    out.errs = __cooprepair.errors();
    return out;
  })()`);
  check('P2 opens the hidden room exit door with own interact key', r.inRoom && r.exited && r.p2Back && r.p1Outside && (!r.errs || !r.errs.length), r);
}

// ============================================================ 4. death
section('death and the shared level reset');
{
  const A = twoPlayers(); const run = A.run;
  // one dies: the other keeps playing
  run('GAME.player.iframes = 0; damagePlayer(GAME, 999, 0, GAME.player); __t(2);');
  check('one knight down: the other still plays', run('GAME.player.dead === true && GAME.p2.dead === false && GAME.mode === "play"'));
  check('the living knight can still move', (() => {
    const x = run('GAME.p2.x');
    run('keys.ArrowRight = true; __t(20); keys.ArrowRight = false;');
    return run('GAME.p2.x') > x + 6;
  })());
  // P2 revives P1 by standing beside them
  run('GAME.p2.x = GAME.player.x + 4; GAME.p2.y = GAME.player.y; __t(200);');
  check('the living knight brings the fallen one back', run('GAME.player.dead === false && GAME.mode === "play"'));
}
{
  // both die in the same frame: one dead screen, reset on any knight's confirm
  const A = boot(); const run = A.run;
  run(`__journal.disabled = true; (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })(); __party.add(2); loadLevel(2, true); __t(6);
    GAME.player.x = 300; GAME.p2.x = 340; __t(2);
    window.__before = { lv: GAME.levelIndex, en: GAME.enemies.length, p1: Math.round(GAME.player.x), p2: Math.round(GAME.p2.x), deaths: GAME.deaths || 0, lvRef: GAME.level };
    GAME.projectiles.push({ x: 10, y: 10, vx: 0, vy: 0, r: 3, kind: 'arrow', team: 'enemy', life: 5, dead: false });
    const r0 = Math.random; Math.random = () => 0.9;
    GAME.player.hp = 1; GAME.p2.hp = 1; GAME.player.iframes = 0; GAME.p2.iframes = 0;
    damagePlayer(GAME, 999, 0, GAME.player); damagePlayer(GAME, 999, 0, GAME.p2);
    Math.random = r0;
    __t(80);`);
  check('both down: dead screen, no event hijack', run('GAME.mode === "dead" && GAME.deadT > 1.0'), [run('GAME.mode'), +run('GAME.deadT').toFixed(2)]);
  check('the dead screen is still up after a second', run('GAME.mode === "dead"'));
  // P2 only uses their own confirm key
  run('just[__keys.binds2.jump] = true; __t(1); just[__keys.binds2.jump] = false; __t(4);');
  check('P2 confirm rises the whole party', run('GAME.mode === "play"'), run('GAME.mode'));
  const after = run('({ lv: GAME.levelIndex, en: GAME.enemies.length, p1: Math.round(GAME.player.x), p2: Math.round(GAME.p2.x), d1: GAME.player.dead, d2: GAME.p2.dead, deaths: GAME.deaths, pr: GAME.projectiles.length, c: GAME.corpses.map(c => ({ o: c.owner, l: c.level })), lvNew: GAME.level !== window.__before.lvRef })');
  const before = run('__before');
  check('reset lands on level 1 with its own fresh spawn', after.lv === 0 && after.p1 === 44 && after.p2 === 66, after);
  check('reset rebuilds the level enemies cleanly', after.lvNew && after.en === 24, after);
  check('reset clears projectiles and puts both knights back on their feet', after.pr === 0 && after.d1 === false && after.d2 === false);
  check('one death record and one corpse per knight', after.deaths === before.deaths + 1 && after.c.length === 2 && after.c[0].o === 1 && after.c[1].o === 2, [after.deaths, before.deaths, after.c]);
  check('the knights keep their own packs after the rise', run('!!GAME.run && !!GAME.p2.run && GAME.player.run !== GAME.p2.run'));
  // pressing confirm again does not reset twice
  run('just.Enter = true; __t(3); just.Enter = false; __t(2);');
  check('a second confirm does not reset again', run('GAME.deaths') === after.deaths, [run('GAME.deaths'), after.deaths]);
  check('no errors after the reset', run('__cooprepair.errors().length === 0'), run('__cooprepair.errors()'));
}
{
  // deaths a frame apart do not double-reset either
  const A = boot(); const run = A.run;
  run(`__journal.disabled = true; (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })(); __party.add(2); loadLevel(1, true); __t(6);`);
  run('(function () { const r = Math.random; Math.random = () => 0.9; GAME.player.hp = 1; GAME.player.iframes = 0; damagePlayer(GAME, 999, 0, GAME.player); __t(1); GAME.p2.hp = 1; GAME.p2.iframes = 0; damagePlayer(GAME, 999, 0, GAME.p2); Math.random = r; })(); __t(3);');
  check('deaths a frame apart: one dead screen', run('GAME.mode === "dead"'));
  const d0 = run('GAME.deaths');
  run('__t(60); just.Enter = true; __t(2); just.Enter = false; __t(2);');
  check('one shared reset only', run('GAME.deaths') === d0 && run('GAME.corpses.filter(c => c.level === 1).length') === 2, [run('GAME.deaths'), d0, run('GAME.corpses.length')]);
  check('both knights play again', run('GAME.mode === "play" && !GAME.player.dead && !GAME.p2.dead && Math.abs(GAME.player.x - 44) <= 2 && Math.abs(GAME.p2.x - 66) <= 2'), [run('GAME.mode'), run('GAME.player.x'), run('GAME.p2.x')]);
}
{
  // deaths inside an event level follow the event's own rule, never a stray reset
  const A = boot(); const run = A.run;
  const r = run(`(function () {
    __journal.disabled = true;
    (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })();
    __party.add(2); loadLevel(2, true); __t(4);
    const mainLv = GAME.level; const before = GAME.enemies.slice();
    const out = {};
    Math.random = () => 0.9;
    __dev.trigger('hellwarden'); __t(30);
    out.inEvent = GAME.level !== mainLv;
    GAME.player.hp = 1; GAME.p2.hp = 1; GAME.player.iframes = 0; GAME.p2.iframes = 0;
    const r0 = Math.random; Math.random = () => 0.9;
    damagePlayer(GAME, 999, 0, GAME.player); damagePlayer(GAME, 999, 0, GAME.p2);
    Math.random = r0;
    __t(75);
    out.mode = GAME.mode;
    if (GAME.mode === 'dead') { just.Enter = true; __t(2); just.Enter = false; }
    __t(6);
    out.afterMode = GAME.mode;
    out.errs = __cooprepair.errors();
    return out;
  })()`);
  check('both falling inside hell returns to play without a stuck screen', r.inEvent && (r.mode === 'play' || r.afterMode === 'play') && (!r.errs || !r.errs.length), r);
}

// ============================================================ 5. single player
section('single player events still work alone');
{
  const A = boot(); const run = A.run;
  const r = run(`(function () {
    __journal.disabled = true;
    (function () { const r = Math.random; Math.random = () => 0.9; startNewGame(); GAME.mode = 'play'; Math.random = r; })();
    loadLevel(2, true); __t(4);
    const mainLv = GAME.level; const before = GAME.enemies.slice();
    const snap = GAME.enemies.map(e => e.type + '|' + Math.round(e.x) + '|' + Math.round(e.y));
    const out = {};
    Math.random = () => 0.9;
    __dev.trigger('hoarddragon'); __t(40);
    out.inEvent = GAME.level !== mainLv;
    out.leak = GAME.enemies.filter(e => before.indexOf(e) >= 0).length;
    __dragon.leave(); __t(5);
    out.back = GAME.level === mainLv;
    out.en = GAME.enemies.length; out.before = before.length;
    out.same = GAME.enemies.filter(e => before.indexOf(e) >= 0).length;
    out.near = GAME.enemies.filter(n => before.some(e => e === n && Math.abs(n.x - e.x) <= 8 && Math.abs(n.y - e.y) <= 8)).length;
    out.errs = __cooprepair.errors();
    return out;
  })()`);
  check('solo event enters, suspends campaign enemies and restores them', r.inEvent && r.leak === 0 && r.back && r.en === r.before && r.same === r.before && r.near === r.before && (!r.errs || !r.errs.length), r);
}

section('every registered event takes the whole party in (outside the three top-down side missions)');
{
  let A = boot(); let run = A.run;
  run('__journal.disabled = true;');
  const ids = run('__dev.events.filter(e => e.kind === "EVENT" || e.kind === "BOSS").map(e => e.id)');
  const skip = { hawaiian: 1, gymleader: 1, champion: 1 };
  const bad = [];
  for (const id of ids) {
    if (skip[id]) continue;
    if (!run) { A = boot(); run = A.run; run('__journal.disabled = true;'); }
    let r = run(`(function () {
      try {
        const rnd = Math.random; Math.random = () => 0.9;
        if (GAME.devTest) { try { __dev.exit(); } catch (e) { /* already gone */ } }
        if (GAME.run) __coopMenus.closeAll(GAME);
        startNewGame(); GAME.mode = 'play';
        Math.random = rnd;
        __party.add(2); loadLevel(2, true); __t(3);
        GAME.player.x = 300; GAME.p2.x = 340; __t(1);
        const mainLv = GAME.level; const before = GAME.enemies.slice();
        const o = {};
        Math.random = () => 0.9;
        o.ok = __dev.trigger('${id}') !== false;
        __t(12);
        const lvl = GAME.level;
        o.inEvent = lvl !== mainLv;
        o.p2 = GAME.p2 ? Math.round(GAME.p2.x - GAME.player.x) : null;
        o.p2alive = !!(GAME.p2 && !GAME.p2.dead);
        o.leak = o.inEvent ? before.filter(e => GAME.enemies.indexOf(e) >= 0).length : 0;
        o.p2moved = GAME.p2 ? Math.abs(GAME.p2.x - 340) > 2 : false;
        o.errs = __cooprepair.errors().length;
        return o;
      } catch (e) { return { thrown: String(e && e.message || e) }; }
    })()`);
    if (r.thrown) { run = null; }        // a shared test page can carry stale module state: start clean next time
    // a level-swap event must bring the mate in beside Player 1; an in-level
    // event (the carrier, the giant, the bard...) stays in the same room
    const good = r.ok && r.p2alive && !r.errs && !r.thrown && (r.inEvent ? (Math.abs(r.p2) <= 80 && r.leak === 0) : true);
    if (!good) bad.push([id, r]);
  }
  check('every event keeps the party together with no campaign enemy leaking in (' + (ids.length - Object.keys(skip).length) + ' events)', bad.length === 0, bad);
}

console.log('\n' + (fail ? 'FAILED ' + fail + ' CHECK(S) (' + pass + ' ok)' : 'ALL CO-OP REPAIR CHECKS PASSED (' + pass + ')'));
process.exit(fail ? 1 : 0);
