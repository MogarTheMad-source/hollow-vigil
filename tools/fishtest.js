// THE STRANGER and THE DIPLOMATIC FISH, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser store and drives the whole
// thing: the 0.1% roll, the meeting, the fish, the relic, the boss talk, the
// peaceful gate, the normal fight, the journal and the save.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js', 'keep.js', 'fish.js'
];

function makeStore(seed) {
  const data = Object.assign({}, seed || {});
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i]; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function page(ls) {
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
  sandbox.document = { getElementById: () => canvasStub, addEventListener: noop, body: { dataset: {} } };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  // the Old West can replace level 0; these checks need an ordinary level
  if (sandbox.__west) sandbox.__west.disabled = true;
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]); }
}

const STORE = makeStore();

// ---------------------------------------------------------------- the roll
scenario('the stranger is a 0.1% roll of its own', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the chance is one in a thousand', A.run('__fish.chance') === 0.001, A.run('__fish.chance'));
  check('no stranger on a normal level', A.run('__fish.stranger') === null);

  // a roll under the chance brings him, a roll over it does not
  A.run('var R1 = Math.random; Math.random = () => 0.0005; GAME.run.strangerMet = false; loadLevel(0, true); Math.random = R1;');
  const hit = A.run('__fish.stranger');
  check('a roll of 0.0005 brings him', !!hit, hit);
  check('he stands on the ground', hit && hit.y === A.run('GAME.level.groundY'), hit);
  check('he stands before the arena', hit && hit.x < A.run('GAME.level.arenaStart'), hit);
  check('the run remembers the meeting', A.run('GAME.run.strangerMet') === true);

  A.run('var R2 = Math.random; Math.random = () => 0.002; loadLevel(0, true); Math.random = R2;');
  check('a roll of 0.002 leaves the road empty', A.run('__fish.stranger') === null);
  check('the run still remembers him', A.run('GAME.run.strangerMet') === true);
  A.run('var R3 = Math.random; Math.random = () => 0.0005; loadLevel(0, true); Math.random = R3;');
  check('he does not come twice in one run', A.run('__fish.stranger') === null);
});

// ---------------------------------------------------------------- the meeting
scenario('the meeting plays the four lines and hands over a fish', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.enter();');
  const s = A.run('__fish.stranger');
  check('the dev trigger places him', !!s, s);

  // the knight walks up to him
  A.run('GAME.player.x = __fish.stranger.x - 18; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  check('walking up starts the talk', A.run('GAME.mode') === 'talk', A.run('GAME.mode'));
  const p0 = A.run('__fish.page');
  check('he speaks first', p0.who === 'THE STRANGER', p0);
  check('his line is exact', p0.text === 'Life has many doors, Ed-boy.', p0.text);
  check('three pages', p0.total === 3, p0.total);

  A.run('just.Enter = true; __tick(1/60);');
  const p1 = A.run('__fish.page');
  check('the knight answers', p1.who === 'THE KNIGHT', p1);
  check('his line is exact', p1.text === "...It's a fish.", p1.text);
  check('the fish is handed over', p1.given === true);
  check('the fish is in the pack', A.run('__fish.carried()') === true);
  check('the relic is written down', A.run('localStorage.getItem("hv-fish-v1")') === '1');

  A.run('just.Enter = true; __tick(1/60);');
  const p2 = A.run('__fish.page');
  check('the stranger has the last word', p2.who === 'THE STRANGER' && p2.text === 'Indeed.', p2);

  A.run('just.Enter = true; __tick(1/60);');
  check('the talk ends', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('he is gone', A.run('__fish.stranger && __fish.stranger.gone') === true);
  A.run('for (let i = 0; i < 80; i++) __tick(1/60);');
  check('and then he is really gone', A.run('__fish.stranger') === null);
});

scenario('the fish is a real relic and it cannot be taken twice', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.enter(); GAME.player.x = __fish.stranger.x - 18; __tick(1/60);');
  A.run('just.Enter = true; __tick(1/60); just.Enter = true; __tick(1/60); just.Enter = true; __tick(1/60);');
  const it = A.run('GAME.run.inventory.filter(i => i.base === "diplomaticfish")[0]');
  check('it is a relic', it.kind === 'relic', it.kind);
  check('it is the highest tier', it.rarity === 4, it.rarity);
  check('it has the right name', it.name === 'The Diplomatic Fish', it.name);
  check('it has no combat stats', it.dmg === undefined && it.armor === undefined);
  check('it is a keepsake', it.keepsake === true);

  const before = A.run('computeStats(GAME.run).dmg');
  A.run('equipItem(GAME, GAME.run.inventory.filter(i => i.base === "diplomaticfish")[0]);');
  check('it can be worn', A.run('__fish.wearing()') === true);
  check('wearing it changes no stat', A.run('computeStats(GAME.run).dmg') === before);
  check('the pack still holds one', A.run('GAME.run.inventory.filter(i => i.base === "diplomaticfish").length') === 1);

  check('a second gift is refused', A.run('__fish.give()') === false);
  check('still one fish', A.run('GAME.run.inventory.filter(i => i.base === "diplomaticfish").length') === 1);

  // the armaments screen can put it away again
  A.run('GAME.mode = "build"; just.KeyR = true; __tick(1/60);');
  check('R stows the fish', A.run('__fish.wearing()') === false);
  check('it stays in the pack', A.run('__fish.carried()') === true);
});

// ---------------------------------------------------------------- the boss
scenario('a boss with the fish offers a word before the steel', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.give(); equipItem(GAME, GAME.run.inventory.filter(i => i.base === "diplomaticfish")[0]);');
  const boons = A.run('JSON.stringify(GAME.run.boons)');
  const bosses = A.run('__helmets.bosses.length');
  A.run('GAME.player.x = GAME.level.arenaStart + 90; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const st = A.run('({ boss: !!GAME.boss, prompt: __fish.prompt, hold: GAME.boss && GAME.boss.fishHold, mode: GAME.mode })');
  check('the boss still appears', st.boss === true, st);
  check('he waits instead of swinging', st.hold > 0, st.hold);
  check('the offer is on the screen', !!st.prompt && st.prompt.t > 0, st.prompt);
  check('the fight has not started', st.mode === 'play');

  A.run('just.KeyT = true; __tick(1/60);');
  check('T opens the talk', A.run('GAME.mode') === 'talk', A.run('GAME.mode'));
  const p0 = A.run('__fish.page');
  check('the knight asks', p0.who === 'THE KNIGHT', p0);
  check('he mentions the fish', /fish/i.test(p0.text), p0.text);

  A.run('just.Enter = true; __tick(1/60);');
  const p1 = A.run('__fish.page');
  check('the boss has its own answer', p1.who === 'GATE WARDEN MORVATH', p1);
  check('the answer is its own line', p1.text === 'You brought a fish to a gate.', p1.text);

  A.run('just.Enter = true; __tick(1/60);');
  const p2 = A.run('__fish.page');
  check('the boss agrees', /go on/i.test(p2.text), p2.text);

  A.run('just.Enter = true; __tick(1/60);');
  const after = A.run(`({
    mode: GAME.mode, boss: GAME.boss, gate: GAME.level.gateOpen,
    defeated: GAME.bossDefeated, peace: GAME.run.peace, boons: JSON.stringify(GAME.run.boons),
    bosses: __helmets.bosses.length, page: __journal.has('knight')
  })`);
  check('the talk ends in play', after.mode === 'play', after.mode);
  check('the boss is gone', after.boss === null, after.boss);
  check('the gate is open', after.gate === true);
  check('no kill is recorded', after.defeated === false, after.defeated);
  check('the pass is recorded apart', JSON.stringify(after.peace) === '[0]', after.peace);
  check('no boss reward is given', after.boons === boons, [boons, after.boons]);
  check('no helmet is unlocked', after.bosses === bosses, [bosses, after.bosses]);
  check('the boss page stays unwritten', after.page === false);

  // the boss does not come back
  A.run('for (let i = 0; i < 30; i++) __tick(1/60);');
  check('he does not respawn', A.run('GAME.boss') === null);
  check('the gate stays open', A.run('GAME.level.gateOpen') === true);

  // and the road goes on
  A.run('GAME.player.x = GAME.level.gate.x; just.KeyE = true; __tick(1/60);');
  check('the next level loads', A.run('GAME.levelIndex') === 1, A.run('GAME.levelIndex'));
  check('the campaign is still running', A.run('GAME.mode') === 'play');
});

scenario('every campaign boss has its own answer', () => {
  const A = page(STORE);
  const lines = A.run('__fish._lines');
  check('thirteen bosses', Object.keys(lines).length === 13, Object.keys(lines).length);
  check('every one has two lines', Object.keys(lines).every(k => lines[k].length === 2));
  check('no two answers are the same', new Set(Object.keys(lines).map(k => lines[k][0])).size === 13);
});

scenario('without the fish the boss fights as always', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.give();');
  A.run('GAME.player.x = GAME.level.arenaStart + 90; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const st = A.run('({ boss: !!GAME.boss, hold: GAME.boss && GAME.boss.fishHold, prompt: __fish.prompt })');
  check('the boss appears', st.boss === true);
  check('no offer without the fish', !st.hold && !st.prompt, st);
  A.run('for (let i = 0; i < 120; i++) __tick(1/60);');
  check('the fight is live', A.run('GAME.boss && !GAME.boss.dead') === true);
  check('the gate is still shut', A.run('GAME.level.gateOpen') === false);
});

scenario('choosing not to talk keeps the fight', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.give(); equipItem(GAME, GAME.run.inventory.filter(i => i.base === "diplomaticfish")[0]);');
  A.run('GAME.player.x = GAME.level.arenaStart + 90; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  check('the offer is there', !!A.run('__fish.prompt'));
  A.run('for (let i = 0; i < 60 * 9; i++) __tick(1/60);');
  check('the offer runs out', A.run('__fish.prompt') === null);
  check('the boss is still standing', A.run('GAME.boss && !GAME.boss.dead') === true);
  check('the gate is shut', A.run('GAME.level.gateOpen') === false);
  check('no peace is recorded', A.run('GAME.run.peace') === undefined || A.run('GAME.run.peace').length === 0);

  // the normal kill still pays
  const boons = A.run('GAME.run.boons.hp');
  A.run('bossDie(GAME, GAME.boss);');
  check('a real kill still rewards', A.run('GAME.run.boons.hp') === boons + 12, A.run('GAME.run.boons.hp'));
  check('a real kill opens the gate', A.run('GAME.level.gateOpen') === true);
  check('a real kill is recorded', A.run('GAME.bossDefeated') === true);
});

// ---------------------------------------------------------------- journal
scenario('the journal keeps the discovery hidden until it happens', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  const e = A.run('__journal.entries.filter(x => x.id === "fish")[0]');
  check('the page exists', !!e, e);
  check('it sits under secrets', e.cat === 'discoveries', e.cat);
  check('the title is exact', e.title === 'THE DIPLOMATIC FISH', e.title);
  check('the text is exact', e.text === 'Met a strange man who told me life has many doors. Then he gave me a fish. Apparently, monsters respect diplomacy now. I have questions.', e.text);
  check('it is hidden at first', A.run('__journal.has("fish")') === false);

  A.run('__fish.give();');
  check('the gift writes the page', A.run('__journal.has("fish")') === true);
  check('the book counts it', A.run('__journal.counts().filter(c => c.id === "discoveries")[0].got') >= 1);
});

// ---------------------------------------------------------------- saves
scenario('the fish survives a save, a reload and a new run', () => {
  const A = page(STORE);
  A.run('startNewGame(); __fish.give(); GAME.mode = "play"; __save.save();');
  check('the slot is written', A.run('__save.slot(1).run') === true);

  const B = page(STORE);
  check('the reload still owns it', B.run('__fish.owned()') === true);
  B.run('__save.load();');
  check('the loaded run carries it', B.run('__fish.carried()') === true);
  B.run('startNewGame();');
  check('a new run starts with it', B.run('__fish.carried()') === true);
  check('and only one', B.run('GAME.run.inventory.filter(i => i.base === "diplomaticfish").length') === 1);
  check('the journal page is still there', B.run('__journal.has("fish")') === true);

  // a slot that never met him has no fish: the page reloads on a slot switch
  const C = page(STORE);
  C.run('__save.create(3); startNewGame();');
  const D = page(STORE);
  D.run('__save.loadSlot(3);');
  check('another slot starts without it', D.run('__fish.owned()') === false, D.run('__fish.owned()'));
  check('and without the page', D.run('__journal.has("fish")') === false);
});

scenario('the dev trigger is listed and does not touch the roll', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the trigger is exposed', typeof A.run('typeof __fish.enter') === 'string' && A.run('typeof __fish.enter') === 'function');
  check('the chance is unchanged by it', A.run('__fish.chance') === 0.001);
  A.run('__fish.enter();');
  check('it places him on demand', !!A.run('__fish.stranger'));
  A.run('__fish.leave();');
  check('and it can clear him', A.run('__fish.stranger') === null);
});

scenario('the rest of the game is untouched', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the title still runs', A.run('GAME.mode') === 'play');
  A.run('just.Escape = true; __tick(1/60);');
  check('pause still works', A.run('GAME.mode') === 'paused', A.run('GAME.mode'));
  A.run('just.Escape = true; __tick(1/60);');
  check('play resumes', A.run('GAME.mode') === 'play');
  A.run('__keep.open();');
  check('the keep still opens', A.run('GAME.mode') === 'keep', A.run('GAME.mode'));
  A.run('__keep.close();');
  check('and closes', A.run('GAME.mode') === 'title');
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL FISH CHECKS PASSED'));
process.exit(failures ? 1 : 0);
