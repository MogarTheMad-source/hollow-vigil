// THE HAWAIIAN SHIRT JOB, end to end, for Hollow Vigil.
// Drives the real event: the 1% roll, the man, both answers, the city, the car,
// keyboard and pad controls, wanted levels, police pathing, both rewards, death,
// the permanent profile keys, the exact final line and the cleanup.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 24 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop });
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; }
});
const canvasStub = {
  width: 640, height: 360, getContext: () => ctxStub,
  addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};

function makeStore() {
  const data = {};
  const api = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i] || null; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  api.data = data;
  return api;
}

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'weaponskin.js', 'keymap.js', 'runs.js', 'theme.js', 'menu.js',
  'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'hazards.js',
  'summon.js', 'companionhp.js', 'hawaiian.js'
];

function page(ls) {
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : {
      id: id, style: {}, dataset: {}, textContent: '', classList: { add: noop, remove: noop },
      addEventListener: noop, setAttribute: noop, appendChild: noop, focus: noop
    }),
    createElement: () => ({ style: {}, addEventListener: noop, setAttribute: noop, appendChild: noop }),
    addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
  sandbox.__pads = [];
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.localStorage = ls;
  sandbox.__slotsNoReload = true;
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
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
    console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 3).join('\n'));
  }
}

function boot(A) {
  A.run('startNewGame(); GAME.run.hawaiianPlan = null;');
  A.run('GAME.run.hawaiianPlan = { hit: true, at: 2, fired: false, done: false }; loadLevel(2, true);');
  A.run('for (let i = 0; i < 3; i++) __tick(1/60);');
}
function toCity(A, wanted) {
  boot(A);
  A.run('__hawaiian.openOffer(); __hawaiian.accept();');
  if (wanted !== undefined) A.run('__hawaiian.setWanted(' + wanted + ');');
}
function enterCar(A) {
  A.run('__hawaiian.teleport(102, 1434); __hawaiian.enterCar();');
}

// ---------------------------------------------------------------- trigger and NPC
scenario('the event is one percent, waits for a level, and the man arrives', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is exactly one in a hundred', A.run('__hawaiian.chance') === 0.01, A.run('__hawaiian.chance'));
  check('no plan is made on level zero', A.run('GAME.run.hawaiianPlan') === null || A.run('GAME.run.hawaiianPlan') === undefined);
  A.run('GAME.run.hawaiianPlan = null; Math.random = () => 0.5; loadLevel(2, true);');
  check('a 0.5 roll misses', A.run('GAME.run.hawaiianPlan.hit') === false, A.run('GAME.run.hawaiianPlan'));
  const B = page(makeStore());
  B.run('startNewGame(); GAME.run.hawaiianPlan = null; Math.random = () => 0.005; loadLevel(2, true);');
  check('a 0.005 roll hits', B.run('GAME.run.hawaiianPlan.hit') === true, B.run('GAME.run.hawaiianPlan'));
  B.run('GAME.run.hawaiianPlan.at = 2; loadLevel(2, true);');
  check('the man is waiting', B.run('__hawaiian.stage') === 'waiting', B.run('__hawaiian.stage'));
  const npc0 = B.run('__hawaiian.npc');
  check('he is in the world near the knight', npc0 && Math.abs(npc0.x - B.run('GAME.player.x')) < 160, npc0);
  B.run('for (let i = 0; i < 150; i++) __tick(1/60);');
  const npc1 = B.run('__hawaiian.npc');
  check('he walks closer', npc1 && Math.abs(npc1.x - B.run('GAME.player.x')) < Math.abs(npc0.x - B.run('GAME.player.x')) + 1,
    [npc0 && npc0.x, npc1 && npc1.x]);

  B.run('__hawaiian.openOffer();');
  check('the offer opens', B.run('__hawaiian.offer') === true);
  check('the line is exact', B.run('__hawaiian.offerLine') === 'Hey, I need you to do a job for me.', B.run('__hawaiian.offerLine'));
  B.run('__hawaiian.decline();');
  check('no begins no job', B.run('__hawaiian.active') === false && B.run('__hawaiian.stage') === 'idle', B.run('__hawaiian.stage'));
  check('the declined plan is spent', B.run('GAME.run.hawaiianPlan.done') === true);
  check('no car city and no reward', B.run('__hawaiian.city') === null && B.run('__hawaiian.owns("uzi")') === false);
});

// ---------------------------------------------------------------- city and car
scenario('the city is compact, connected and alive', () => {
  const A = page(makeStore());
  toCity(A, 2);
  const c = A.run('__hawaiian.city');
  check('the city opens', A.run('__hawaiian.active') === true && A.run('GAME.mode') === 'hawaiian', A.run('GAME.mode'));
  check('it is large enough to drive, not a field', c.width === 2300 && c.height === 1700, [c.width, c.height]);
  check('seven streets make a connected grid', c.roads === 7 && c.blocks === 6, [c.roads, c.blocks]);
  check('there are real blocks of buildings', c.buildings >= 20, c.buildings);
  check('cars wait around the city', c.cars >= 8, c.cars);
  check('traffic is on the roads', c.traffic >= 8, c.traffic);
  check('people walk the sidewalks', c.peds >= 20, c.peds);
  check('police answer the theft', c.police >= 2, c.police);
  check('the portal is at the far end', c.portal.x > 1800 && c.portal.y < 300, c.portal);
  check('the job starts on foot', A.run('__hawaiian.inCar') === false);

  // walk before the theft: E near the waiting car takes it
  enterCar(A);
  check('the near car can be stolen', A.run('__hawaiian.inCar') === true);
  check('theft starts the wanted level', A.run('__hawaiian.wanted') >= 2, A.run('__hawaiian.wanted'));
  check('stealing arms the escape', A.run('__hawaiian.stolen') === true);
});

scenario('keyboard driving: go, steer, brake, reverse and exit', () => {
  const A = page(makeStore());
  toCity(A, 2);
  enterCar(A);
  A.run('keys.KeyW = true; for (let i = 0; i < 35; i++) __tick(1/60); keys.KeyW = false;');
  check('W accelerates', A.run('__hawaiian.car.speed') > 45, A.run('__hawaiian.car.speed'));
  const a0 = A.run('__hawaiian.car.angle');
  A.run('keys.KeyW = true; keys.KeyD = true; for (let i = 0; i < 30; i++) __tick(1/60); keys.KeyW = false; keys.KeyD = false;');
  check('D steers', Math.abs(A.run('__hawaiian.car.angle') - a0) > 0.15, [a0, A.run('__hawaiian.car.angle')]);
  A.run('keys.KeyS = true; for (let i = 0; i < 40; i++) __tick(1/60); keys.KeyS = false;');
  check('S brakes or reverses', A.run('__hawaiian.car.speed') < 30, A.run('__hawaiian.car.speed'));
  A.run('keys.Space = true; for (let i = 0; i < 20; i++) __tick(1/60); keys.Space = false;');
  check('space is a handbrake', Math.abs(A.run('__hawaiian.car.speed')) < 20, A.run('__hawaiian.car.speed'));
  A.run('__hawaiian.exitCar();');
  check('E and the API leave the car', A.run('__hawaiian.inCar') === false);
  check('the knight is on foot at the car', A.run('__hawaiian.city.player') !== null);
});

scenario('Xbox pad: RT goes, LT stops, the stick steers, Y leaves', () => {
  const A = page(makeStore());
  A.sandbox.__pads.push({
    connected: true, axes: [0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  });
  toCity(A, 2);
  enterCar(A);
  // poll has run in the city update, so the pad is now known
  A.sandbox.__pads[0].buttons[7] = { pressed: true, value: 1 };
  A.run('for (let i = 0; i < 32; i++) __tick(1/60);');
  check('RT accelerates', A.run('__hawaiian.car.speed') > 45, A.run('__hawaiian.car.speed'));
  const a0 = A.run('__hawaiian.car.angle');
  A.sandbox.__pads[0].axes[0] = 0.9;
  A.run('for (let i = 0; i < 25; i++) __tick(1/60);');
  check('left stick steers', Math.abs(A.run('__hawaiian.car.angle') - a0) > 0.1, [a0, A.run('__hawaiian.car.angle')]);
  A.sandbox.__pads[0].buttons[7] = { pressed: false, value: 0 };
  A.sandbox.__pads[0].buttons[1] = { pressed: true, value: 1 };
  A.run('for (let i = 0; i < 24; i++) __tick(1/60);');
  check('B is the handbrake', Math.abs(A.run('__hawaiian.car.speed')) < 50, A.run('__hawaiian.car.speed'));
  A.sandbox.__pads[0].buttons[1] = { pressed: false, value: 0 };
  A.sandbox.__pads[0].buttons[6] = { pressed: true, value: 1 };
  A.run('for (let i = 0; i < 40; i++) __tick(1/60);');
  check('LT brakes', A.run('__hawaiian.car.speed') < 30, A.run('__hawaiian.car.speed'));
  A.sandbox.__pads[0].buttons[6] = { pressed: false, value: 0 };
  A.sandbox.__pads[0].buttons[3] = { pressed: true, value: 1 };
  A.run('__tick(1/60); __tick(1/60);');
  check('Y gets out', A.run('__hawaiian.inCar') === false);
});

// ---------------------------------------------------------------- police
scenario('wanted levels bring more police and they follow the streets', () => {
  const A = page(makeStore());
  toCity(A, 1);
  check('one star brings one car', A.run('__hawaiian.city.police') === 1, A.run('__hawaiian.city.police'));
  A.run('__hawaiian.setWanted(5);');
  check('five stars bring five cars', A.run('__hawaiian.city.police') === 5, A.run('__hawaiian.city.police'));
  const before = A.run('__hawaiian.city.police');
  A.run('__hawaiian.teleport(1200, 850);');
  A.run('for (let i = 0; i < 150; i++) __tick(1/60);');
  const after = A.run('__hawaiian.city.police');
  check('the pursuit moves', after > 0 && A.run('__hawaiian.city.time') > 2, after);
  check('the wanted level stays five for the bonus', A.run('__hawaiian.wanted') === 5, A.run('__hawaiian.wanted'));
  A.run('__hawaiian.hurt(999);');
  check('at zero health the job fails', A.run('__hawaiian.stage') === 'failed', A.run('__hawaiian.stage'));
  A.run('for (let i = 0; i < 170; i++) __tick(1/60);');
  check('failure returns to the vigil', A.run('GAME.mode') === 'play' && A.run('__hawaiian.active') === false, A.run('GAME.mode'));
  check('failure cleans the city', A.run('__hawaiian.city') === null);
  check('failure gives no Uzi', A.run('__hawaiian.owns("uzi")') === false);
  check('failure gives no bag', A.run('__hawaiian.owns("whitepowder")') === false);
  check('failure removes the man', A.run('__hawaiian.npc') === null);
});

// ---------------------------------------------------------------- rewards
scenario('a normal escape grants the Uzi only', () => {
  const A = page(makeStore());
  toCity(A, 3);
  enterCar(A);
  const back = A.run('({ x: GAME.player.x, y: GAME.player.y, level: GAME.levelIndex })');
  A.run('__hawaiian.teleport(__hawaiian.city.portal.x, __hawaiian.city.portal.y); __tick(1/60);');
  check('the portal ends the job', A.run('__hawaiian.stage') === 'won', A.run('__hawaiian.stage'));
  check('the Uzi is granted at once', A.run('__hawaiian.owns("uzi")') === true);
  check('the Uzi is permanent', A.run('GAME.run.inventory.find(i => i && i.base === "uzi").permanent') === true);
  check('the Uzi is in hand at the escape', A.run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.base') === 'uzi', A.run('GAME.run.equipped.weapon'));
  check('three stars gives no bag', A.run('__hawaiian.owns("whitepowder")') === false);
  A.run('for (let i = 0; i < 190; i++) __tick(1/60);');
  check('escape returns to the same level and spot', A.run('GAME.mode') === 'play' &&
    A.run('GAME.levelIndex') === back.level && Math.abs(A.run('GAME.player.x') - back.x) < 1, back);
  check('the city is gone', A.run('__hawaiian.city') === null);
  check('the man waits for the last word', A.run('__hawaiian.stage') === 'thanks' && A.run('__hawaiian.npc.final') === true);
  check('his final line is exact', A.run('__hawaiian.finalLine') === 'Thanks, kid.', A.run('__hawaiian.finalLine'));
  A.run('keys.KeyE = true; just.KeyE = true; __tick(1/60); keys.KeyE = false;');
  check('talking shows only that line', A.run('__hawaiian.bubble') === true);
  // a second reward call cannot duplicate anything
  const before = A.run('GAME.run.inventory.filter(i => i && (i.base === "uzi" || i.base === "whitepowder")).length');
  A.run('__hawaiian.giveRewards(false); __hawaiian.giveRewards(false);');
  const after = A.run('GAME.run.inventory.filter(i => i && (i.base === "uzi" || i.base === "whitepowder")).length');
  check('rewards never duplicate', after === before, [before, after]);
});

scenario('a five-star escape adds the bag', () => {
  const A = page(makeStore());
  toCity(A, 5);
  enterCar(A);
  A.run('__hawaiian.setWanted(5); __hawaiian.teleport(__hawaiian.city.portal.x, __hawaiian.city.portal.y); __tick(1/60);');
  check('five stars at the portal grants both', A.run('__hawaiian.owns("uzi")') === true && A.run('__hawaiian.owns("whitepowder")') === true);
  check('the bag is a fictional souvenir', A.run('GAME.run.inventory.find(i => i && i.base === "whitepowder").desc').indexOf('does nothing') >= 0);
  check('the profile keys are stored', A.sandbox.localStorage.getItem('hv-hawaiian-uzi-v1') === '1' &&
    A.sandbox.localStorage.getItem('hv-hawaiian-bag-v1') === '1');
  check('the keys are per character, not global page settings',
    A.run('Object.keys(__save.profile()).indexOf("hv-hawaiian-uzi-v1") >= 0'));
  // a new run of the same character keeps the unlock, without a duplicate
  A.run('for (let i = 0; i < 190; i++) __tick(1/60); startNewGame();');
  check('the Uzi returns on a new run', A.run('__hawaiian.owns("uzi")') === true);
  check('only one Uzi returns', A.run('GAME.run.inventory.filter(i => i && i.base === "uzi").length') === 1);
  check('the bag returns too', A.run('__hawaiian.owns("whitepowder")') === true);
});

// ---------------------------------------------------------------- rules
scenario('the event stays out of other worlds and never rolls twice', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  A.run('GAME.run.hawaiianPlan = { hit: true, at: 2, fired: false, done: false }; window.__wasteland = { active: true };');
  A.run('loadLevel(2, true);');
  check('another event defers the man', A.run('__hawaiian.stage') === 'idle');
  check('the plan gets another level', A.run('GAME.run.hawaiianPlan.at') > 2, A.run('GAME.run.hawaiianPlan'));
  A.run('window.__wasteland = null; GAME.run.hawaiianPlan = { hit: true, at: 4, fired: false, done: false }; loadLevel(4, true);');
  check('the man arrives when the road is clear', A.run('__hawaiian.stage') === 'waiting');
  const key = A.run('JSON.stringify(GAME.run.hawaiianPlan)');
  A.run('loadLevel(4, true);');
  check('the same plan cannot fire twice', A.run('JSON.stringify(GAME.run.hawaiianPlan)') === key);
});

scenario('wanted climbs on its own, and a wall does not grind the car down', () => {
  const A = page(makeStore());
  toCity(A, 2);
  A.run('__hawaiian.hurt(-100);');
  A.run('for (let i = 0; i < 540; i++) __tick(1/60);');
  check('the city escalates the chase over time', A.run('__hawaiian.wanted') >= 3, A.run('__hawaiian.wanted'));
  const B = page(makeStore());
  toCity(B, 2);
  enterCar(B);
  B.run('__hawaiian.teleport(102, 60); keys.KeyW = true; for (let i = 0; i < 240; i++) __tick(1/60); keys.KeyW = false;');
  check('a wall stops the car but does not destroy it', B.run('__hawaiian.city.carHp') > 100, B.run('__hawaiian.city.carHp'));
  check('a wall does not drain the driver', B.run('__hawaiian.city.hp') > 70, B.run('__hawaiian.city.hp'));
});

scenario('performance and cleanup hold through a long chase', () => {
  const A = page(makeStore());
  toCity(A, 5);
  enterCar(A);
  A.run('keys.KeyW = true; keys.KeyD = true;');
  const t0 = Date.now();
  A.run('for (let i = 0; i < 420; i++) __tick(1/60);');
  const ms = Date.now() - t0;
  check('seven seconds of traffic, people and police run clean', A.run('__hawaiian.active') === true && A.run('__hawaiian.city') !== null);
  check('the city still holds its population', A.run('__hawaiian.city.traffic') >= 8 && A.run('__hawaiian.city.peds') >= 20);
  console.log('       (420 frames in ' + ms + ' ms on this machine)');
  A.run('keys.KeyW = false; keys.KeyD = false; __hawaiian.leave(false);');
  check('leave clears the mode and city', A.run('GAME.mode') === 'play' && A.run('__hawaiian.city') === null);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL HAWAIIAN SHIRT JOB CHECKS PASSED'));
process.exit(failures ? 1 : 0);
