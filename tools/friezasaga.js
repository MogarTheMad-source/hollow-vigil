// Dragon Ball saga, Part 2 test for Hollow Vigil.
// Boots every game script, then checks the whole episode:
//   1. Part 2 is guaranteed after Part 1, but never in that same run,
//   2. the plan keeps for the next run when the level is missed,
//   3. the episode plays: the orb calls Frieza, Goku returns, the fight,
//      the second form, and both outcomes,
//   4. the win keeps the orb and earns Kamehameha for the save,
//   5. the loss takes the orb, gives nothing, and leaves Part 3 pending,
//   6. the outcome survives a new run and a reload, and never repeats.
// Run: node tools/friezasaga.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot(preset) {
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({ width: String(s).length * 6 });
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
    getElementById: id => (id === 'game' ? canvasStub : null),
    querySelector: () => null,
    addEventListener: noop,
    body: { dataset: {}, appendChild: noop, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const store = Object.assign({}, preset || {});
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: i => Object.keys(store)[i] || null
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'heaven.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'mimic.js', 'leprechaun.js',
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js',
    'godzilla.js', 'fish.js', 'wasteland.js', 'concert.js', 'poker.js', 'devroom.js', 'aquarium.js',
    'disco.js', 'fortune.js', 'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'bard.js',
    'dragonball.js', 'devmenu.js', 'eventdiag.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, store, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}

const page = boot();
const run = page.run;
run(`__journal.disabled = true;`);

console.log('\nTHE EVENT IS REGISTERED');
const reg = run(`(() => ({
  dev: __dev.events.map(e => e.id),
  panel: __evd.list.map(e => e.id),
  rows: __evd.list.length,
  chance: (__evd.list.find(e => e.id === 'frieza') || {}).chance,
  part1: (__evd.list.find(e => e.id === 'dragonball') || {}).chance,
  api: typeof __dragonball
}))()`);
check('the dev menu lists the event', reg.dev.indexOf('frieza') >= 0, reg.dev);
check('the diagnostic lists the event', reg.panel.indexOf('frieza') >= 0, reg.panel);
check('the diagnostic shows it as certain', reg.chance === 1, reg.chance);
check('Part 1 keeps its 1% chance', reg.part1 === 0.01, reg.part1);
check('the panel counts every event', reg.rows === 38, reg.rows);

console.log('\nTHE TRIGGER RULES');
const trigger = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  __dragonball.give();                                  // Part 1 ends this run
  const sameRun = { eligible: __dragonball.part2Eligible, plan: GAME.run.frieza || null, runs: __runs.count };
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const nextRun = { eligible: __dragonball.part2Eligible, plan: __dragonball.friezaPlan || null, runs: __runs.count };
  return { sameRun, nextRun };
})()`);
check('Part 1 does not arm Part 2 in its own run', trigger.sameRun.eligible === false, trigger.sameRun);
check('that run gets no plan', trigger.sameRun.plan === null, trigger.sameRun);
check('the next run makes it eligible', trigger.nextRun.eligible === true, trigger.nextRun);
check('the next run arms the plan', !!trigger.nextRun.plan && trigger.nextRun.plan.state === 'waiting', trigger.nextRun.plan);

console.log('\nGUARANTEED, NOT A CHANCE (300 RUNS)');
const rate = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  __dragonball.give();
  let waiting = 0, levels = {}, none = 0;
  for (let i = 0; i < 300; i++) {
    startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
    const p = GAME.run.frieza;
    if (p === 'waiting') waiting++; else none++;
    levels[GAME.run.friezaLevel] = 1;
  }
  return { waiting, none, levels: Object.keys(levels).length };
})()`);
check('every eligible run gets the event', rate.waiting === 300, rate);
check('it can land on many levels', rate.levels > 4, rate.levels);

console.log('\nA MISSED LEVEL KEEPS IT PENDING');
const missed = run(`(() => {
  const before = __dragonball.flags;
  const want = GAME.run.friezaLevel;
  loadLevel(Math.min(want + 1, 12), true);
  const after = { plan: GAME.run.frieza, pending: __dragonball.flags.part_2_pending };
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const again = { plan: GAME.run.frieza, level: GAME.run.friezaLevel };
  return { want, before: before.part_2_pending, after, again };
})()`);
check('leaving the level marks the plan missed', missed.after.plan === 'missed', missed.after);
check('the story stays pending', missed.after.pending === true, missed.after);
check('the next run tries again', missed.again.plan === 'waiting', missed.again);

console.log('\nTHE SITE, AND A BOSS IN THE WAY');
const blocked = run(`(() => {
  const site = __dragonball.placeFrieza();
  const p = GAME.player;
  p.x = site.x - p.w / 2;
  p.y = site.y - p.h;
  GAME.boss = { x: 400, y: 200, w: 30, h: 50, hp: 40, maxHp: 40, dead: false, state: 'idle', t: 0 };
  just.KeyE = true;
  update(1 / 60);
  const out = { site: !!site, active: __dragonball.active, mode: GAME.mode, taken: !!site.taken };
  GAME.boss = null;
  return out;
})()`);
check('the cold light is placed on the level', blocked.site === true);
check('a live boss blocks the trip', blocked.active === false, blocked);

console.log('\nTHE EPISODE PLAYS');
const play = run(`(() => {
  const site = GAME.level.friezaSite;
  const siteX = site.x;
  const homeName = GAME.level.def.name;
  const p = GAME.player;
  p.x = site.x - p.w / 2;
  p.y = site.y - p.h - 1;
  just.KeyE = true;
  update(1 / 60);
  const entered = __dragonball.active;
  const intro = { stage: __dragonball.friezaStage, panel: __dragonball.plot.panel, text: __dragonball.panelText };
  let guard = 0;
  while (__dragonball.plot.panel === 'fzintro' && guard++ < 40) __dragonball.next();
  const fight = {
    stage: __dragonball.friezaStage,
    boss: GAME.boss ? GAME.boss.name : null,
    bossHp: GAME.boss ? GAME.boss.hp : -1,
    goku: __dragonball.frieza.goku,
    mode: GAME.mode
  };
  return { entered, intro, fight, name: GAME.level.def.name, siteX, homeName };
})()`);
check('walking into the light opens the episode', play.entered === true, play);
check('the episode opens on its own title', play.intro.panel === 'fzintro', play.intro);
check('the knight greets Goku with the line', (play.intro.text || []).some(t => /Death can't hold you either/.test(t)), play.intro.text);
check('Frieza is named', (play.intro.text || []).some(t => /I am Frieza/.test(t)), play.intro.text);
check('the fight begins after the talk', play.fight.stage === 'ffight', play.fight);
check('the boss is Frieza', play.fight.boss === 'Frieza', play.fight);
check('Goku stands with the knight', play.fight.goku === true, play.fight);

console.log('\nGOKU CANNOT WIN IT ALONE');
const ally = run(`(() => {
  const b = GAME.boss;
  for (let i = 0; i < 40; i++) __dragonball.ally(99999);
  update(1 / 60);
  return { hp: b.hp, maxHp: b.maxHp, floor: b.maxHp * 0.4, dead: !!b.dead };
})()`);
check('Goku can never take him past 40%', ally.hp >= ally.floor - 0.01, ally);
check('Goku never finishes him', ally.dead === false, ally);

console.log('\nTHE SECOND FORM');
const form = run(`(() => {
  const b = GAME.boss;
  damageBoss(GAME, b, b.hp - b.maxHp * 0.54, b.x, false, GAME.player);
  update(1 / 60);
  const cut = { stage: __dragonball.friezaStage, panel: __dragonball.plot.panel, hp: b.hp, maxHp: b.maxHp };
  let guard = 0;
  while (__dragonball.plot.panel === 'fzform' && guard++ < 40) __dragonball.next();
  return { cut, after: { stage: __dragonball.friezaStage, phase: b.phase, dmg: b.dmg } };
})()`);
check('55% stops the fight for the change', form.cut.stage === 'fzform', form.cut);
check('the change has its own scene', form.cut.panel === 'fzform', form.cut);
check('the second form fights on', form.after.stage === 'ffight2' && form.after.phase === 2, form.after);

console.log('\nOUTCOME A: THE KNIGHT WINS');
const win = run(`(() => {
  const p = GAME.player;
  const before = { x: p.x, y: p.y, level: GAME.levelIndex, name: GAME.level.def.name, hp: p.hp };
  const b = GAME.boss;
  const ok = __dragonball.win();
  const committed = {
    flags: __dragonball.flags,
    spell: __dragonball.spell(),
    own: __dragonball.has(),
    balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    part3: __dragonball.part3Eligible,
    stage: __dragonball.friezaStage,
    panel: __dragonball.plot.panel
  };
  let guard = 0;
  while (__dragonball.plot.panel === 'fzwon' && guard++ < 40) __dragonball.next();
  const after = {
    active: __dragonball.active, mode: GAME.mode, level: GAME.levelIndex,
    name: GAME.level.def.name, x: GAME.player.x, hp: GAME.player.hp,
    balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    list: SPELLS.map(s => s.id)
  };
  return { ok, before, committed, after, text: __dragonball.pages ? null : null };
})()`);
check('the win lands on the boss', win.ok === true, win);
check('Part 2 is recorded as complete', win.committed.flags.part_2_completed === true, win.committed.flags);
check('the win is the recorded outcome', win.committed.flags.part_2_victory === true && win.committed.flags.part_2_defeat === false, win.committed.flags);
check('the pending state is cleared', win.committed.flags.part_2_pending === false, win.committed.flags);
check('the orb stays owned', win.committed.flags.ball_owned === true && win.committed.balls === 1, win.committed);
check('Part 3 does not start', win.committed.part3 === false && win.committed.flags.part_3_pending === false, win.committed.flags);
check('Kamehameha is unlocked', !!win.committed.spell && win.committed.spell.id === 'kamehameha', win.committed.spell);
check('the spell joins the book', win.after.list.indexOf('kamehameha') >= 0, win.after.list);
check('the knight returns to his own level', win.after.active === false && win.after.name === play.homeName, win.after);
check('the knight returns to his own spot', Math.abs(win.after.x - play.siteX) < 30, { x: win.after.x, site: play.siteX });
check('the orb is still in the pack', win.after.balls === 1, win.after);

console.log('\nKAMEHAMEHA COSTS AND HITS');
const cast = run(`(() => {
  const p = GAME.player;
  GAME.run.spells = SPELLS.length;
  const idx = SPELLS.map(s => s.id).indexOf('kamehameha');
  p.spell = idx;
  p.mp = Math.max(p.maxMp, 60);
  p.face = 1;
  p.state = 'idle';
  const e = { x: p.x + 120, y: p.y + 4, w: 18, h: 26, hp: 900, maxHp: 900, dead: false, vx: 0, vy: 0, state: 'idle', t: 0, hurt: 0, iframes: 0 };
  GAME.enemies.push(e);
  const mp0 = p.mp;
  startCast(GAME, p);
  const spent = mp0 - p.mp;
  castEffect(GAME, p);
  return { idx, spent, cost: __dragonball.spell().cost, dmg: 900 - e.hp, beams: __dragonball.frieza.beam };
})()`);
check('the spell is selectable', cast.idx >= 0, cast.idx);
check('it costs the listed mana', cast.spent === cast.cost && cast.cost === 30, cast);
check('it damages what is in front', cast.dmg > 20, cast);
check('it draws a beam', cast.beams > 0, cast);

console.log('\nTHE WIN SURVIVES A RELOAD');
const winStore = page.store['hv-dragonball-v1'];
check('the outcome is written to the save', !!winStore && JSON.parse(winStore).part_2_victory === true, winStore);
const winFresh = boot({ 'hv-dragonball-v1': winStore });
const winAgain = winFresh.run(`(() => ({
  flags: __dragonball.flags,
  spell: __dragonball.spell(),
  list: SPELLS.map(s => s.id),
  part3: __dragonball.part3Eligible
}))()`);
check('a reload keeps the win', winAgain.flags.part_2_victory === true, winAgain.flags);
check('a reload keeps the spell', !!winAgain.spell && winAgain.list.indexOf('kamehameha') >= 0, winAgain.list);
check('a reload keeps Part 3 closed', winAgain.part3 === false, winAgain);
const noRepeatWin = winFresh.run(`(() => {
  let armed = 0;
  for (let i = 0; i < 60; i++) {
    startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
    if (GAME.run.frieza === 'waiting' || GAME.level.friezaSite) armed++;
  }
  return { armed, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length, spell: __dragonball.spell() };
})()`);
check('a won Part 2 never arms again', noRepeatWin.armed === 0, noRepeatWin);
check('the orb is given once', noRepeatWin.balls === 1, noRepeatWin);
check('the spell is still one', !!noRepeatWin.spell, noRepeatWin);

console.log('\nOUTCOME B: THE KNIGHT LOSES');
const lossStart = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  __dragonball.give();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const site = __dragonball.placeFrieza();
  const p = GAME.player;
  p.x = site.x - p.w / 2;
  p.y = site.y - p.h - 1;
  just.KeyE = true;
  update(1 / 60);
  let guard = 0;
  while (__dragonball.plot.panel === 'fzintro' && guard++ < 40) __dragonball.next();
  const ready = { stage: __dragonball.friezaStage, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length };
  // the knight falls: Frieza takes the orb
  const before = { runs: __runs.count };
  GAME.player.hp = 0;
  GAME.player.dead = true;
  update(1 / 60);
  const saved = {
    flags: __dragonball.flags,
    balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    stage: __dragonball.friezaStage,
    panel: __dragonball.plot.panel,
    part3: __dragonball.part3Eligible,
    spell: __dragonball.spell(),
    mode: GAME.mode,
    runs: __runs.count
  };
  return { ready, before, saved };
})()`);
check('the fight is ready', lossStart.ready.stage === 'ffight' && lossStart.ready.balls === 1, lossStart.ready);
check('the fall opens the defeat scene', lossStart.saved.stage === 'fzlost', lossStart.saved);
check('the loss is saved before the scene ends', lossStart.saved.flags.part_2_defeat === true, lossStart.saved.flags);
check('Part 2 is complete', lossStart.saved.flags.part_2_completed === true && lossStart.saved.flags.part_2_pending === false, lossStart.saved.flags);
check('Frieza takes the orb', lossStart.saved.flags.ball_owned === false && lossStart.saved.balls === 0, lossStart.saved);
check('the theft is recorded', lossStart.saved.flags.ball_stolen === true, lossStart.saved.flags);
check('the save records no spell', lossStart.saved.flags.kamehameha === false, lossStart.saved.flags);
check('Part 3 is pending', lossStart.saved.flags.part_3_pending === true && lossStart.saved.part3 === false, lossStart.saved.flags);

const lossEnd = run(`(() => {
  let guard = 0;
  while (__dragonball.plot.panel === 'fzlost' && guard++ < 40) __dragonball.next();
  const after = {
    active: __dragonball.active, mode: GAME.mode, stage: __dragonball.friezaStage,
    name: GAME.level.def.name, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length
  };
  const sameRun = __dragonball.part3Eligible;
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const nextRun = { part3: __dragonball.part3Eligible, plan: GAME.run.frieza || null, site: !!(GAME.level && GAME.level.friezaSite) };
  return { after, sameRun, nextRun };
})()`);
check('the death screen follows', lossEnd.after.mode === 'dead', lossEnd.after);
check('the world is closed', lossEnd.after.active === false, lossEnd.after);
check('the orb is gone from the pack', lossEnd.after.balls === 0, lossEnd.after);
check('Part 3 cannot start in that run', lossEnd.sameRun === false, lossEnd.sameRun);
check('the next run makes Part 3 eligible', lossEnd.nextRun.part3 === true, lossEnd.nextRun);
check('Part 2 never arms after a loss', lossEnd.nextRun.plan !== 'waiting' && lossEnd.nextRun.site === false, lossEnd.nextRun);

const lossStore = page.store['hv-dragonball-v1'];
check('the loss is written to the save', !!lossStore && JSON.parse(lossStore).part_2_defeat === true, lossStore);
const lossFresh = boot({ 'hv-dragonball-v1': lossStore });
const lossAgain = lossFresh.run(`(() => {
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  return {
    flags: __dragonball.flags,
    spell: __dragonball.spell(),
    list: SPELLS.map(s => s.id),
    balls: ((GAME.run && GAME.run.inventory) || []).filter(it => it && it.base === 'dragonball').length,
    part3: __dragonball.part3Eligible
  };
})()`);
check('a reload keeps the loss', lossAgain.flags.part_2_defeat === true, lossAgain.flags);
check('a reload keeps the orb stolen', lossAgain.flags.ball_stolen === true && lossAgain.flags.ball_owned === false, lossAgain.flags);
check('a reload gives no spell', lossAgain.spell === null && lossAgain.list.indexOf('kamehameha') < 0, lossAgain.list);
check('a reload does not hand back the orb', lossAgain.balls === 0, lossAgain.balls);
check('a reload keeps Part 3 pending', lossAgain.flags.part_3_pending === true && lossAgain.flags.part_3_completed === false, lossAgain.flags);
check('the reloaded save has no Part 3 claim yet', lossAgain.part3 === false, lossAgain.part3);

console.log('\nCO-OP AND THE OTHER SYSTEMS');
const coop = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  __dragonball.give();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const site = __dragonball.placeFrieza();
  const p = GAME.player;
  const p2 = createPlayer(GAME);
  GAME.p2 = p2;
  p2.x = 200; p2.hp = 40;
  p.x = site.x - p.w / 2;
  p.y = site.y - p.h - 1;
  just.KeyE = true;
  update(1 / 60);
  const inWorld = { p2x: GAME.p2.x, active: __dragonball.active };
  __dragonball.leave();
  return { inWorld, back: { p2x: GAME.p2.x, p2hp: GAME.p2.hp, active: __dragonball.active, mode: GAME.mode } };
})()`);
check('a second knight comes along', coop.inWorld.active === true, coop.inWorld);
check('a second knight goes back to his spot', Math.round(coop.back.p2x) === 200 && coop.back.active === false, coop.back);

console.log('\nPART 1 STILL WORKS');
const one = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const roll = GAME.run.dragon;
  __dragonball.give();
  const orb = __dragonball.has();
  return { roll, orb, flags: __dragonball.flags, chance: __dragonball.chance };
})()`);
check('the Part 1 roll still happens', one.roll !== undefined, one);
check('the orb can still be earned', one.orb === true, one);
check('a fresh saga opens Part 2', one.flags.part_2_pending === true, one.flags);

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all Frieza saga checks passed');
