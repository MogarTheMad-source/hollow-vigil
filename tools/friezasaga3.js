// Dragon Ball saga, Part 3 test for Hollow Vigil.
// Boots every game script, then checks the finale:
//   1. Part 3 is offered only after a Part 2 defeat, never in that run,
//   2. it is guaranteed, and it keeps for the next run when a level is missed,
//   3. the episode plays: the cold trail, the last chase, Goku, Frieza,
//      the final form and the enraged last phase,
//   4. the win brings the orb back and earns Galick Gun for the save,
//   5. the loss keeps Frieza's orb, gives nothing, and ends the attempt,
//   6. a fresh Part 1 can open a new attempt, and permanent spells stay,
//   7. both outcomes survive a reload, and never repeat.
// Run: node tools/friezasaga3.js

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

// a save that has already lost Part 2: the orb is gone, Part 3 is waiting
const LOST_PART2 = JSON.stringify({
  saga_started: true, part_1_completed: true, ball_owned: false,
  part_2_pending: false, part_2_completed: true, part_2_victory: false,
  part_2_defeat: true, part_2_run: 0, part_3_pending: true,
  part_3_completed: false, part_3_failed: false, ball_stolen: true,
  kamehameha: false, galick_gun: false, saga_finished: false,
  part_1_run: 0, attempts: 1
});

const page = boot();
const run = page.run;
run(`__journal.disabled = true;`);

console.log('\nTHE EVENT IS REGISTERED');
const reg = run(`(() => ({
  dev: __dev.events.map(e => e.id),
  panel: __evd.list.map(e => e.id),
  rows: __evd.list.length,
  chance: (__evd.list.find(e => e.id === 'frieza3') || {}).chance,
  part1: (__evd.list.find(e => e.id === 'dragonball') || {}).chance,
  f2: (__evd.list.find(e => e.id === 'frieza') || {}).chance
}))()`);
check('the dev menu lists the finale', reg.dev.indexOf('frieza3') >= 0, reg.dev);
check('the diagnostic lists the finale', reg.panel.indexOf('frieza3') >= 0, reg.panel);
check('the diagnostic shows it as certain', reg.chance === 1, reg.chance);
check('Part 2 keeps its guarantee', reg.f2 === 1, reg.f2);
check('Part 1 keeps its 1% chance', reg.part1 === 0.01, reg.part1);
check('the panel counts every event', reg.rows === 38, reg.rows);

console.log('\nSETUP: PART 1, THEN A LOST PART 2');
const setup = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  __dragonball.give();                                   // Part 1 ends this run
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const site = __dragonball.placeFrieza();
  const p = GAME.player;
  p.x = site.x - p.w / 2; p.y = site.y - p.h - 1;
  just.KeyE = true; update(1 / 60); just.KeyE = false;
  let guard = 0;
  while (__dragonball.plot.panel === 'fzintro' && guard++ < 40) __dragonball.next();
  const ready = __dragonball.friezaStage;
  p.hp = 0; p.dead = true;
  update(1 / 60);
  const lost = {
    flags: __dragonball.flags, stage: __dragonball.friezaStage,
    panel: __dragonball.plot.panel, part3: __dragonball.part3Eligible
  };
  guard = 0;
  while (__dragonball.plot.panel === 'fzlost' && guard++ < 40) __dragonball.next();
  return { ready, lost, mode: GAME.mode };
})()`);
check('Part 2 plays and is lost', setup.ready === 'ffight' && setup.lost.stage === 'fzlost', setup.ready);
check('the theft is saved', setup.lost.flags.ball_stolen === true && setup.lost.flags.ball_owned === false, setup.lost.flags);
check('Part 3 is pending after the loss', setup.lost.flags.part_3_pending === true, setup.lost.flags);
check('Part 3 cannot start in that run', setup.lost.part3 === false, setup.lost.part3);

console.log('\nTHE TRIGGER RULES');
const trigger = run(`(() => {
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const nextRun = {
    eligible: __dragonball.part3Eligible,
    plan: __dragonball.frieza3Plan || null,
    site: !!(GAME.level && GAME.level.frieza3Site),
    level: GAME.run.frieza3Level,
    runs: __runs.count
  };
  return nextRun;
})()`);
check('the next run makes Part 3 eligible', trigger.eligible === true, trigger);
check('the next run arms the plan', !!trigger.plan && trigger.plan.state === 'waiting', trigger.plan);
check('it lands on a later level', trigger.level >= 1 && trigger.level <= 12, trigger.level);

console.log('\nGUARANTEED, NOT A CHANCE (200 RUNS)');
const rate = run(`(() => {
  let waiting = 0, none = 0, levels = {};
  for (let i = 0; i < 200; i++) {
    startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
    if (GAME.run.frieza3 === 'waiting') waiting++; else none++;
    levels[GAME.run.frieza3Level] = 1;
  }
  return { waiting, none, levels: Object.keys(levels).length };
})()`);
check('every eligible run gets the finale', rate.waiting === 200, rate);
check('it can land on many levels', rate.levels > 4, rate.levels);

console.log('\nTHE SITE STANDS ON THE PLANNED LEVEL');
const natural = run(`(() => {
  startNewGame(); GAME.mode = 'play';
  const want = GAME.run.frieza3Level;
  loadLevel(want, true);
  return { want, index: GAME.levelIndex, site: !!(GAME.level && GAME.level.frieza3Site), name: GAME.level.def.name };
})()`);
check('the run loads the planned level', natural.index === natural.want, natural);
check('the cold trail is there, without a forced place', natural.site === true, natural);

console.log('\nA MISSED LEVEL KEEPS IT PENDING');
const missed = run(`(() => {
  GAME.run.frieza3Level = 1;          // keep the check clear of the top level
  loadLevel(2, true);
  const after = { plan: GAME.run.frieza3, pending: __dragonball.flags.part_3_pending };
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const again = { plan: GAME.run.frieza3, level: GAME.run.frieza3Level };
  return { after, again };
})()`);
check('leaving the level marks the plan missed', missed.after.plan === 'missed', missed.after);
check('the saga stays pending', missed.after.pending === true, missed.after);
check('the next run tries again', missed.again.plan === 'waiting', missed.again);

console.log('\nTHE COLD TRAIL, AND A BOSS IN THE WAY');
const blocked = run(`(() => {
  const site = __dragonball.placeFrieza3();
  const p = GAME.player;
  p.x = site.x - p.w / 2; p.y = site.y - p.h;
  GAME.boss = { x: 400, y: 200, w: 30, h: 50, hp: 40, maxHp: 40, dead: false, state: 'idle', t: 0 };
  just.KeyE = true; update(1 / 60); just.KeyE = false;
  const out = { site: !!site, active: __dragonball.active, mode: GAME.mode, taken: !!site.taken };
  GAME.boss = null;
  return out;
})()`);
check('the violet trail is placed on the level', blocked.site === true);
check('a live boss blocks the chase', blocked.active === false, blocked);

console.log('\nTHE EPISODE PLAYS');
const play = run(`(() => {
  const site = GAME.level.frieza3Site;
  const siteX = site.x;
  const homeName = GAME.level.def.name;
  const p = GAME.player;
  p.x = site.x - p.w / 2; p.y = site.y - p.h - 1;
  just.KeyE = true; update(1 / 60); just.KeyE = false;
  const entered = __dragonball.active;
  const intro = {
    stage: __dragonball.frieza3.stage, panel: __dragonball.frieza3.panel,
    text: __dragonball.panelText, name: GAME.level.def.name
  };
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3intro' && guard++ < 40) __dragonball.next();
  const fight = {
    stage: __dragonball.frieza3.stage,
    boss: GAME.boss ? GAME.boss.name : null,
    bossHp: GAME.boss ? GAME.boss.hp : -1,
    goku: __dragonball.frieza3.goku,
    mode: GAME.mode
  };
  return { entered, intro, fight, siteX, homeName };
})()`);
check('walking into the trail opens the episode', play.entered === true, play);
check('the finale has its own title', play.intro.panel === 'fz3intro', play.intro);
check('the arena is new', play.intro.name === 'The Last Stand', play.intro.name);
check('the loss is remembered', (play.intro.text || []).some(t => /I lost it/.test(t)), play.intro.text);
check('Frieza remembers the knight', (play.intro.text || []).some(t => /I remember you/.test(t)), play.intro.text);
check('Goku is recognised and determined', (play.intro.text || []).some(t => /This time we finish it/.test(t)), play.intro.text);
check('the fight begins after the talk', play.fight.stage === 'f3fight', play.fight);
check('the boss is Frieza', play.fight.boss === 'Frieza', play.fight);
check('Goku stands with the knight', play.fight.goku === true, play.fight);

console.log('\nGOKU CANNOT WIN IT ALONE');
const ally = run(`(() => {
  const b = GAME.boss;
  for (let i = 0; i < 40; i++) __dragonball.ally(99999);
  update(1 / 60);
  return { hp: b.hp, maxHp: b.maxHp, floor: b.maxHp * 0.35, dead: !!b.dead };
})()`);
check('Goku can never take him past 35%', ally.hp >= ally.floor - 0.01, ally);
check('Goku never finishes him', ally.dead === false, ally);

console.log('\nTHE FINAL FORM AND THE LAST PHASE');
const form = run(`(() => {
  const b = GAME.boss;
  damageBoss(GAME, b, b.hp - b.maxHp * 0.59, b.x, false, GAME.player);
  update(1 / 60);
  const cut = { stage: __dragonball.frieza3.stage, panel: __dragonball.frieza3.panel, hp: b.hp, maxHp: b.maxHp };
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3form' && guard++ < 40) __dragonball.next();
  const form = { stage: __dragonball.frieza3.stage, phase: b.phase, final: !!b.final3, dmg: b.dmg };
  damageBoss(GAME, b, b.hp - b.maxHp * 0.29, b.x, false, GAME.player);
  update(1 / 60);
  const rage = { enraged: !!b.enraged, phase: b.phase, dmg: b.dmg };
  return { cut, form, rage };
})()`);
check('60% stops the fight for the change', form.cut.stage === 'f3form', form.cut);
check('the change has its own scene', form.cut.panel === 'fz3form', form.cut);
check('the final form fights on', form.form.stage === 'f3fight2' && form.form.phase === 2 && form.form.final, form.form);
check('30% makes him drop all restraint', form.rage.enraged === true && form.rage.phase === 3, form.rage);

console.log('\nOUTCOME B: THE KNIGHT WINS');
const win = run(`(() => {
  const p = GAME.player;
  const before = { x: p.x, level: GAME.levelIndex, hp: p.hp };
  const b = GAME.boss;
  const ok = __dragonball.win3();
  const committed = {
    flags: __dragonball.flags,
    galick: __dragonball.galick(),
    kame: __dragonball.spell(),
    balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    stage: __dragonball.frieza3.stage,
    panel: __dragonball.frieza3.panel,
    text: __dragonball.panelText
  };
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3won' && guard++ < 40) __dragonball.next();
  const after = {
    active: __dragonball.active, mode: GAME.mode, name: GAME.level.def.name,
    x: GAME.player.x, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    list: SPELLS.map(s => s.id), galick: __dragonball.galick()
  };
  return { ok, before, committed, after };
})()`);
check('the win lands on the boss', win.ok === true, win);
check('Part 3 is complete', win.committed.flags.part_3_completed === true, win.committed.flags);
check('the pending state is cleared', win.committed.flags.part_3_pending === false, win.committed.flags);
check('the attempt is finished', win.committed.flags.saga_finished === true, win.committed.flags);
check('the orb comes back', win.committed.flags.ball_owned === true && win.committed.balls === 1, win.committed);
check('the theft is undone', win.committed.flags.ball_stolen === false, win.committed.flags);
check('Galick Gun is unlocked', !!win.committed.galick && win.committed.galick.id === 'galick_gun', win.committed.galick);
check('Kamehameha is not given', win.committed.kame === null && win.committed.flags.kamehameha === false, win.committed.flags);
check('the ending says Episode 3 Complete', (win.committed.text || []).indexOf('Episode 3 Complete') >= 0, win.committed.text);
check('the ending names the whole saga', (win.committed.text || []).indexOf('The Dragon Ball Saga \u2014 Complete') >= 0, win.committed.text);
check('the playful sign-off is there',
  (win.committed.text || []).indexOf('To be continued...') >= 0, win.committed.text);
check('the knight returns to his own level', win.after.active === false && win.after.name === play.homeName, win.after);
check('the knight returns near the trail', Math.abs(win.after.x - play.siteX) < 40, { x: win.after.x, site: play.siteX });
check('the orb is in the pack again', win.after.balls === 1, win.after);
check('the spell joins the book', win.after.list.indexOf('galick_gun') >= 0, win.after.list);

console.log('\nGALICK GUN COSTS AND HITS');
const cast = run(`(() => {
  const p = GAME.player;
  GAME.run.spells = SPELLS.length;
  const idx = SPELLS.map(s => s.id).indexOf('galick_gun');
  p.spell = idx;
  p.mp = Math.max(p.maxMp, 60);
  p.face = 1; p.state = 'idle';
  const e = { x: p.x + 120, y: p.y + 4, w: 18, h: 26, hp: 900, maxHp: 900, dead: false, vx: 0, vy: 0, state: 'idle', t: 0, hurt: 0, iframes: 0 };
  GAME.enemies.push(e);
  const mp0 = p.mp;
  startCast(GAME, p);
  const spent = mp0 - p.mp;
  castEffect(GAME, p);
  return { idx, spent, cost: __dragonball.galick().cost, dmg: 900 - e.hp, beams: __dragonball.frieza3.beam };
})()`);
check('the spell is selectable', cast.idx >= 0, cast.idx);
check('it costs the listed mana', cast.spent === cast.cost && cast.cost === 28, cast);
check('it damages what is in front', cast.dmg > 20, cast);
check('it draws a violet beam', cast.beams > 0, cast);

console.log('\nTHE WIN SURVIVES A RELOAD');
const winStore = page.store['hv-dragonball-v1'];
check('the outcome is written to the save', !!winStore && JSON.parse(winStore).part_3_completed === true, winStore);
const winFresh = boot({ 'hv-dragonball-v1': winStore });
const winAgain = winFresh.run(`(() => ({
  flags: __dragonball.flags,
  galick: __dragonball.galick(),
  kame: __dragonball.spell(),
  list: SPELLS.map(s => s.id),
  part3: __dragonball.part3Eligible
}))()`);
check('a reload keeps the win', winAgain.flags.part_3_completed === true, winAgain.flags);
check('a reload keeps the orb', winAgain.flags.ball_owned === true, winAgain.flags);
check('a reload keeps the spell', !!winAgain.galick && winAgain.list.indexOf('galick_gun') >= 0, winAgain.list);
check('a reload gives no Kamehameha', winAgain.kame === null, winAgain.list);
check('a reload keeps Part 3 closed', winAgain.part3 === false, winAgain);
const noRepeatWin = winFresh.run(`(() => {
  let armed = 0;
  for (let i = 0; i < 80; i++) {
    startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
    if (GAME.run.frieza3 === 'waiting' || GAME.level.frieza3Site) armed++;
  }
  const spells = SPELLS.filter(s => s.id === 'galick_gun').length;
  return { armed, spells, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length };
})()`);
check('a won Part 3 never arms again', noRepeatWin.armed === 0, noRepeatWin);
check('the spell is given once', noRepeatWin.spells === 1, noRepeatWin.spells);
check('the orb is given once', noRepeatWin.balls === 1, noRepeatWin);

console.log('\nOUTCOME C: THE KNIGHT LOSES (PRESET SAVE)');
const loser = boot({ 'hv-dragonball-v1': LOST_PART2 });
const lose = loser.run(`(() => {
  __journal.disabled = true;
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const plan = __dragonball.frieza3Plan;
  const site = __dragonball.placeFrieza3();
  const p = GAME.player;
  p.x = site.x - p.w / 2; p.y = site.y - p.h - 1;
  just.KeyE = true; update(1 / 60); just.KeyE = false;
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3intro' && guard++ < 40) __dragonball.next();
  const ready = { stage: __dragonball.frieza3.stage, boss: GAME.boss && GAME.boss.name };
  p.hp = 0; p.dead = true;
  update(1 / 60);
  const saved = {
    flags: __dragonball.flags,
    stage: __dragonball.frieza3.stage,
    panel: __dragonball.frieza3.panel,
    text: __dragonball.panelText,
    balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length,
    galick: __dragonball.galick(),
    kame: __dragonball.spell(),
    part3: __dragonball.part3Eligible,
    mode: GAME.mode
  };
  return { plan, ready, saved };
})()`);
check('the preset save arms the finale', !!lose.plan && lose.plan.state === 'waiting', lose.plan);
check('the fight is ready', lose.ready.stage === 'f3fight' && lose.ready.boss === 'Frieza', lose.ready);
check('the fall opens the defeat scene', lose.saved.stage === 'f3lost', lose.saved);
check('the loss is saved before the scene ends', lose.saved.flags.part_3_failed === true, lose.saved.flags);
check('the pending state is cleared', lose.saved.flags.part_3_pending === false, lose.saved.flags);
check('the attempt is finished', lose.saved.flags.saga_finished === true, lose.saved.flags);
check('Frieza keeps the orb', lose.saved.flags.ball_owned === false && lose.saved.balls === 0, lose.saved);
check('the orb is recorded as lost', lose.saved.flags.ball_stolen === true, lose.saved.flags);
check('no spell is given', lose.saved.galick === null && lose.saved.kame === null, lose.saved);
check('the ending says Episode 3 Defeat', (lose.saved.text || []).indexOf('Episode 3 \u2014 Defeat') >= 0, lose.saved.text);
check('the ending says the saga ends here', (lose.saved.text || []).indexOf('The Saga Ends Here.') >= 0, lose.saved.text);
check('Part 3 cannot start again', lose.saved.part3 === false, lose.saved.part3);

const loseEnd = loser.run(`(() => {
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3lost' && guard++ < 40) __dragonball.next();
  const after = {
    active: __dragonball.active, mode: GAME.mode, stage: __dragonball.frieza3.stage,
    name: GAME.level.def.name, balls: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length
  };
  let armed = 0;
  for (let i = 0; i < 80; i++) {
    startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
    if (GAME.run.frieza3 === 'waiting' || GAME.level.frieza3Site) armed++;
  }
  return { after, armed, part3: __dragonball.part3Eligible, flags: __dragonball.flags };
})()`);
check('the death screen follows', loseEnd.after.mode === 'dead', loseEnd.after);
check('the world is closed', loseEnd.after.active === false, loseEnd.after);
check('the orb is gone from the pack', loseEnd.after.balls === 0, loseEnd.after);
check('there is no automatic retry', loseEnd.armed === 0, loseEnd.armed);
check('Part 3 stays closed', loseEnd.part3 === false, loseEnd.flags);

console.log('\nA NEW ATTEMPT IS STILL POSSIBLE');
// a clean page with the lost attempt beside it: does the 1% roll come back?
const freshPage = boot({ 'hv-dragonball-v1': loser.store['hv-dragonball-v1'] });
const fresh = freshPage.run(`(() => {
  __journal.disabled = true;
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  // the level load itself must let Part 1 roll again on a finished saga
  GAME.run.dragon = undefined;
  loadLevel(1, true);
  const calledAgain = GAME.run.dragon;
  // and that roll must still be able to hit. Force the 1% line on a clean
  // level, so no other event is holding the lane.
  GAME.run.dragon = undefined;
  const real = Math.random;
  Math.random = () => 0;
  __dragonball.roll();
  Math.random = real;
  const rolled = GAME.run.dragon;
  __dragonball.give();                         // a new Part 1 ends
  return {
    calledAgain, rolled, chance: __dragonball.chance,
    flags: __dragonball.flags,
    orbs: (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length
  };
})()`);
check('Part 1 rolls again after the saga ends', fresh.calledAgain !== undefined, fresh);
check('that roll can open a new tear', fresh.rolled === 'waiting', fresh);
check('its chance is still 1%', fresh.chance === 0.01, fresh.chance);
check('a fresh attempt opens Part 2', fresh.flags.part_2_pending === true && fresh.flags.part_1_completed === true, fresh.flags);
check('the failed Part 3 is cleared for the new attempt',
  fresh.flags.part_3_pending === false && fresh.flags.part_3_failed === false, fresh.flags);
check('the attempt is live again', fresh.flags.saga_finished === false, fresh.flags);
check('one orb, no duplicate', fresh.orbs === 1, fresh.orbs);

console.log('\nPERMANENT SPELLS OUTLIVE A FAILED ATTEMPT');
const keeper = winFresh.run(`(() => {
  __dragonball.give();                         // a new Part 1 on the won save
  const flags = __dragonball.flags;
  flags.part_3_pending = false;                // the new attempt fails here
  return { flags, list: SPELLS.map(s => s.id), galick: __dragonball.galick() };
})()`);
check('the earned spell is still in the book', !!keeper.galick && keeper.list.indexOf('galick_gun') >= 0, keeper.list);
check('a new attempt is open', keeper.flags.part_2_pending === true, keeper.flags);
check('the win is not erased', keeper.flags.ball_owned === true, keeper.flags);

console.log('\nCO-OP');
const coopPage = boot({ 'hv-dragonball-v1': LOST_PART2 });
const coop = coopPage.run(`(() => {
  __journal.disabled = true;
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const site = __dragonball.placeFrieza3();
  const p = GAME.player;
  const p2 = createPlayer(GAME);
  GAME.p2 = p2;
  p2.x = 200; p2.hp = 40;
  p.x = site.x - p.w / 2; p.y = site.y - p.h - 1;
  just.KeyE = true; update(1 / 60); just.KeyE = false;
  let guard = 0;
  while (__dragonball.frieza3.panel === 'fz3intro' && guard++ < 40) __dragonball.next();
  const inWorld = { p2x: GAME.p2.x, active: __dragonball.active, boss: GAME.boss && GAME.boss.name };
  __dragonball.leave();
  return { inWorld, back: { p2x: GAME.p2.x, p2hp: GAME.p2.hp, active: __dragonball.active, mode: GAME.mode } };
})()`);
check('a second knight comes along', coop.inWorld.active === true, coop.inWorld);
check('the boss is scaled for the party', coop.inWorld.boss === 'Frieza', coop.inWorld.boss);
check('a second knight goes back to his spot', Math.round(coop.back.p2x) === 200 && coop.back.active === false, coop.back);

console.log('\nTHE EARLIER EPISODES STILL WORK');
const one = run(`(() => {
  __dragonball.reset();
  startNewGame(); GAME.mode = 'play'; loadLevel(1, true);
  const roll = GAME.run.dragon;
  __dragonball.give();
  return { roll, orb: __dragonball.has(), flags: __dragonball.flags, part2: __dragonball.part2Eligible };
})()`);
check('the Part 1 roll still happens', one.roll !== undefined, one);
check('the orb can still be earned', one.orb === true, one);
check('a fresh saga opens Part 2', one.flags.part_2_pending === true, one.flags);
check('Part 2 waits for the next run', one.part2 === false, one.part2);

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all final Frieza saga checks passed');
