// THE GOLD VAULT, for Hollow Vigil.
// Checks the physical arch, both transfers, the limits, death, title travel,
// repeated Keep trips, saves, NG+ and two knights with separate gold.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

// One fixed seed for every stand-in browser. Set VAULT_SEED to try another
// generated level layout.
const SEED = Number(process.env.VAULT_SEED) || 0x5eed1e;

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'party4.js',
  'pausemenu.js', 'ngplus.js', 'smithweapons.js', 'keep.js', 'ngrewards.js', 'gatheringhall.js'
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
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [] };
  sandbox.document = {
    getElementById: () => canvasStub,
    addEventListener: noop,
    createElement: () => ({ style: {}, appendChild: noop }),
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  vm.createContext(sandbox);
  // The game rolls Math.random for level layout, loot and damage spread. A fixed
  // seed gives every run the same game, so this test cannot pass or fail by luck.
  vm.runInContext(`(function (seed) {
    var a = seed >>> 0;
    Math.random = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })(${SEED});`, sandbox);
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
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (process.env.FULL ? e.stack : (e.stack || '').split('\n')[1])); }
}

const STORE = makeStore();

function live(slot) {
  const A = page(STORE);
  A.run(`__save.create(${slot || 1}); __save.loadSlot(${slot || 1}); loadLevel(0, true); GAME.mode = 'play'; refreshStats();`);
  return A;
}

function enter(A) {
  A.run('just.Escape = true; __tick(1/60); just.KeyK = true; __tick(1/60);');
}

scenario('the vault is a real arch the knight can walk to', () => {
  const A = page(STORE);
  A.run('__keep.open()');
  const s = A.run('__keep.stations()');
  check('the hall has eight arches', s.length === 8, s);
  check('the vault sits between the merchant and training', s.indexOf('vault') === 6, s);
  check('the hall grew to fit it', A.run('__keep.hall.width') === 2940, A.run('__keep.hall.width'));
  A.run('__keep.station = "vault"; __tick(1/60);');
  check('the knight stands at the vault', A.run('__keep.station') === 'vault', A.run('__keep.station'));
  A.run('__keep.openPanel("vault");');
  const p = A.run('({ panel: __keep.panel, mode: GAME.mode, vault: __keep.vault })');
  check('walking to it opens the vault panel', p.panel === 'vault' && p.mode === 'keep', p);
  check('the panel starts with the purse and vault', p.vault.wallet === 0 && p.vault.stored === 0, p.vault);
});

scenario('deposit and withdraw move exactly the typed amount', () => {
  const A = page(STORE);
  A.run('__keep.open(); GAME.run.gold = 1000; GAME.run.vaultGold = 0; __keep.openPanel("vault");');
  check('deposit 400 succeeds', A.run('__keep.vaultDeposit(400)') === true);
  let v = A.run('__keep.vault');
  check('the purse pays 400', v.wallet === 600, v);
  check('the vault keeps 400', v.stored === 400, v);
  check('the total is unchanged', v.wallet + v.stored === 1000, v);

  A.run('__keep.vaultWithdraw(100);');
  v = A.run('__keep.vault');
  check('withdraw 100 returns to the purse', v.wallet === 700, v);
  check('withdraw 100 leaves the vault', v.stored === 300, v);
  check('withdraw does not mint gold', v.wallet + v.stored === 1000, v);

  check('zero is refused', A.run('__keep.vaultDeposit(0)') === false);
  check('a negative deposit is refused', A.run('__keep.vaultDeposit(-50)') === false);
  check('a negative withdraw is refused', A.run('__keep.vaultWithdraw(-50)') === false);
  check('a deposit over the purse is refused', A.run('__keep.vaultDeposit(9999)') === false);
  check('a withdraw over the vault is refused', A.run('__keep.vaultWithdraw(9999)') === false);
  v = A.run('__keep.vault');
  check('refusals change nothing', v.wallet === 700 && v.stored === 300, v);

  // typed input through the same keys the panel reads
  A.run('__keep.vaultMode = "deposit"; __keep.vaultAmount = ""; just.Digit2 = true; __tick(1/60); just.Digit5 = true; __tick(1/60); just.Enter = true; __tick(1/60);');
  v = A.run('__keep.vault');
  check('typed 25 is deposited', v.wallet === 675 && v.stored === 325, v);
  A.run('__keep.vaultMode = "withdraw"; __keep.vaultAmount = "25"; just.Enter = true; __tick(1/60);');
  v = A.run('__keep.vault');
  check('typed 25 is withdrawn', v.wallet === 700 && v.stored === 300, v);
});

scenario('the vault survives leaving and entering the Keep', () => {
  const A = live(3);
  A.run('GAME.run.gold = 1000; GAME.run.vaultGold = 0;');
  enter(A);
  A.run('__keep.openPanel("vault"); __keep.vaultDeposit(400); just.Escape = true; __tick(1/60);');
  A.run('just.KeyR = true; __tick(1/60);');
  let v = A.run('({ mode: GAME.mode, wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
  check('the deposit is in the live run after return', v.mode === 'play' && v.wallet === 600 && v.stored === 400, v);
  for (let i = 0; i < 3; i++) {
    enter(A);
    v = A.run('({ wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
    check('trip ' + (i + 1) + ' keeps both balances', v.wallet === 600 && v.stored === 400, v);
    A.run('just.KeyR = true; __tick(1/60);');
    v = A.run('({ wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
    check('return ' + (i + 1) + ' keeps both balances', v.wallet === 600 && v.stored === 400, v);
  }
});

scenario('death takes the purse, never the vault', () => {
  const A = live(4);
  // A plain death: the rare Hell trip and Odin's offer roll would replace it,
  // so every random roll is held high for this one call.
  A.run('GAME.run.gold = 120; GAME.run.vaultGold = 880; var R = Math.random; Math.random = () => 0.999; playerDie(GAME); Math.random = R;');
  const d = A.run('({ mode: GAME.mode, wallet: GAME.run.gold, stored: GAME.run.vaultGold, corpse: GAME.corpses[0] && GAME.corpses[0].gold })');
  check('the knight falls', d.mode === 'dead', d);
  check('the purse is lost', d.wallet === 0, d);
  check('the vault is untouched', d.stored === 880, d);
  check('the corpse holds only the purse gold', d.corpse === 120, d);
});

scenario('save and reload keep the exact vault', () => {
  const A = live(5);
  enter(A);
  A.run('GAME.run.gold = 321; GAME.run.vaultGold = 456; __keep.openPanel("vault"); __keep.vaultDeposit(21); __save.saveKeep();');
  const before = A.run('({ wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
  check('the deposit makes 300 in the purse and 477 in the vault', before.wallet === 300 && before.stored === 477, before);
  const B = page(STORE);
  B.run('__save.loadSlot(5);');
  const after = B.run('({ mode: GAME.mode, wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
  check('the reloaded purse is exact', after.wallet === 300, after);
  check('the reloaded vault is exact', after.stored === 477, after);
  check('the reloaded game is playable', after.mode === 'play', after);
});

scenario('leaving to the title no longer loses the live purse', () => {
  const A = live(1);
  A.run('GAME.run.gold = 777; GAME.run.vaultGold = 123; GAME.mode = "paused"; just.KeyM = true; __tick(1/60);');
  check('the title is showing', A.run('GAME.mode') === 'title', A.run('GAME.mode'));
  A.run('__keep.open();');
  const v = A.run('({ wallet: GAME.run.gold, stored: GAME.run.vaultGold })');
  check('the Keep sees the gold earned before the title', v.wallet === 777, v);
  check('the Keep sees the vault too', v.stored === 123, v);
});

scenario('NG+ keeps the purse and the vault once', () => {
  const A = live(2);
  A.run('GAME.run.gold = 250; GAME.run.vaultGold = 500; __ng.finish(GAME); __ng.start();');
  const n = A.run('({ gold: GAME.run.gold, stored: GAME.run.vaultGold, ng: GAME.run.ng, mode: GAME.mode })');
  check('the next cycle started', n.ng >= 1 && n.mode === 'play', n);
  check('the purse carried over', n.gold === 250, n);
  check('the vault carried over', n.stored === 500, n);
  check('no gold was duplicated', n.gold + n.stored === 750, n);
  const B = page(STORE);
  B.run('__save.loadSlot(2);');
  const r = B.run('({ gold: GAME.run.gold, stored: GAME.run.vaultGold, ng: GAME.run.ng })');
  check('the new cycle keeps the purse after reload', r.gold === 250, r);
  check('the new cycle keeps the vault after reload', r.stored === 500, r);
  check('the cycle number is saved with them', r.ng === n.ng, { r, n });
});

scenario('two knights have two purses and two vaults', () => {
  const A = live(3);
  A.run('GAME.run.gold = 1000; GAME.run.vaultGold = 400; __party.add(2); GAME.p2.run.gold = 80; GAME.p2.run.vaultGold = 20;');
  enter(A);
  const names = A.run('__keep.vaultKnights()');
  check('both knights appear in the vault', names.length === 2, names);
  A.run('__keep.openPanel("vault"); __keep.vaultWho = 2; __keep.vaultDeposit(30);');
  let v = A.run('({ p1: __keep.vault, p2w: GAME.p2.run.gold, p2v: GAME.p2.run.vaultGold, p1w: GAME.run.gold, p1v: GAME.run.vaultGold })');
  check('the second knight pays from their own purse', v.p2w === 50 && v.p2v === 50, v);
  check('the first knight is untouched', v.p1w === 1000 && v.p1v === 400, v);
  A.run('__keep.vaultWithdraw(10);');
  v = A.run('({ who: __keep.vault.who, p2w: GAME.p2.run.gold, p2v: GAME.p2.run.vaultGold, p1w: GAME.run.gold, p1v: GAME.run.vaultGold })');
  check('the second knight withdraws into their own purse', v.who === 2 && v.p2w === 60 && v.p2v === 40, v);
  check('the first knight still has every coin', v.p1w === 1000 && v.p1v === 400, v);

  A.run('__save.saveKeep();');
  const B = page(STORE);
  B.run('__save.loadSlot(3);');
  const back = B.run('({ p2: !!GAME.p2, p2w: GAME.p2 && GAME.p2.run.gold, p2v: GAME.p2 && GAME.p2.run.vaultGold, p1w: GAME.run.gold, p1v: GAME.run.vaultGold })');
  check('the second knight returns after reload', back.p2 === true, back);
  check('the second vault is saved independently', back.p2w === 60 && back.p2v === 40, back);
  check('the first vault is saved independently', back.p1w === 1000 && back.p1v === 400, back);
});

console.log('\n' + (failures ? failures + ' FAILURE(S)' : 'ALL VAULT TESTS PASSED'));
process.exit(failures ? 1 : 0);
